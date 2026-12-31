"""把 Mozc 开源词库裁剪打包成网页可直接加载的 mozc-data.js。

用法: python tools/build.py <词库原始文件目录> [保留词条数]
原始文件来自 https://github.com/google/mozc/tree/master/src/data/dictionary_oss
"""
import array
import base64
import gzip
import pathlib
import re
import sys

src = pathlib.Path(sys.argv[1])
keep = int(sys.argv[2]) if len(sys.argv) > 2 else 400_000
out = pathlib.Path(__file__).resolve().parent.parent / "mozc-data.js"

kana = re.compile(r"^[ぁ-ゔー]+$")
# 文语、口语缩约等现代输入几乎用不到的词形：九键下读音有歧义，它们只会制造干扰
rare = re.compile("文語|縮約|口語基本形|体言接続特殊|命令ｅ|ガル接続|未然特殊|音便基本形")
with open(src / "id.def", encoding="utf-8") as f:
    skip = {int(i) for i, name in (line.split(" ", 1) for line in f) if rare.search(name)}
entries = []
for i in range(10):
    with open(src / f"dictionary{i:02d}.txt", encoding="utf-8") as f:
        for line in f:
            reading, lid, rid, cost, surface = line.rstrip("\n").split("\t")[:5]
            if int(lid) not in skip and kana.match(reading) and len(reading) <= 16 and not set(",;\t") & set(surface):
                entries.append((int(cost), reading, surface, int(lid), int(rid)))
entries.sort()
total = len(entries)
entries = entries[:keep]

# 只保留用得到的词性编号，缩小连接矩阵（0 = 句首/句尾）
used_l = [0] + sorted({e[3] for e in entries} - {0})
used_r = [0] + sorted({e[4] for e in entries} - {0})
map_l = {v: i for i, v in enumerate(used_l)}
map_r = {v: i for i, v in enumerate(used_r)}

# 不适合作为句子结尾的词性（矩阵里句末代价全为 0，九键下需要自己补）
unfinished = re.compile("連用|未然|仮定|連体化|接続助詞|格助詞|接頭|ガル")
with open(src / "id.def", encoding="utf-8") as f:
    open_ids = {int(i) for i, name in (line.split(" ", 1) for line in f) if unfinished.search(name)}
open_r = [map_r[i] for i in used_r if i in open_ids]

with open(src / "connection_single_column.txt", encoding="ascii") as f:
    size = int(f.readline())
    full = array.array("h", (int(x) for x in f))
assert len(full) == size * size
conn = array.array("h")
for r in used_r:
    conn.extend(full[r * size + l] for l in used_l)
if sys.byteorder == "big":
    conn.byteswap()

groups = {}
for cost, reading, surface, lid, rid in entries:
    s = "" if surface == reading else surface
    groups.setdefault(reading, []).append(f"{s},{map_l[lid]},{map_r[rid]},{cost}")
text = "\n".join(f"{r}\t{';'.join(v)}" for r, v in groups.items())


def pack(data):
    return base64.b64encode(gzip.compress(data, 9, mtime=0)).decode()


with open(out, "w", encoding="utf-8", newline="\n") as f:
    f.write("// 由 tools/build.py 生成。词库来自 Mozc (基于 IPAdic)，版权与免责声明见 licenses/mozc-dictionary-README.txt\n")
    f.write(f"globalThis.MOZC={{nl:{len(used_l)},nr:{len(used_r)},open:{open_r},\n")
    f.write(f'dict:"{pack(text.encode("utf-8"))}",\n')
    f.write(f'conn:"{pack(conn.tobytes())}"}};\n')

print(f"词条 {len(entries)}/{total}，读音 {len(groups)}，矩阵 {len(used_r)}x{len(used_l)}，输出 {out.stat().st_size / 1e6:.1f} MB")
