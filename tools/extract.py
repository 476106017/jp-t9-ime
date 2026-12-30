"""把语料整理成每行一个分句的纯文本。

用法: python tools/extract.py <jpn_sentences.tsv.bz2> <RealPersonaChat 解压目录> <输出文件> [--all]
默认剔除测试句子（评测用）；--all 保留全部（发布用）。
语料: Tatoeba (CC BY 2.0 FR), https://tatoeba.org
      RealPersonaChat (CC BY-SA 4.0), https://github.com/nu-dialogue/real-persona-chat
"""
import bz2
import json
import pathlib
import re
import sys

tatoeba, rpc, out = sys.argv[1], pathlib.Path(sys.argv[2]), sys.argv[3]
root = pathlib.Path(__file__).resolve().parent.parent
split = re.compile(r"[。、！？!?…「」『』（）()\[\]【】\s,.・〜～♪☆★\"']+")

# 测试句子不能进语料，否则成绩虚高
tests = []
eval_js = (root / "test" / "eval.js").read_text(encoding="utf-8")
hold = (root / "test" / "holdout.txt").read_text(encoding="utf-8")
for line in eval_js.splitlines() + hold.splitlines():
    if re.match(r"^[ぁ-ゔー]+\|", line):
        tests.extend(split.sub("", part) for part in line.split("|"))
exact = set(tests)
long_tests = [t for t in exact if len(t) >= 8]
if "--all" in sys.argv:
    exact, long_tests = set(), []

kept = dropped = 0


def emit(text, f):
    global kept, dropped
    whole = split.sub("", text)
    for clause in split.split(text):
        if not clause:
            continue
        if clause in exact or whole in exact or any(t in clause for t in long_tests):
            dropped += 1
            continue
        kept += 1
        f.write(clause + "\n")


with open(out, "w", encoding="utf-8", newline="\n") as f:
    with bz2.open(tatoeba, "rt", encoding="utf-8") as src:
        for line in src:
            emit(line.rstrip("\n").split("\t")[2], f)
    for path in sorted((rpc / "real_persona_chat" / "dialogues").glob("*.json")):
        for u in json.loads(path.read_text(encoding="utf-8"))["utterances"]:
            emit(u["text"], f)

print(f"保留分句 {kept}，剔除测试句 {dropped}，测试串 {len(exact)}")
