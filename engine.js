// 日语九键引擎：每个假名只按一次所在行的键。
// 词库与连接代价来自 mozc-data.js，口语词频与词间搭配来自 corpus-data.js。
// 整句 = 「词代价 + 连接代价 + 语料搭配代价」之和最小的路径。
(function (root) {
  // 按键编码：数字 = 点按（清音行）；字母 = 长按（浊音 / 半浊音 / 小假名）
  const ROWS = {
    '1': 'あいうえお', 'a': 'ぁぃぅぇぉゔ',
    '2': 'かきくけこ', 'b': 'がぎぐげご',
    '3': 'さしすせそ', 'c': 'ざじずぜぞ',
    '4': 'たちつてと', 'd': 'だぢづでどっ',   // っ 和浊音合在一次按键里，由词库区分
    '5': 'なにぬねの',
    '6': 'はひふへほ', 'f': 'ばびぶべぼぱぴぷぺぽ',
    '7': 'まみむめも',
    '8': 'やゆよ', 'h': 'ゃゅょ',
    '9': 'らりるれろ',
    '0': 'わをんー', 'i': 'ゎ'
  };
  const KEY_OF = {};
  for (const [k, chars] of Object.entries(ROWS)) for (const c of chars) KEY_OF[c] = k;

  // 电脑键盘浊点键的循环顺序
  const CODE_CYCLES = [['1', 'a'], ['2', 'b'], ['3', 'c'], ['4', 'd'], ['6', 'f'], ['8', 'h'], ['0', 'i']];
  const KANA_CYCLES = ('あぁ いぃ うぅゔ えぇ おぉ かが きぎ くぐ けげ こご さざ しじ すず せぜ そぞ ' +
    'ただ ちぢ つっづ てで とど はばぱ ひびぴ ふぶぷ へべぺ ほぼぽ やゃ ゆゅ よょ わゎ').split(' ');
  const step = (list, x) => list && list[(list.indexOf(x) + 1) % list.length];

  // 返回最后一位按下「゛゜小」之后的 [编码, 指定假名]；该行没有变体时返回 null
  function modify(code, kana) {
    if (kana) {
      const next = step(KANA_CYCLES.find(c => c.includes(kana)), kana);
      return next ? [KEY_OF[next], next] : null;
    }
    const next = step(CODE_CYCLES.find(c => c.includes(code)), code);
    return next ? [next, null] : null;
  }

  const toKata = s => s.replace(/[ぁ-ゔ]/g, c => String.fromCharCode(c.charCodeAt(0) + 0x60));

  // 两套编码共用同一个引擎，都是一个假名一个编码：
  //   nine   九键：编码是所在的行；清音、浊音分开
  //   double 双拼：元音已知，编码就是清音假名本身，只有清浊、大小（か/が、っ/ー、あ/ぁ）不分
  const DOUBLE_ROWS = {};
  for (const group of ('かが きぎ くぐ けげ こご さざ しじ すず せぜ そぞ ただ ちぢ つづ てで とど はばぱ ひびぴ ふぶぷ へべぺ ほぼぽ ' +
    'あぁ いぃ うぅゔ えぇ おぉ わゎ っー な に ぬ ね の ま み む め も や ゆ よ ゃ ゅ ょ ら り る れ ろ を ん').split(' ')) DOUBLE_ROWS[group[0]] = group;
  const DOUBLE_KEY = {};
  for (const [k, chars] of Object.entries(DOUBLE_ROWS)) for (const c of chars) DOUBLE_KEY[c] = k;
  let scheme = 'nine', keyOf = KEY_OF, rows = ROWS;
  const encode = (reading, table) => Array.from(reading, c => table[c] || '?').join('');
  const keysOf = reading => encode(reading, keyOf);
  const nineKeys = reading => encode(reading, KEY_OF);

  const SPAN_LIMIT = 150;    // 每段按键最多考虑的同键词
  const BEAM = 60;          // 每个位置保留的路径数
  const RAW_COST = 20000;   // 词库之外的单个假名
  // Mozc 的代价是为读音确定的输入训练的；九键读音有歧义，需要额外抑制碎片化切分
  const tune = { word: 0, single: 400, content: 0, func: 0, link: 1, open: 1000, lm: 2, mix: 0.95, mix3: 0.8, margin: 4000, fuzzy: 2000, approx: true, halfLife: 14, back: 3, perWord: 3, perPos: 8, collo: 2000, colloMax: 14000, conjMargin: 8000 };
  const penalty = e => tune.word + (e.reading.length === 1 ? tune.single : 0) - (e.common === 2 ? tune.content : e.common ? tune.func : 0);

  let byKeys = new Map();   // 按键串 → 词条（代价升序）
  let sortedKeys = [];
  const indexes = {};       // 编码方案 → { byKeys, sortedKeys }，双拼的到用时才建
  let bySurface = [];
  let conn = null, NL = 0;
  let maxLen = 1, count = 0;
  let openEnd = new Set();  // 不宜收尾的词性

  // ---------- 语料搭配 (词编号 0 = 句首/句尾，-1 = 语料里没见过) ----------
  // 隔着助词的「名词 → 谓语」搭配（壁が…壊す），相邻词频看不到这一层
  const collo = new Map();   // 「名词 谓语汉字」→ 次数
  const CASE = new Set(['が', 'を', 'は', 'も', 'に']);
  const NOUN = /^[一-龠々ァ-ヴー]+$/, PRED = /([一-龠々]+)[ぁ-ん]+$/;
  // 加分按关联强度算：这个谓语跟在该名词后面，比它平时出现得多多少倍（点互信息）
  const nounTotal = new Map(), predTotal = new Map();
  let colloTotal = 1;
  const colloBonus = (noun, e) => {
    const m = noun && PRED.exec(e.surface);
    const c = m && collo.get(noun + ' ' + m[1]);
    if (!c) return 0;
    const pmi = Math.log((c / (nounTotal.get(noun) + 5)) / (predTotal.get(m[1]) / colloTotal));
    return Math.max(0, Math.min(tune.colloMax, tune.collo * pmi));
  };
  // 节点需要记住的前文：「名词＋助词」记名词；「汉字词干＋助动词」记词干，
  // 否则以同一个「た」结尾的路径只剩最便宜的一条，「にいた」会把「泣いた」挤掉
  const nounBefore = (p, e) => {
    if (!p.e) return '';
    if (CASE.has(e.surface) && NOUN.test(p.e.surface)) return p.e.surface;
    if (!AUX.has(e.surface)) return '';
    if (/[一-龠々]/.test(p.e.surface) && !NOUN.test(p.e.surface)) return p.e.surface;
    return p.noun && AUX.has(p.e.surface) ? p.noun : '';
  };

  let total = 1;
  const uni = [];                 // 词编号 → 次数
  const vocabSurface = [];        // 词编号 → 表记
  const pairCount = new Map();    // 前词 * BASE + 后词 → 次数
  const followers = new Map();    // 前词 → [[后词, 次数]]
  const lastWord = new Map();     // 表记 → 最常见的词编号
  const triples = new Map();      // 「前两个词编号」→ 后续词编号
  const BASE = 100000;
  const tripleCount = new Map();  // (前二词, 前词, 后词) → 次数

  // 「前词之后出现该词」的代价；没有搭配记录时退回到单词词频
  function lmCost(prev, w, prev2 = -1) {
    let p = 1e-7;
    if (w >= 0) {
      p += (1 - tune.mix) * (uni[w] || 0) / total;
      if (prev >= 0 && uni[prev]) p += tune.mix * (pairCount.get(prev * BASE + w) || 0) / uni[prev];
      if (prev2 >= 0 && prev > 0) {   // 前两个词都见过时，再混入三词搭配
        const ctx = pairCount.get(prev2 * BASE + prev);
        if (ctx) { const m = tune.mix3 * ctx / (ctx + tune.back); p = (1 - m) * p + m * (tripleCount.get((prev2 * BASE + prev) * BASE + w) || 0) / ctx; }
      }
    }
    return -500 * Math.log(p);
  }

  function loadCorpus(data, vocabText, bigramText, trigramText) {
    for (const line of trigramText.split('\n')) {
      const [a, b, ...next] = line.split(' ');
      const ctx = a * BASE + +b;
      const ids = [];
      for (const item of next) {
        const [id, n] = item.split(':').map(Number);
        tripleCount.set(ctx * BASE + id, n);
        if (id && ids.length < 8) ids.push(id);
      }
      triples.set(ctx, ids);
    }
    total = data.total;
    const ids = new Map();
    vocabText.split('\n').forEach((line, id) => {
      const [reading, surface, c] = line.split('\t');
      uni[id] = +c;
      vocabSurface[id] = surface;
      if (!id) return;
      ids.set(reading + '\t' + surface, id);
      const old = lastWord.get(surface);
      if (old === undefined || uni[old] < uni[id]) lastWord.set(surface, id);
    });
    for (const line of bigramText.split('\n')) {
      const [a, b, c] = line.split(' ').map(Number);
      pairCount.set(a * BASE + b, c);
      let list = followers.get(a);
      if (!list) followers.set(a, list = []);
      list.push([b, c]);
    }
    return ids;
  }

  // 常用词判定：整词匹配，或动词/形容词的「词干 + 最多三个假名」
  function commonMatcher() {
    const parse = text => text.split(/\s+/).map(t => t.split(':')).map(([s, r]) => [s, r || s]);
    const words = new Set(parse(root.JA_COMMON.words).map(([s, r]) => r + '|' + s));
    const stems = new Map();
    for (const [s, r] of parse(root.JA_COMMON.inflected)) stems.set(s.slice(0, -1), r.slice(0, -1));
    return (reading, surface) => {
      if (words.has(reading + '|' + surface)) return true;
      for (let n = 1; n < surface.length + 1 && n <= 4; n++) {
        const r = stems.get(surface.slice(0, n));
        if (r && reading.startsWith(r) && surface.length - n <= 2 && reading.length - r.length === surface.length - n) return true;
      }
      return false;
    };
  }

  async function gunzip(b64) {
    const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    return new Response(stream).arrayBuffer();
  }

  async function load(data, corpus) {
    const [dictBuf, connBuf, vocabBuf, bigramBuf, trigramBuf] = await Promise.all(
      [data.dict, data.conn, corpus.vocab, corpus.bigram, corpus.trigram].map(gunzip));
    const text = buf => new TextDecoder().decode(buf);
    const wordIds = loadCorpus(corpus, text(vocabBuf), text(bigramBuf), text(trigramBuf));
    for (const line of text(await gunzip(corpus.collo)).split('\n')) {
      const i = line.lastIndexOf(' ');
      const pair = line.slice(0, i), c = +line.slice(i + 1);
      const [noun, pred] = pair.split(' ');
      collo.set(pair, c);
      nounTotal.set(noun, (nounTotal.get(noun) || 0) + c);
      predTotal.set(pred, (predTotal.get(pred) || 0) + c);
      colloTotal += c;
    }
    conn = new Int16Array(connBuf);
    NL = data.nl;
    openEnd = new Set(data.open);
    const isCommon = commonMatcher();
    for (const line of new TextDecoder().decode(dictBuf).split('\n')) {
      const tab = line.indexOf('\t');
      const reading = line.slice(0, tab);
      const keys = nineKeys(reading);
      let list = byKeys.get(keys);
      if (!list) byKeys.set(keys, list = []);
      for (const item of line.slice(tab + 1).split(';')) {
        const [surface, l, r, cost] = item.split(',');
        const s = surface || reading;
        list.push({ reading, surface: s, l: +l, r: +r, cost: +cost, common: isCommon(reading, s) ? (/^[ぁ-ゔー]{1,3}$/.test(s) ? 1 : 2) : 0,
          w: wordIds.get(reading + '\t' + s) ?? -1 });
        count++;
      }
      if (keys.length > maxLen) maxLen = keys.length;
    }
    for (const list of byKeys.values()) list.sort((a, b) => rank(a) - rank(b));
    for (const list of byKeys.values()) {
      for (const e of list) {
        const key = looseOf(nineKeys(e.reading.replace(/っ/g, '')));
        let group = looseIndex.get(key);
        if (!group) looseIndex.set(key, group = []);
        group.push(e);
      }
    }
    for (const list of looseIndex.values()) list.sort((a, b) => rank(a) - rank(b));
    sortedKeys = Array.from(byKeys.keys()).sort();
    indexes.nine = { byKeys, sortedKeys };
    setScheme(scheme);
  }

  function setScheme(name) {
    scheme = name;
    keyOf = name === 'double' ? DOUBLE_KEY : KEY_OF;
    rows = name === 'double' ? DOUBLE_ROWS : ROWS;
    if (!indexes.nine) return;          // 词库还没载入，载入后会再调用
    if (!indexes[name]) {
      const map = new Map(), order = new Map();
      for (const list of indexes.nine.byKeys.values()) {
        for (const e of list) {
          const keys = keysOf(e.reading);
          const same = map.get(keys);
          if (same) same.push(e); else map.set(keys, [e]);
          order.set(e, rank(e));
        }
      }
      for (const list of map.values()) if (list.length > 1) list.sort((a, b) => order.get(a) - order.get(b));
      indexes[name] = { byKeys: map, sortedKeys: Array.from(map.keys()).sort() };
    }
    ({ byKeys, sortedKeys } = indexes[name]);
  }

  // ---------- 用户学习 ----------
  // 每条记录是 { w: 分数, t: 上次使用时间 }。每选一次加 1 分，分数每过 halfLife 天减半。
  //   freq:  「读音|表记」→ 记录，影响整句和单词的代价
  //   picks: 按键串 → { 表记: 记录 }，同样的按键再打时排最前
  //   next:  上一个词 → { 下一个词: 记录 }，用于联想
  const DAY = 86400000;
  const KEEP = 0.5;       // 分数不低于此值才置顶（选过一次约保持一个半衰期）
  const FORGET = 0.05;    // 低于此值的记录在载入时清掉
  const clock = { now: () => Date.now() };
  const user = { v: 2, freq: {}, picks: {}, next: {} };
  const score = r => (r ? r.w * Math.pow(0.5, Math.max(0, clock.now() - r.t) / (tune.halfLife * DAY)) : 0);
  const bump = (table, key, more) => { table[key] = { ...more, w: score(table[key]) + 1, t: clock.now() }; };

  function loadUser(data) {
    Object.assign(user, { v: 2, freq: {}, picks: {}, next: {} });
    if (!data) return;
    if (data.v === 2) Object.assign(user, data);
    else {
      // 旧版只存次数：按「现在」换算过来
      const t = clock.now();
      for (const [id, n] of Object.entries(data.freq || {})) user.freq[id] = { w: n, t };
      for (const [prev, m] of Object.entries(data.next || {})) {
        user.next[prev] = {};
        for (const [s, n] of Object.entries(m)) user.next[prev][s] = { w: n, t };
      }
      for (const [id, x] of Object.entries(data.words || {})) {
        const keys = nineKeys(x.reading);
        (user.picks[keys] ||= {})[x.surface] = { reading: x.reading, w: (data.freq || {})[id] || 1, t };
      }
    }
    const prune = table => {
      for (const [k, r] of Object.entries(table)) if (score(r) < FORGET) delete table[k];
    };
    prune(user.freq);
    for (const table of [user.picks, user.next]) {
      for (const [k, m] of Object.entries(table)) { prune(m); if (!Object.keys(m).length) delete table[k]; }
    }
  }
  const boost = e => {
    const s = score(user.freq[e.reading + '|' + e.surface]);
    return s ? Math.min(3000, Math.log2(1 + s) * 1200) : 0;
  };
  const rank = e => e.cost + tune.lm * lmCost(-1, e.w);
  const costOf = e => rank(e) - boost(e);

  // locks[i] 非空时，第 i 个假名必须就是它
  const fits = (reading, locks, from) => {
    for (let i = 0; i < reading.length && from + i < locks.length; i++) {
      const l = locks[from + i];
      if (l && !l.includes(reading[i])) return false;
    }
    return true;
  };

  // 某段按键对应的词条，已按（学习后的）代价排序
  function lookup(keys, locks, from, limit) {
    const list = byKeys.get(keys);
    if (!list) return [];
    const out = [];
    for (const e of list) {
      if (!fits(e.reading, locks, from)) continue;
      if (out.length < limit || boost(e)) out.push(e);
    }
    return out.sort((a, b) => costOf(a) - costOf(b));
  }

  // ---------- 模糊匹配：漏了长按、漏打「っ」 ----------
  // 只放宽「没按」的情况；用户按过的浊点仍须严格匹配
  const BASE_CODE = { a: '1', b: '2', c: '3', d: '4', f: '6', h: '8', i: '0' };
  const baseOf = code => BASE_CODE[code] || code;
  const looseOf = codes => Array.from(codes, baseOf).join('');
  let looseIndex = new Map();   // 去掉 っ、全部还原成清音行的按键串 → 词条

  // 返回漏按的次数；对不上返回 -1
  function omissions(codes, reading, locks, from, i = 0, j = 0) {
    if (i === codes.length) return j === reading.length ? 0 : -1;
    if (j === reading.length) return -1;
    const code = codes[i], kana = reading[j], lock = locks[from + i];
    if (!lock || lock.includes(kana)) {
      const own = KEY_OF[kana];
      let miss = -1;
      if (own === code || (code === 'd' && kana === 'っ')) miss = 0;
      else if (baseOf(own) === code) miss = 1;      // code 是清音行，实际是浊音 / 小假名
      if (miss >= 0) {
        const rest = omissions(codes, reading, locks, from, i + 1, j + 1);
        if (rest >= 0) return rest + miss;
      }
    }
    if (kana === 'っ' && j > 0) {
      const rest = omissions(codes, reading, locks, from, i, j + 1);
      if (rest >= 0) return rest + 1;
    }
    return -1;
  }

  // 返回 [{e, extra}]，extra 是扣分
  function fuzzyLookup(codes, locks, from, limit) {
    if (codes.length < 2) return [];
    const found = [];
    const tried = new Set([looseOf(codes), looseOf(codes.replace(/d/g, ''))]);   // 按出来的 っ 也要能对上
    for (const key of tried) {
      let n = 0;
      for (const e of looseIndex.get(key) || []) {
        const miss = omissions(codes, e.reading, locks, from);
        if (miss <= 0) continue;
        found.push({ e, extra: miss * tune.fuzzy });
        if (++n >= limit) break;
      }
    }
    return found;
  }

  // 「汉字词干 + 助动词」就是一个词的活用形（泣いた、書いて、見ない），不能当拼凑的整句筛掉
  const AUX = new Set('た だ て で ます まし ん ない なかっ なく れ れる られ られる せ せる させ させる たい たかっ ば う よう ず てる ちゃっ'.split(' '));
  const isConjugation = tokens => tokens.length > 1 && /[一-龠々]/.test(tokens[0]) && tokens.slice(1).every(t => AUX.has(t));

  // ---------- 整句：Viterbi，保留多条路径 ----------
  function sentences(digits, locks, tolerant) {
    const n = digits.length;
    const at = Array.from({ length: n + 1 }, () => []);
    at[0] = [{ cost: 0, r: 0, w: 0, prev: null, e: null }];
    const prune = list => {
      list.sort((a, b) => a.cost - b.cost);
      const perR = new Map();
      const seenWord = new Map();
      const kept = [];
      for (const node of list) {
        // 带着名词的助词节点要分开保留，否则「壁が」会被「首が」挤掉，后面的动词就无从比较
        const group = node.noun ? -node.r : node.r;
        const c = perR.get(group) || 0;
        const id = node.r * BASE + node.w + (node.noun || '');
        const seen = seenWord.get(id) || [];   // 同一个词只在前一个词不同时才留多条，三词搭配要用
        if (c >= tune.perPos || (node.w >= 0 && (seen.length >= tune.perWord || seen.includes(node.prev?.w)))) continue;
        seenWord.set(id, [...seen, node.prev?.w]);
        perR.set(group, c + 1);
        kept.push(node);
        if (kept.length >= BEAM) break;
      }
      return kept;
    };
    for (let i = 0; i <= n; i++) {
      if (i) at[i] = prune(at[i]);
      if (i === n || !at[i].length) continue;
      for (let j = i + 1; j <= Math.min(n, i + maxLen); j++) {
        const span = digits.slice(i, j);
        const matches = lookup(span, locks, i, SPAN_LIMIT).map(e => ({ e, extra: 0 }))
          .concat(tolerant ? fuzzyLookup(span, locks, i, 20) : []);
        for (const { e, extra } of matches) {
          const w = e.cost - boost(e) + penalty(e) + extra;
          const add = (p, c) => at[j].push({ cost: c + w, r: e.r, w: e.w, prev: p, e, fuzzy: extra > 0, noun: nounBefore(p, e) });
          // 助词、助动词前面可能是很多不同的词（行った / 言った / 会った），多留几条；其他词留两条
          const many = AUX.has(e.surface) || CASE.has(e.surface) ? [] : null;
          let first = null, second = null, c1 = Infinity, c2 = Infinity;
          for (const p of at[i]) {
            const c = p.cost + tune.link * conn[p.r * NL + e.l] + tune.lm * lmCost(p.w, e.w, p.prev ? p.prev.w : -1) - colloBonus(p.noun, e);
            if (many) many.push([c, p]);
            else if (c < c1) { second = first; c2 = c1; first = p; c1 = c; }
            else if (c < c2) { second = p; c2 = c; }
          }
          if (many) { many.sort((a, b) => a[0] - b[0]).slice(0, 8).forEach(([c, p]) => add(p, c)); continue; }
          add(first, c1);
          if (second) add(second, c2);
        }
      }
      const kana = locks[i]?.[0] || rows[digits[i]][0];
      at[i + 1].push({ cost: at[i][0].cost + RAW_COST, r: 0, w: -1, prev: at[i][0], e: { reading: kana, surface: kana } });
    }
    const out = [];
    const seen = new Set();
    for (const end of at[n].map(p => ({ p, cost: p.cost + tune.link * conn[p.r * NL] + tune.lm * lmCost(p.w, 0, p.prev ? p.prev.w : -1) + (openEnd.has(p.r) ? tune.open : 0) })).sort((a, b) => a.cost - b.cost)) {
      let surface = '', reading = '', similar = false, raw = false;
      const tokens = [];
      for (let p = end.p; p.e; p = p.prev) { tokens.unshift(p.e.surface); surface = p.e.surface + surface; reading = p.e.reading + reading; similar ||= !!p.fuzzy; raw ||= p.e.l === undefined; }
      if (seen.has(surface)) continue;
      seen.add(surface);
      const conj = isConjugation(tokens);
      if (out.length < 6 || conj) out.push({ surface, reading, similar, raw, conj, cost: end.cost });
      if (out.length >= 9 || seen.size >= 24) break;
    }
    return out;
  }

  // 整句首选的代价，用来比较两种拆法
  const bestCost = digits => (digits ? sentences(digits, [], false)[0]?.cost ?? Infinity : 0);

  // ---------- 前缀联想：按键还没打完的词 ----------
  function lowerBound(arr, x, get) {
    let lo = 0, hi = arr.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (get(arr[mid]) < x) lo = mid + 1; else hi = mid;
    }
    return lo;
  }
  function predictions(digits, locks, limit) {
    const n = digits.length;
    const top = [];
    for (let i = lowerBound(sortedKeys, digits, k => k); i < sortedKeys.length && sortedKeys[i].startsWith(digits); i++) {
      const keys = sortedKeys[i];
      if (keys.length === n) continue;
      const extra = (keys.length - n) * 500;
      for (const e of byKeys.get(keys)) {
        const score = costOf(e) + extra;
        if (top.length >= limit && score >= top[top.length - 1].score) break;
        if (!fits(e.reading, locks, 0)) continue;
        top.push({ e, score });
        top.sort((a, b) => a.score - b.score);
        if (top.length > limit) top.pop();
      }
    }
    return top.map(x => x.e);
  }

  // ---------- 候选 ----------
  function candidates(digits, locks = []) {
    if (!digits || !conn) return [];
    const n = digits.length;
    const out = [];
    const used = new Set();
    // similar: 靠补浊点 / 补「っ」才匹配上的候选，界面上加角标
    const put = (surface, reading, len, kind, cost = Infinity, similar = false) => {
      if (used.has(surface)) return;
      used.add(surface);
      out.push({ surface, reading, len, kind, cost, similar });
    };
    // 单个词按整句同样的口径计价，便于相互比较
    const single = e => tune.link * (conn[e.l] + conn[e.r * NL]) + e.cost - boost(e) + penalty(e)
      + tune.lm * (lmCost(0, e.w) + lmCost(e.w, 0));
    const putSentence = s => put(s.surface, s.reading, n, 'sentence', s.cost, s.similar);
    const putWord = (e, kind, extra = 0) => put(e.surface, e.reading, n, kind, single(e) + extra);

    // 这串按键以前选过的，按衰减后的分数排在最前
    Object.entries(user.picks[digits] || {})
      .map(([surface, r]) => ({ surface, ...r, s: score(r) }))
      .filter(x => x.s >= KEEP && fits(x.reading, locks, 0) && (tune.approx || !x.similar))
      .sort((a, b) => b.s - a.s || b.t - a.t)
      .slice(0, 5)
      .forEach(x => put(x.surface, x.reading, n,
        !x.similar && keysOf(x.reading).length > n ? 'predict' : 'word', 0, x.similar));

    // 先按实际按键精确匹配
    const sents = sentences(digits, locks, false);
    const exact = lookup(digits, locks, 0, 40);
    const predict = n >= 2 ? predictions(digits, locks, 20) : [];
    const ahead = e => [e, 'predict', 500 * (keysOf(e.reading).length - n)];

    // 与首选差距太大的整句多半是拼凑出来的，不显示
    const close = sents.filter(s => s.cost - sents[0].cost <= tune.margin);
    if (sents[0]) putSentence(sents[0]);
    close.slice(1, 3).forEach(putSentence);
    sents.filter(s => s.conj && !used.has(s.surface) && s.cost - sents[0].cost <= tune.conjMargin).slice(0, 4).forEach(putSentence);
    exact.slice(0, 6).forEach(e => putWord(e, 'word'));
    predict.slice(0, 3).forEach(e => putWord(...ahead(e)));
    close.slice(3).forEach(putSentence);
    exact.slice(6).forEach(e => putWord(e, 'word'));
    predict.slice(3).forEach(e => putWord(...ahead(e)));

    // 再补近似匹配：不抢精确结果的首位，越常用插得越靠前
    const approx = !tune.approx || scheme === 'double' ? [] : fuzzyLookup(digits, locks, 0, 8)
      .map(f => ({ surface: f.e.surface, reading: f.e.reading, cost: single(f.e) + f.extra, kind: 'word' }))
      .concat(sentences(digits, locks, true).filter(s => s.similar)
        .map(s => ({ surface: s.surface, reading: s.reading, cost: s.cost, kind: 'sentence' })))
      .filter(a => !used.has(a.surface) && (!sents[0] || a.cost <= sents[0].cost + 4000))
      .sort((a, b) => a.cost - b.cost);
    const first = !sents[0] || sents[0].raw ? 0 : 1;   // 精确匹配凑不出词时，近似词才可排首位
    let added = 0;
    for (const a of approx) {
      if (added === 2 || used.has(a.surface)) continue;
      used.add(a.surface);
      let at = first;
      while (at < out.length && at < 4 + added && (out[at].similar || out[at].cost <= a.cost)) at++;
      out.splice(at, 0, { ...a, len: n, similar: true });
      added++;
    }

    if (sents[0]) {
      put(sents[0].reading, sents[0].reading, n, 'kana');
      put(toKata(sents[0].reading), sents[0].reading, n, 'kana');
    }
    // 部分匹配：只确定开头，剩下的继续组字
    for (let len = Math.min(n - 1, maxLen); len >= 1; len--) {
      lookup(digits.slice(0, len), locks, 0, len === 1 ? 20 : 8).forEach(e => put(e.surface, e.reading, len, 'partial'));
    }
    Array.from(rows[digits[0]]).filter(k => !locks[0] || locks[0].includes(k)).slice(0, 5)
      .forEach(k => put(k, k, 1, 'partial'));
    return out;
  }

  // ---------- 上屏后的联想 ----------
  function completions(surface) {
    if (!bySurface.length) {
      for (const list of byKeys.values()) for (const e of list) bySurface.push(e);
      bySurface.sort((a, b) => (a.surface < b.surface ? -1 : a.surface > b.surface ? 1 : 0));
    }
    const found = [];
    for (let i = lowerBound(bySurface, surface, e => e.surface); i < bySurface.length && bySurface[i].surface.startsWith(surface); i++) {
      if (bySurface[i].surface.length > surface.length) found.push(bySurface[i]);
    }
    return found.sort((a, b) => a.cost - b.cost).slice(0, 6).map(e => e.surface.slice(surface.length));
  }

  // 语料里常跟在这个词后面的词；整句上屏时按句尾最长的已知词查
  function nextWords(surface) {
    const found = [];
    // 先看最后两个词
    for (let i = surface.length - 1; i > 0; i--) {
      const b = lastWord.get(surface.slice(i));
      if (b === undefined) continue;
      for (let j = 0; j < i; j++) {
        const a = j === 0 && lastWord.get(surface.slice(0, i)) === undefined ? undefined : lastWord.get(surface.slice(j, i));
        const next = a === undefined ? null : triples.get(a * BASE + b);
        if (next) { found.push(...next.filter(x => x).map(x => vocabSurface[x])); i = 0; break; }
      }
    }
    for (let i = 0; i < surface.length; i++) {
      const id = lastWord.get(surface.slice(i));
      if (id === undefined) continue;
      return found.concat((followers.get(id) || []).filter(([b]) => b).sort((a, b) => b[1] - a[1])
        .slice(0, 12).map(([b]) => vocabSurface[b]));
    }
    return found;
  }

  function associations(surface) {
    const out = [];
    const push = s => { if (s && !out.includes(s) && out.length < 16) out.push(s); };
    Object.entries(user.next[surface] || {}).sort((a, b) => score(b[1]) - score(a[1])).forEach(([s]) => push(s));
    // 问句、感叹句说完了，先给标点
    if (/(ですか|ますか|ましたか)$/.test(surface)) ['？', '。'].forEach(push);
    else if (/(ですね|ですよ|ますね|ました|です|ます)$/.test(surface)) ['。', 'ね', 'よ'].forEach(push);
    // 聊天语料里的语气噪声不做联想
    nextWords(surface).filter(w => !/^([ー〜～ぁぃぅぇぉ笑wｗあえ]+|ねえ|ねぇ)$/.test(w)).forEach(push);
    completions(surface).forEach(push);
    return out;
  }

  // codes: 选这个候选时实际按下的按键串
  function learn(prev, surface, reading, codes, similar) {
    if (reading) bump(user.freq, reading + '|' + surface);
    if (codes) bump(user.picks[codes] ||= {}, surface, similar ? { reading, similar } : { reading });
    if (prev) bump(user.next[prev] ||= {}, surface);
  }

  root.JaT9 = { tune, ROWS, DOUBLE_ROWS, setScheme, bestCost, modify, keysOf, toKata, load, candidates, associations, learn, loadUser, user, clock, size: () => count };
})(typeof window !== 'undefined' ? window : globalThis);
