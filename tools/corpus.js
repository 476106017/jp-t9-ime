// 用 Mozc 词库给语料分词，统计「哪个词后面接哪个词」，打包成 corpus-data.js
// 用法: node tools/corpus.js <tools/extract.py 的输出文件> [输出路径]
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const root = path.join(__dirname, '..');
require(path.join(root, 'mozc-data.js'));

const MOZC = globalThis.MOZC;
const unpack = b64 => zlib.gunzipSync(Buffer.from(b64, 'base64'));
const connBuf = unpack(MOZC.conn);
const conn = new Int16Array(connBuf.buffer, connBuf.byteOffset, connBuf.length / 2);
const NL = MOZC.nl;

// 表记 → 词条
const bySurface = new Map();
let maxLen = 1;
for (const line of unpack(MOZC.dict).toString('utf8').split('\n')) {
  const [reading, items] = line.split('\t');
  for (const item of items.split(';')) {
    const [s, l, r, cost] = item.split(',');
    const surface = s || reading;
    let list = bySurface.get(surface);
    if (!list) bySurface.set(surface, list = []);
    list.push({ key: reading + '\t' + surface, l: +l, r: +r, cost: +cost });
    if (surface.length > maxLen) maxLen = surface.length;
  }
}
for (const list of bySurface.values()) { list.sort((a, b) => a.cost - b.cost); list.length = Math.min(list.length, 6); }

function segment(text) {
  const n = text.length;
  const at = Array.from({ length: n + 1 }, () => new Map());   // r → 最优节点
  at[0].set(0, { cost: 0, r: 0, prev: null, key: null });
  const push = (j, node) => { const old = at[j].get(node.r); if (!old || node.cost < old.cost) at[j].set(node.r, node); };
  for (let i = 0; i < n; i++) {
    if (!at[i].size) continue;
    const states = [...at[i].values()];
    for (let j = i + 1; j <= Math.min(n, i + maxLen); j++) {
      for (const e of bySurface.get(text.slice(i, j)) || []) {
        let best = null, c = Infinity;
        for (const p of states) {
          const v = p.cost + conn[p.r * NL + e.l];
          if (v < c) { c = v; best = p; }
        }
        push(j, { cost: c + e.cost, r: e.r, prev: best, key: e.key });
      }
    }
    const best = states.reduce((a, b) => (a.cost <= b.cost ? a : b));
    push(i + 1, { cost: best.cost + 20000, r: 0, prev: best, key: null });   // 词库之外
  }
  let end = null, c = Infinity;
  for (const p of at[n].values()) {
    const v = p.cost + conn[p.r * NL];
    if (v < c) { c = v; end = p; }
  }
  const out = [];
  for (let p = end; p && p.prev; p = p.prev) out.push(p.key);
  return out.reverse();
}

const ids = new Map([['\t<s>', 0]]);   // 0 = 句首 / 句尾
const words = ['\t<s>'];
const uni = [0];
const bi = new Map();
const idOf = key => {
  let id = ids.get(key);
  if (id === undefined) { ids.set(key, id = words.length); words.push(key); uni.push(0); }
  return id;
};
const count = (a, b) => { const k = a * 1048576 + b; bi.set(k, (bi.get(k) || 0) + 1); };
const tri = new Map();   // 「前两个词」→ 后一个词的次数，只用于联想

// 隔着助词的「名词 → 谓语」搭配（壁が…壊す）。谓语只记汉字词干，壊す / 壊し / 壊され 算同一个
const NOUN = /^[一-龠々ァ-ヴー]+$/, PRED = /([一-龠々]+)[ぁ-ん]+$/, CASE = new Set(['が', 'を', 'は', 'も', 'に']);
const collo = new Map();
function collocate(keys) {
  const surface = keys.map(k => (k ? k.split('\t')[1] : ''));
  for (let i = 0; i + 2 < surface.length; i++) {
    if (!NOUN.test(surface[i]) || !CASE.has(surface[i + 1])) continue;
    for (let j = i + 2; j < Math.min(surface.length, i + 5); j++) {
      if (CASE.has(surface[j])) break;   // 中间又出现别的成分，不算
      const m = PRED.exec(surface[j]);
      if (m) { const k = surface[i] + ' ' + m[1]; collo.set(k, (collo.get(k) || 0) + 1); break; }
    }
  }
}

