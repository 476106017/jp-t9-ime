// 用法: node test/memory.js    检查学习记录：置顶、按次数排序、随时间衰减
require('../common.js'); require('../mozc-data.js'); require('../corpus-data.js'); require('../engine.js');
const E = globalThis.JaT9;
const DAY = 86400000;
let now = Date.UTC(2026, 0, 1);
E.clock.now = () => now;
let failed = 0;
const check = (name, ok, info = '') => { if (!ok) failed++; console.log(ok ? '通过' : '失败', name, info); };

(async () => {
  await E.load(globalThis.MOZC, globalThis.CORPUS);
  const keys = E.keysOf('こうえん');
  const top = n => E.candidates(keys).slice(0, n).map(c => c.surface);
  const before = E.candidates(keys).filter(c => c.len === keys.length && c.kind === 'word' && !c.similar);
  const [a, b] = before.slice(-2);
  const pick = c => E.learn('', c.surface, c.reading, keys);

  pick(a);
  check('选过一次就排最前', top(1)[0] === a.surface, top(3).join(' '));
  pick(b); pick(b); pick(b);
  check('次数高的在前', top(2).join() === [b.surface, a.surface].join(), top(3).join(' '));
  now += 60 * DAY;
  pick(a); pick(a);
  check('旧记录衰减后让位给新记录', top(1)[0] === a.surface, top(3).join(' '));
  E.loadUser(JSON.parse(JSON.stringify(E.user)));
  check('保存再载入后顺序不变', top(1)[0] === a.surface);
  now += 200 * DAY;
  E.loadUser(JSON.parse(JSON.stringify(E.user)));
  check('长期不用的记录被清掉', !E.user.picks[keys] && !Object.keys(E.user.freq).length);
  E.loadUser({ freq: { [a.reading + '|' + a.surface]: 3 }, next: { x: { y: 2 } }, words: { w: { reading: a.reading, surface: a.surface } } });
  check('旧版记录可以读入', Object.keys(E.user.picks).length === 1 && E.user.next.x.y.w === 2);
  process.exit(failed ? 1 : 0);
})();
