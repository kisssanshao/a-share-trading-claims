#!/usr/bin/env python3
"""把 data/claims.csv 和 data/queue.csv 转成网页用的 docs/data/claims.js，并生成 05-queue.md。

用法（在仓库根目录运行）：
    python3 scripts/build_site_data.py

改了任一 CSV 之后重新跑一次，把 docs/data/claims.js 和 05-queue.md 一起提交。
只用标准库，不依赖第三方包。
"""
import csv
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "data" / "claims.csv"
OUT = ROOT / "docs" / "data" / "claims.js"
QUEUE_SRC = ROOT / "data" / "queue.csv"
QUEUE_MD = ROOT / "05-queue.md"
QUEUE_COLUMNS = ["编号", "主题", "名称", "规则要点", "出处", "和已有条目的关系", "计划检验方式", "状态", "检验结果"]
QUEUE_FIELD = {"编号": "id", "主题": "topic", "名称": "name", "规则要点": "rule", "出处": "source",
               "和已有条目的关系": "relation", "计划检验方式": "plan", "状态": "status", "检验结果": "result"}
QUEUE_SOURCE_REPO = "https://github.com/zhouqinglong520/trading-mastery"
QUEUE_SOURCE_COMMIT = "4089154"

COLUMNS = ["编号", "类别", "名称", "规则要点", "检验方式", "检验方式大类", "结果", "结论", "结论类别"]
FIELD = {  # CSV 列名 -> 网页里用的短键
    "编号": "id", "类别": "cat", "名称": "name", "规则要点": "rule", "检验方式": "how",
    "检验方式大类": "how_class", "结果": "result", "结论": "verdict", "结论类别": "verdict_class",
}
HOW_ORDER = ["自己用数据检验", "和已测同类方法对照", "没有用数据检验"]
VERDICT_ORDER = [
    "成立", "不成立", "证据不足", "仍在观察", "定为交易规则", "对照基准",
    "采纳为研究规矩", "没单独验证", "不适用 A 股", "没测",
]
CN_NUM = ["一", "二", "三", "四", "五", "六", "七", "八", "九", "十",
          "十一", "十二", "十三", "十四", "十五", "十六", "十七", "十八", "十九", "二十"]
# 精选 7 项：编号 -> (序号, 01-selected-tests.md 里的标题锚点)
FEATURED = {
    "C001": (1, "1-尾盘隔夜-7-步扣费前就是亏的"),
    "C006": (2, "2-打板隔夜用了未来数据的假收益"),
    "C051": (3, "3-短期反转被交易成本吃光"),
    "C065": (4, "4-涨跌停家数择时回撤小了不等于会择时"),
    "C080": (5, "5-产业链传导相关不等于传导"),
    "C081": (6, "6-合同负债景气财报数据也要按公告日取"),
    "C187": (7, "7-每周低活跃-10-只收益为正但没过关"),
}


def github_anchor(heading: str) -> str:
    """GitHub 给 Markdown 标题生成锚点的规则：转小写，去掉标点，空格变连字符。"""
    s = heading.strip().lower()
    s = "".join(ch for ch in s if ch.isalnum() or ch in " -")
    return s.replace(" ", "-")