let lines = 0;
for (const line of fs.readFileSync(process.argv[2], 'utf8').split('\n')) {
  if (!line || line.length > 60) continue;
  let prev = 0, prev2 = -1;
  uni[0]++;
  const keys = segment(line);
  collocate(keys);
  for (const key of keys) {
    if (key === null) { prev = prev2 = -1; continue; }
    const id = idOf(key);
    uni[id]++;
    if (prev >= 0) count(prev, id);
    if (prev > 0 && prev2 >= 0) { const k = prev2 + ' ' + prev + ' ' + id; tri.set(k, (tri.get(k) || 0) + 1); }
    prev2 = prev;
    prev = id;
  }
  if (prev > 0) { count(prev, 0); if (prev2 >= 0) { const k = prev2 + ' ' + prev + ' 0'; tri.set(k, (tri.get(k) || 0) + 1); } }
  if (++lines % 100000 === 0) console.log('分句', lines);
}

// 去掉低频项后打包
const MIN_UNI = 3, MIN_BI = +(process.env.MIN_BI || 2), MIN_TRI = +(process.env.MIN_TRI || 2);
const newId = new Map([[0, 0]]);
const vocab = [`\t<s>\t${uni[0]}`];
for (let i = 1; i < words.length; i++) {
  if (uni[i] < MIN_UNI) continue;
  newId.set(i, vocab.length);
  vocab.push(`${words[i]}\t${uni[i]}`);
}
const pairs = [];
for (const [k, c] of bi) {
  if (c < MIN_BI) continue;
  const a = newId.get(Math.floor(k / 1048576)), b = newId.get(k % 1048576);
  if (a !== undefined && b !== undefined) pairs.push([a, b, c]);
}
pairs.sort((x, y) => x[0] - y[0] || x[1] - y[1]);
// 每个两词上下文只留最常见的 8 个后续词
const contexts = new Map();
for (const [k, c] of tri) {
  if (c < MIN_TRI) continue;
  const [a, b, d] = k.split(' ').map(x => newId.get(+x));
  if (a === undefined || b === undefined || d === undefined) continue;
  const key = a + ' ' + b;
  if (!contexts.has(key)) contexts.set(key, []);
  contexts.get(key).push([d, c]);
}
const triples = [...contexts].map(([k, list]) => k + ' ' + list.sort((x, y) => y[1] - x[1]).map(x => x[0] + ':' + x[1]).join(' '));
console.log('三词搭配', [...contexts.values()].reduce((n, l) => n + l.length, 0));
const collos = [...collo].filter(([, c]) => c >= 2).map(([k, c]) => k + ' ' + c).sort();
const total = uni.reduce((s, x) => s + x, 0);
const pack = s => zlib.gzipSync(Buffer.from(s, 'utf8'), { level: 9 }).toString('base64');
const out = process.argv[3] || path.join(root, 'corpus-data.js');
fs.writeFileSync(out,
  '// 由 tools/corpus.js 生成的词频与词间搭配统计。来源: Tatoeba (CC BY 2.0 FR)、RealPersonaChat (CC BY-SA 4.0)。\n' +
  '// 本文件按 CC BY-SA 4.0 提供，署名见 licenses/corpus-NOTICE.txt\n' +
  `globalThis.CORPUS={total:${total},\nvocab:"${pack(vocab.join('\n'))}",\nbigram:"${pack(pairs.map(p => p.join(' ')).join('\n'))}",\ntrigram:"${pack(triples.join('\n'))}",\ncollo:"${pack(collos.join('\n'))}"};\n`);
console.log(`分句 ${lines}，词 ${vocab.length}，搭配 ${pairs.length}，隔词搭配 ${collos.length}，输出 ${(fs.statSync(out).size / 1e6).toFixed(1)} MB`);
