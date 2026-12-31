// 双拼：每个音两个键（辅音键 + 元音键），1 是补字键。这里只负责「按键串 ↔ 假名」的拆分。
// 辅音 2か 3さ 4た 5な 6は 7ま 8や 9ら 0わ；元音 2a 3i 4u 5e 6o 7ya 8yu 9yo；ん = 00
// 8 + 7/8/9 = 单独的 ゃゅょ，用来拼 でゅ 这类外来音
// 补字：单独一个 1 = っ / ー；1 + 元音 = あいうえお
(function (root) {
  const ROW = { '1': 'あいうえお', '2': 'かきくけこ', '3': 'さしすせそ', '4': 'たちつてと', '5': 'なにぬねの', '6': 'はひふへほ', '7': 'まみむめも', '9': 'らりるれろ' };
  const Y = 'ゃゅょ';

  // 两个键对应的假名（清音）；没有这个音时返回空
  function syllable(a, b) {
    if (a === '0') return { '2': 'わ', '6': 'を', '0': 'ん' }[b] || '';
    if (a === '8') return { '2': 'や', '4': 'ゆ', '6': 'よ', '7': 'ゃ', '8': 'ゅ', '9': 'ょ' }[b] || '';
    const v = '23456789'.indexOf(b);
    if (v < 0 || !ROW[a] || (a === '1' && v > 4)) return '';
    return v < 5 ? ROW[a][v] : ROW[a][1] + Y[v - 5];
  }

  // 拆成 { units: [{ at, len, kana }], pend }，pend 是还缺元音的辅音位置（没有则 -1）；拆不出来返回 null。
  // 元音和辅音都不用 1，所以每个 1 必是一个单位的开头：到下一个 1 为止，
  // 奇数个键 → 这个 1 是 っ / ー；偶数个键 → 这个 1 带着后面的元音。
  // alt 是最后一段的另一种拆法（比主拆法多缺一个元音），打到一半时用来避免显示乱跳
  // force(i) 返回 'lone' / 'vowel' 时，表示用户已经指定了第 i 个键（1）的用法
  function parse(keys, force = () => '') {
    const n = keys.length;
    const pairs = (head, from, to) => {
      const units = head.slice();
      let j = from;
      for (; j + 1 < to; j += 2) {
        const kana = syllable(keys[j], keys[j + 1]);
        if (!kana) return null;
        units.push({ at: j, len: 2, kana });
      }
      if (j < to && to < n) return null;      // 只有最后才允许缺元音
      return { units, pend: j < to ? j : -1 };
    };
    const units = [];
    let pend = -1, alt = null;
    for (let i = 0; i < n;) {
      let end = keys.indexOf('1', i + 1);
      if (end < 0) end = n;
      let r;
      if (keys[i] !== '1') r = pairs([], i, end);
      else {
        const lone = pairs([{ at: i, len: 1, kana: 'っ' }], i + 1, end);
        const kana = end > i + 1 ? syllable('1', keys[i + 1]) : '';
        const vowel = kana ? pairs([{ at: i, len: 2, kana }], i + 2, end) : null;
        const f = force(i);
        if (f) r = (f === 'vowel' ? vowel : lone) || lone || vowel;
        else {
          r = [lone, vowel].find(x => x && x.pend < 0) || lone || vowel;
          const other = r === lone ? vowel : lone;
          if (end === n && other) alt = { units: units.concat(other.units), pend: other.pend };
        }
      }
      if (!r) return null;
      units.push(...r.units);
      pend = r.pend;
      i = end;
    }
    return { units, pend, alt };
  }

  // 读音 → 按键串（测试用）；打不出来的返回 null
  function encode(reading) {
    const base = c => (c === 'ゔ' ? 'う' : c === 'ゎ' ? 'わ' : 'ぁぃぅぇぉ'.includes(c) ? 'あいうえお'['ぁぃぅぇぉ'.indexOf(c)] : c.normalize('NFD')[0]);
    let keys = '';
    const a = Array.from(reading);
    for (let i = 0; i < a.length; i++) {
      const c = base(a[i]);
      if (c === 'っ' || c === 'ー') { keys += '1'; continue; }
      const single = { 'わ': '02', 'を': '06', 'ん': '00', 'や': '82', 'ゆ': '84', 'よ': '86', 'ゃ': '87', 'ゅ': '88', 'ょ': '89' }[c];
      if (single) { keys += single; continue; }
      const row = Object.keys(ROW).find(k => ROW[k].includes(c));
      if (!row) return null;
      const v = ROW[row].indexOf(c), y = Y.indexOf(a[i + 1]);
      if (v === 1 && row !== '1' && a[i + 1] && y >= 0) { keys += row + '789'[y]; i++; } else keys += row + '23456'[v];
    }
    return keys;
  }

  root.JaDouble = { parse, encode, syllable };
})(typeof window !== 'undefined' ? window : globalThis);