def main() -> int:
    with SRC.open(encoding="utf-8-sig", newline="") as f:
        reader = csv.DictReader(f)
        if reader.fieldnames != COLUMNS:
            print(f"列名和预期不一样：{reader.fieldnames}", file=sys.stderr)
            return 1
        raw = list(reader)

    rows = [{FIELD[k]: (v or "").strip() for k, v in r.items()} for r in raw]

    # 类别按在 CSV 里第一次出现的顺序排，和 04-full-catalog.md 的章节顺序一致
    cat_names = []
    for r in rows:
        if r["cat"] not in cat_names:
            cat_names.append(r["cat"])
    categories = []
    n_main = 0
    for name in cat_names:
        if name.startswith("附"):
            heading = name
        else:
            heading = f"{CN_NUM[n_main]}、{name}"
            n_main += 1
        categories.append({"name": name, "heading": heading, "anchor": github_anchor(heading)})

    verdict_order = list(VERDICT_ORDER)
    for r in rows:
        if r["verdict_class"] not in verdict_order:
            print(f"结论类别没见过，补到末尾：{r['verdict_class']}（{r['id']}）", file=sys.stderr)
            verdict_order.append(r["verdict_class"])
        if r["how_class"] not in HOW_ORDER:
            print(f"检验方式大类没见过：{r['how_class']}（{r['id']}）", file=sys.stderr)
            return 1

    featured = {k: {"n": v[0], "anchor": v[1]} for k, v in FEATURED.items()}
    ids = {r["id"] for r in rows}
    for k in featured:
        if k not in ids:
            print(f"精选项编号在 CSV 里找不到：{k}", file=sys.stderr)
            return 1

    with QUEUE_SRC.open(encoding="utf-8-sig", newline="") as f:
        qreader = csv.DictReader(f)
        if qreader.fieldnames != QUEUE_COLUMNS:
            print(f"queue.csv 列名和预期不一样：{qreader.fieldnames}", file=sys.stderr)
            return 1
        queue = [{QUEUE_FIELD[k]: (v or "").strip() for k, v in r.items()} for r in qreader]
    write_queue_md(queue)

    dump = lambda obj: json.dumps(obj, ensure_ascii=False)
    lines = [
        "// 由 scripts/build_site_data.py 从 data/claims.csv 生成，不要手改。",
        "window.CLAIMS_DATA = {",
        f'  "source": "data/claims.csv",',
        f'  "row_count": {len(rows)},',
        f'  "categories": {dump(categories)},',
        f'  "how_order": {dump(HOW_ORDER)},',
        f'  "verdict_order": {dump(verdict_order)},',
        f'  "featured": {dump(featured)},',
        f'  "queue_source": {dump({"repo": QUEUE_SOURCE_REPO, "commit": QUEUE_SOURCE_COMMIT})},',
        f'  "queue": {dump(queue)},',
        '  "rows": [',
    ]
    for i, r in enumerate(rows):
        lines.append("    " + dump(r) + ("," if i < len(rows) - 1 else ""))
    lines += ["  ]", "};", ""]

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text("\n".join(lines), encoding="utf-8")
    print(f"写入 {OUT.relative_to(ROOT)}：{len(rows)} 行，{len(categories)} 个类别，{len(featured)} 项精选，{len(queue)} 项待检验")
    return 0


def write_queue_md(queue):
    def cell(t):
        return (t or "—").replace("|", "／").replace("\n", " ")
    lines = [
        "# 待检验队列",
        "",
        f"这里放准备检验的说法，共 {len(queue)} 项，其中 {sum(q['status'] != '待检验' for q in queue)} 项已测。队列**不计入**完整清单的 205 项。",
        "",
        f"这一批来自公开仓库 [trading-mastery]({QUEUE_SOURCE_REPO})（提交 `{QUEUE_SOURCE_COMMIT}`，2026-12-12 读取）。"
        "那个仓库把 20 多位游资的资料整理成学习笔记、研读报告和交易体系汇总稿，这些笔记多数是二次整理。"
        "这里只摘其中带明确数字的规则，用自己的话重写；「出处」写的是规则出现在哪份笔记里，不代表游资本人原话。"
        "原始资料和笔记全文没有转载。",
        "",
        "「和已有条目的关系」里的编号对应[完整清单](04-full-catalog.md)。已经测过同类说法的，会先拿已有结果对照，再决定要不要单独测。"
        "测完的条目按[检验方法](03-methodology.md)事先定好过关标准再跑，结果和结论写在「检验结果」一栏，先留在队列里，攒够一批再并入完整清单。表格版见 [data/queue.csv](data/queue.csv)。",
        "",
        "| 编号 | 主题 | 名称 | 规则要点 | 出处 | 和已有条目的关系 | 计划检验方式 | 状态 | 检验结果 |",
        "|---|---|---|---|---|---|---|---|---|",
    ]
    for q in queue:
        lines.append("| " + " | ".join(cell(q[k]) for k in ["id", "topic", "name", "rule", "source", "relation", "plan", "status", "result"]) + " |")
    lines.append("")
    QUEUE_MD.write_text("\n".join(lines), encoding="utf-8")


if __name__ == "__main__":
    sys.exit(main())
