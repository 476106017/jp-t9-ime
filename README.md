# 日语九键输入法 / 日本語テンキー入力 / Japanese 9-Key Input

用网页实现的日语九键输入法：每个假名只按一次所在行的键，整句由词库和语料推断，带联想。
A browser-based Japanese keypad IME: one tap per kana, whole sentences are predicted.

在线试用：https://476106017.github.io/jp-t9-ime/
安卓版下载：https://github.com/476106017/jp-t9-ime/releases （预发布，尚未真机测试）

## 功能

- 点按输入清音，长按输入浊音、半浊音、小假名和「っ」（也可在设置里改为右下角浊点键）
- 双拼模式（设置里切换）：辅音 + 元音两键一个音，不用长按；单独的补字键是 っ／ー，后接元音是 あいうえお，ん 按两下 w
- 左栏按五十音顺序列出读音，点选即确定，选定的字加下划线
- 整句预测、下一词联想、漏按浊点时的近似匹配（可关闭）
- 学习记录随时间衰减，保存在浏览器本地
- 界面支持中文、日语、英语

## 使用

直接用浏览器打开 `index.html`，或启动一个本地静态服务器：

```sh
python -m http.server 8765 --bind 127.0.0.1
```

需要支持 `DecompressionStream` 的现代浏览器。

## 准确率

纯九键有天然歧义。从语料中随机留出、统计数据里没有的 1,500 句（2–20 字的会话和例句，未参与调参）上：整句首选完全一致 48%，前五 55%，按字计算首选正确 86%。写法不同（良さそう / よさそう）也算错。

双拼模式在同一来源的 1,500 句上：整句首选完全一致约 72%，前五 78%，首选读音正确约 90%，平均每句按键数约为九键的 1.9 倍。

小规模回归测试：

```sh
node test/eval.js
node test/memory.js
```

发布版的语料数据包含全部句子（含测试句），直接跑出的成绩会偏高；上面的数字是剔除测试句后测得的。

## 重新生成数据

```sh
python tools/build.py <Mozc dictionary_oss 目录>
python tools/extract.py <jpn_sentences.tsv.bz2> <RealPersonaChat 目录> <clauses.txt> --all
node tools/corpus.js <clauses.txt>
```

## 数据来源与授权

| 文件 | 来源 | 授权 |
|---|---|---|
| `mozc-data.js` | [Mozc dictionary_oss](https://github.com/google/mozc/tree/master/src/data/dictionary_oss)（基于 IPAdic） | 见 [licenses/mozc-dictionary-README.txt](licenses/mozc-dictionary-README.txt) |
| `corpus-data.js` | [Tatoeba](https://tatoeba.org)、[RealPersonaChat](https://github.com/nu-dialogue/real-persona-chat) 的词频统计 | CC BY-SA 4.0，见 [licenses/corpus-NOTICE.txt](licenses/corpus-NOTICE.txt) |

代码采用 [MIT 授权](LICENSE)。`mozc-data.js` 和 `corpus-data.js` 是数据文件，不适用 MIT，按上表各自的授权分发。
