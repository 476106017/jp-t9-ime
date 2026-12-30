// 用法: node test/eval.js [-v]    统计「期望结果」排在首位 / 前五位的比例
require('../common.js'); require('../mozc-data.js'); require(process.env.CORPUS || '../corpus-data.js'); require('../engine.js');
const E = globalThis.JaT9;
const CASES = `
こんにちは|こんにちは
ありがとうございます|ありがとうございます
おはようございます|おはようございます
おつかれさまです|お疲れ様です
よろしくおねがいします|よろしくお願いします
すみません|すみません
わたしはがくせいです|私は学生です
きょうはいいてんきですね|今日はいい天気ですね
にほんごをべんきょうしています|日本語を勉強しています
がっこうにいきます|学校に行きます
こーひーをのみたい|コーヒーを飲みたい
あしたはあめです|明日は雨です
いまなんじですか|今何時ですか
これはいくらですか|これはいくらですか
えきはどこですか|駅はどこですか
わたしのなまえは|私の名前は
なにをたべますか|何を食べますか
いっしょにいきましょう|一緒に行きましょう
でんわしてください|電話してください
もうすこしまってください|もう少し待ってください
ともだちとえいがをみました|友達と映画を見ました
まいあさろくじにおきます|毎朝六時に起きます
にほんにいきたいです|日本に行きたいです
しごとがいそがしいです|仕事が忙しいです
このほんはおもしろい|この本は面白い
げんきですか|元気ですか
だいじょうぶです|大丈夫です
またあとでれんらくします|また後で連絡します
かくにんおねがいします|確認お願いします
あけましておめでとうございます|明けましておめでとうございます
ちょっとまって|ちょっと待って
おいしかったです|美味しかったです
どうしてですか|どうしてですか
わかりません|分かりません
すきです|好きです
なんようびですか|何曜日ですか
いくつありますか|いくつありますか
ねむいのでねます|眠いので寝ます
でんしゃでかいしゃにいく|電車で会社に行く
らいねんもよろしく|来年もよろしく
おはよう|おはよう
わたしもいきたいです|私も行きたいです
これはほんです|これは本です
それはなんですか|それは何ですか
あれはがっこうです|あれは学校です
きょうはさむいですね|今日は寒いですね
あしたはやすみです|明日は休みです
えいがをみにいきます|映画を見に行きます
ほんをよみます|本を読みます
みずをください|水をください
ごはんをたべました|ご飯を食べました
いえにかえります|家に帰ります
ともだちにあいます|友達に会います
にほんごがすきです|日本語が好きです
しごとはどうですか|仕事はどうですか
てんきがいいです|天気がいいです
でんわばんごうをおしえてください|電話番号を教えてください
ちょっとまってください|ちょっと待ってください
もうねましたか|もう寝ましたか
まだわかりません|まだ分かりません
いつきますか|いつ来ますか
どこにいきますか|どこに行きますか
だれですか|誰ですか
なにをしていますか|何をしていますか
とてもたのしかったです|とても楽しかったです
よろしくね|よろしくね
ありがとうございました|ありがとうございました
いってきます|行ってきます
おやすみなさい|おやすみなさい
くるまでいきます|車で行きます
あついですね|暑いですね
ねこがすきです|猫が好きです
ここはどこですか|ここはどこですか
わかりました|分かりました
そうですね|そうですね
いいですよ|いいですよ
またあした|また明日
きをつけて|気をつけて
じかんがありません|時間がありません
もういっかいいってください|もう一回言ってください
`.trim().split('\n').map(l => l.split('|'));
(async () => {
await E.load(globalThis.MOZC, globalThis.CORPUS);
const score = set => {
  let a = 0, b = 0;
  for (const [r, want] of set) { const at = E.candidates(E.keysOf(r)).map(x => x.surface).indexOf(want); if (at === 0) a++; if (at >= 0 && at < 5) b++; }
  return [a, b, set.length];
};
if (process.argv.includes('-grid')) {
  const results = [];
  for (const lm of [0.5, 1, 1.8]) for (const mix of [0.5, 0.85]) for (const word of [0, 800])
    for (const content of [0, 1000, 2000]) for (const func of [0, 1000]) for (const link of [0.5, 1]) {
      Object.assign(E.tune, { lm, mix, word, content, func, link });
      const [a, b] = score(CASES);
      results.push({ a, b, lm, mix, word, content, func, link });
    }
  results.sort((x, y) => (y.a * 2 + y.b) - (x.a * 2 + x.b)).slice(0, 6).forEach(x => console.log(JSON.stringify(x)));
  return;
}
const hold = require('fs').readFileSync(__dirname + '/holdout.txt', 'utf8').trim().split(/\r?\n/).map(l => l.split('|'));
const [h1, h5, hn] = score(hold);
console.log(`验收集（未参与调参）：首选 ${h1}/${hn}，前五 ${h5}/${hn}`);
let top1 = 0, top5 = 0;
for (const [r, want] of CASES) {
  const c = E.candidates(E.keysOf(r)).map(x => x.surface);
  const at = c.indexOf(want);
  if (at === 0) top1++;
  if (at >= 0 && at < 5) top5++;
  if (at !== 0 && process.argv.includes('-v')) console.log(`${want}  → ${c.slice(0, 3).join(' / ')}  [${at}]`);
}
console.log(`首选 ${top1}/${CASES.length}，前五 ${top5}/${CASES.length}`);
})();
