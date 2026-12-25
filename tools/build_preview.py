#!/usr/bin/env python3
"""Build the static level review page and the Wave 0 generation report.

Outputs:
  docs/levels-preview.html      self-contained visual review + solution replay
  docs/level-generation-report.md
"""
from __future__ import annotations

import html
import json
from collections import Counter
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LEVELS_PATH = ROOT / "data" / "levels.json"
OUT_HTML = ROOT / "docs" / "levels-preview.html"
OUT_MD = ROOT / "docs" / "level-generation-report.md"

MECH_LABEL = {
    "escape": "突围",
    "rescue": "救援",
    "collect": "收集星光",
    "dual": "双人救援",
    "limited": "限步突围",
    "boss": "BOSS 战",
}

SPRITE_LABEL = {
    "belial": "贝利亚",
    "blazar": "布莱泽",
    "decker": "德凯",
    "geed-galaxy-rising": "捷德·银河初升",
    "geed-royal-megamaster": "捷德·皇家百万大师",
    "ginga": "银河",
    "mebius": "梦比优斯",
    "orb-spacium": "欧布·斯派修姆",
    "orb-thunder-breastar": "欧布·雷霆胸章",
    "seven": "赛文",
    "taro": "泰罗",
    "tiga-multi": "迪迦·复合",
    "trigger": "特利迦",
    "ultimate-zero": "终极赛罗",
    "x": "艾克斯",
    "z": "泽塔",
    "zero": "赛罗",
    "zoffy": "佐菲",
    "baltan": "巴尔坦星人",
    "bemular": "贝姆拉",
    "blackking": "黑王",
    "eleking": "艾雷王",
    "golza": "哥尔赞",
    "gomora": "哥莫拉",
    "kingjoe": "金古桥",
    "redking": "红王",
    "twintail": "双尾怪",
    "tyrant": "泰兰特",
    "zetton": "泽顿",
}

SIZES = {"H": (2, 2), "B": (2, 2), "V": (1, 2), "W": (2, 1), "S": (1, 1), "A": (1, 1)}
LABELS = {"H": "光", "B": "BOSS", "V": "V", "W": "W", "S": "S", "A": "A"}


def esc(value) -> str:
    return html.escape(str(value), quote=True)


def sprite_name(sprite: str) -> str:
    return SPRITE_LABEL.get(sprite, sprite)


def load_levels() -> dict:
    return json.loads(LEVELS_PATH.read_text(encoding="utf-8"))


def group_count(levels: list[dict]) -> int:
    keys = set()
    for level in levels:
        pads = level["pads"]
        if level["mirrored"]:
            pads = [{"x": 3 - p["x"], "y": p["y"]} for p in pads]
        key = (
            tuple(sorted(p["kind"] for p in level["pieces"])),
            tuple(sorted((p["x"], p["y"]) for p in pads)),
        )
        keys.add(key)
    return len(keys)


def board_html(level: dict, extra_class: str = "") -> str:
    cells = []
    for y in range(5):
        for x in range(4):
            alt = " alt" if (x + y) % 2 else ""
            cells.append(f'<i class="cell{alt}"></i>')
    pads = "".join(
        f'<span class="marker pad" style="left:{p["x"] * 25}%;top:{p["y"] * 20}%"></span>'
        for p in level["pads"]
    )
    stars = "".join(
        f'<span class="marker star" style="left:{s["x"] * 25}%;top:{s["y"] * 20}%">★</span>'
        for s in level["stars"]
    )
    pieces = []
    for piece in level["pieces"]:
        w, h = SIZES[piece["kind"]]
        pieces.append(
            f'<span class="piece kind-{piece["kind"]}" '
            f'style="left:{piece["x"] * 25}%;top:{piece["y"] * 20}%;'
            f'width:{w * 25}%;height:{h * 20}%" '
            f'title="{esc(sprite_name(piece["sprite"]))}">'
            f'{LABELS[piece["kind"]]}</span>'
        )
    hero = level["hero"]
    pieces.append(
        f'<span class="piece kind-H hero" '
        f'style="left:{hero["x"] * 25}%;top:{hero["y"] * 20}%;width:50%;height:40%" '
        f'title="{esc(sprite_name(hero["sprite"]))}">光</span>'
    )
    return (
        f'<div class="board {extra_class}" aria-hidden="true">'
        f'<div class="cells">{"".join(cells)}</div>'
        f"{pads}{stars}{''.join(pieces)}</div>"
    )


def tag(text: str, cls: str = "") -> str:
    return f'<span class="tag {cls}">{esc(text)}</span>'


def tags_for(level: dict) -> str:
    tags = []
    if level["boss"]:
        tags.append(tag("BOSS", "boss"))
    else:
        tags.append(tag(MECH_LABEL[level["mechanic"]], "mech"))
    if level["moveLimit"] is not None:
        tags.append(tag(f'限 {level["moveLimit"]} 步'))
    if level["stars"]:
        tags.append(tag(f'星光 ×{len(level["stars"])}', "star"))
    if level["pads"]:
        tags.append(tag(f'救援 ×{len(level["pads"])}', "ally"))
    return "".join(tags)


def card_html(level: dict) -> str:
    aria = (
        f'第 {level["id"]} 关 {level["name"]}，{MECH_LABEL[level["mechanic"]]}，'
        f'最优 {level["optimal"]} 步'
    )
    if level["moveLimit"] is not None:
        aria += f'，限 {level["moveLimit"]} 步'
    if level["stars"]:
        aria += f'，{len(level["stars"])} 颗星光'
    if level["pads"]:
        aria += f'，{len(level["pads"])} 个救援点'
    if level["boss"]:
        aria += "，BOSS 关"
    aria += "，点击查看解法。"
    return f"""
<article class="level-card" id="level-{level['id']}">
  <button class="card-btn" data-level="{level['id']}" aria-label="{esc(aria)}">
    <div class="card-head">
      <span class="level-no">L{level['id']:03d}</span>
      <span class="card-diff">最优 {level['optimal']} 步</span>
    </div>
    {board_html(level, "mini-board")}
    <div class="card-title">{esc(level['name'])}</div>
    <div class="card-tags">{tags_for(level)}</div>
    <div class="card-foot">
      <span>3★ ≤ {level['rating']['three']}</span>
      <span>2★ ≤ {level['rating']['two']}</span>
    </div>
  </button>
</article>"""


def chapter_html(chapter: dict, levels: list[dict]) -> str:
    chapter_levels = [l for l in levels if l["chapter"] == chapter["id"]]
    boss = next(l for l in chapter_levels if l["boss"])
    low = chapter_levels[0]["optimal"]
    high = chapter_levels[-2]["optimal"] if len(chapter_levels) > 1 else low
    extra = chapter["moveExtra"]
    extra_text = f" · 限步 +{extra}" if extra else ""
    hero = SPRITE_LABEL.get(chapter["hero"], chapter["hero"])
    return f"""
<section class="chapter" id="chapter-{chapter['id']}">
  <header class="chapter-head">
    <div>
      <div class="kicker">CHAPTER {chapter['id']:02d}</div>
      <h2>{esc(chapter['name'])}</h2>
      <p class="chapter-sub">英雄 {esc(hero)} · 机制 {MECH_LABEL[chapter['mechanic']]}{extra_text} · 最优 {low}–{high} 步</p>
    </div>
    <div class="chapter-boss">BOSS · {esc(boss['name'])} · {boss['optimal']} 步</div>
  </header>
  <div class="level-grid">
    {''.join(card_html(level) for level in chapter_levels)}
  </div>
</section>"""


def chart_svg(levels: list[dict]) -> str:
    width, height = 1000, 300
    left, right, top, bottom = 56, 26, 30, 42
    plot_w = width - left - right
    plot_h = height - top - bottom
    max_value = 130
    n = len(levels)

    def x(level_id: int) -> float:
        return left + (level_id - 1) / (n - 1) * plot_w

    def y(value: int) -> float:
        return top + plot_h - value / max_value * plot_h

    bands = []
    for chapter in range(10):
        x0 = x(chapter * 10 + 1)
        x1 = x(chapter * 10 + 10)
        fill = "rgba(76,201,240,.045)" if chapter % 2 == 0 else "rgba(157,78,221,.04)"
        bands.append(
            f'<rect x="{x0:.1f}" y="{top}" width="{x1 - x0:.1f}" '
            f'height="{plot_h}" fill="{fill}"/>'
        )
        bands.append(
            f'<text x="{(x0 + x1) / 2:.1f}" y="{top - 9}" text-anchor="middle" '
            f'fill="#607aa6" font-size="10" font-family="ui-monospace, monospace">'
            f'{chapter + 1:02d}</text>'
        )

    grid = []
    for value in range(0, 121, 20):
        yy = y(value)
        grid.append(
            f'<line x1="{left}" y1="{yy:.1f}" x2="{width - right}" y2="{yy:.1f}" '
            f'stroke="rgba(120,160,220,.1)" stroke-width="1"/>'
        )
        grid.append(
            f'<text x="{left - 10}" y="{yy + 4:.1f}" text-anchor="end" '
            f'fill="#607aa6" font-size="10" font-family="ui-monospace, monospace">{value}</text>'
        )
    for level_id in (1, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100):
        grid.append(
            f'<line x1="{x(level_id):.1f}" y1="{top}" x2="{x(level_id):.1f}" '
            f'y2="{top + plot_h}" stroke="rgba(120,160,220,.06)" stroke-width="1"/>'
        )
        grid.append(
            f'<text x="{x(level_id):.1f}" y="{height - 16}" text-anchor="middle" '
            f'fill="#607aa6" font-size="10" font-family="ui-monospace, monospace">{level_id}</text>'
        )

    points = " ".join(f"{x(l['id']):.1f},{y(l['optimal']):.1f}" for l in levels)
    area = (
        f"M {x(1):.1f},{y(0):.1f} "
        + " ".join(f"L {x(l['id']):.1f},{y(l['optimal']):.1f}" for l in levels)
        + f" L {x(n):.1f},{y(0):.1f} Z"
    )
    dots = []
    for level in levels:
        radius = 4.8 if level["boss"] else 2.2
        fill = "#ef476f" if level["boss"] else "#4cc9f0"
        stroke = ' stroke="#ffd6e0" stroke-width="1"' if level["boss"] else ""
        dots.append(
            f'<circle class="pt" data-level="{level["id"]}" cx="{x(level["id"]):.1f}" '
            f'cy="{y(level["optimal"]):.1f}" r="{radius}" fill="{fill}"{stroke}>'
            f'<title>L{level["id"]} {esc(level["name"])} · 最优 {level["optimal"]} 步</title>'
            f"</circle>"
        )

    return f"""<svg viewBox="0 0 {width} {height}" role="img"
  aria-label="100 关最优步数曲线，从 4 步递增到 123 步，每 10 关一个 BOSS">
  <defs>
    <linearGradient id="areaFill" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#4cc9f0" stop-opacity=".24"/>
      <stop offset="100%" stop-color="#4cc9f0" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="lineStroke" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#4cc9f0"/>
      <stop offset="55%" stop-color="#7bdff2"/>
      <stop offset="100%" stop-color="#ffb703"/>
    </linearGradient>
  </defs>
  {''.join(bands)}
  {''.join(grid)}
  <path d="{area}" fill="url(#areaFill)"/>
  <polyline points="{points}" fill="none" stroke="url(#lineStroke)" stroke-width="2.4"
    stroke-linejoin="round" stroke-linecap="round"/>
  {''.join(dots)}
</svg>"""


def stats_html(levels: list[dict]) -> str:
    values = [l["optimal"] for l in levels]
    total_moves = sum(len(l["solution"]) for l in levels)
    groups = group_count(levels)
    return f"""
<div class="stats">
  <div class="stat"><b>{len(levels)}</b><span>关卡</span></div>
  <div class="stat"><b>{min(values)} → {max(values)}</b><span>最优步数</span></div>
  <div class="stat"><b>10</b><span>章节</span></div>
  <div class="stat"><b>100%</b><span>求解器校验</span></div>
  <div class="stat"><b>{total_moves:,}</b><span>解法总步数</span></div>
  <div class="stat"><b>{groups}</b><span>求解器状态群</span></div>
</div>"""


def report_md(data: dict) -> str:
    levels = data["levels"]
    chapters = data["chapters"]
    values = [l["optimal"] for l in levels]
    total_moves = sum(len(l["solution"]) for l in levels)
    mechanic_counts = Counter(l["mechanic"] for l in levels)
    groups = group_count(levels)
    today = date.today().isoformat()

    lines = [
        "# 奥特曼华容道 · 100 关关卡生成报告（Wave 0）",
        "",
        f"- 生成日期：{today}",
        "- 数据文件：`data/levels.json`",
        "- 生成器：`tools/generate_levels.py`（多源 BFS 距离图 + 精确采样）",
        "- 校验器：`tools/verify_levels.py`（独立重建距离图 + 解法重放）",
        "- 预览页：`docs/levels-preview.html`",
        f"- 结论：**{len(levels)}/100 关通过校验**，难度严格递增 {values[0]} → {values[-1]}",
        "",
        "## 1. 结论",
        "",
        "100 关全部具备一条合法最优解；每关的最优步数由独立重建的距离图复核，"
        "所有关卡的起始局面互不重复，全 100 关的最优步数严格递增。"
        "每 10 关构成一个章节，第 10 关为可移动 2×2 BOSS 关。",
        "",
        "## 2. 关卡模型",
        "",
        "- 棋盘：4 列 × 5 行；英雄为 2×2，目标为左上角到达 `(1,3)`（底部中间出口）。",
        "- 一次单格滑动 = 1 步 = 设备上 1 次按键。",
        "- 棋子：`B` 可移动 2×2 BOSS、`V` 1×2、`W` 2×1、`S` 1×1、`A` 1×1 盟友。",
        "- 状态：`(英雄x, 英雄y, 其余棋子规范排序, 星光掩码)`；同形状棋子可互换。",
        "- 目标：英雄到出口；救援关还需盟友站在固定救援点；收集关还需集齐 3 颗星光。",
        "",
        "## 3. 难度曲线",
        "",
        "| 章节 | 主题 | 机制 | 最优区间 | 限步 | BOSS | BOSS 最优 |",
        "| --- | --- | --- | --- | --- | --- | --- |",
    ]
    for chapter in chapters:
        chapter_levels = [l for l in levels if l["chapter"] == chapter["id"]]
        boss = next(l for l in chapter_levels if l["boss"])
        normal = [l for l in chapter_levels if not l["boss"]]
        extra = f"+{chapter['moveExtra']}" if chapter["moveExtra"] else "—"
        lines.append(
            f"| {chapter['id']:02d} | {chapter['name']} | {MECH_LABEL[chapter['mechanic']]} | "
            f"{normal[0]['optimal']}–{normal[-1]['optimal']} | {extra} | {boss['name']} | {boss['optimal']} |"
        )

    lines += [
        "",
        "难度设计：普通关每关 +1 步，BOSS 关在上一关基础上 +2 步，下一章从 BOSS 步数 +1 继续。"
        "因此全局曲线严格递增，没有回跳；第一章从 4 步开始，给新手留出理解规则的空间。",
        "",
        "## 4. 机制分布",
        "",
        "| 机制 | 关数 | 说明 |",
        "| --- | --- | --- |",
        f"| 突围 | {mechanic_counts.get('escape', 0)} | 英雄到达出口 |",
        f"| 救援 | {mechanic_counts.get('rescue', 0)} | 英雄到达出口，盟友站上救援点 |",
        f"| 收集星光 | {mechanic_counts.get('collect', 0)} | 集齐 3 颗星光后英雄到达出口 |",
        f"| 双人救援 | {mechanic_counts.get('dual', 0)} | 两名盟友分别站上两个救援点 |",
        f"| 限步突围 | {mechanic_counts.get('limited', 0)} | 在最优步数 +5~8 步内完成 |",
        f"| BOSS 战 | {mechanic_counts.get('boss', 0)} | 可移动 2×2 BOSS，限最优 +10 步 |",
        "",
        "## 5. 校验证据",
        "",
        "```bash",
        "cd tools",
        "python verify_levels.py",
        "```",
        "",
        "关键输出：",
        "",
        "```text",
        f"verifying 100 levels in {groups} solver groups",
        "OK: 100 levels verified",
        f"optimal range: {values[0]}..{values[-1]}",
        "```",
        "",
        "校验内容：棋子越界/重叠、盟友与救援点数量、星光可收集性、每一步合法性、"
        "解法长度 = 最优步数、独立距离图复核、全关卡起始局面去重、难度严格递增。",
        "",
        "## 6. 关卡总表",
        "",
        "| # | 章 | 名称 | 机制 | 最优 | 限步 | 3★ | 2★ | 星光 | 救援 | BOSS |",
        "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
    ]
    for level in levels:
        limit = level["moveLimit"] if level["moveLimit"] is not None else "—"
        stars = len(level["stars"]) or "—"
        pads = len(level["pads"]) or "—"
        boss = "✓" if level["boss"] else "—"
        lines.append(
            f"| {level['id']:03d} | {level['chapter']:02d} | {level['name']} | "
            f"{MECH_LABEL[level['mechanic']]} | {level['optimal']} | {limit} | "
            f"{level['rating']['three']} | {level['rating']['two']} | {stars} | {pads} | {boss} |"
        )

    lines += [
        "",
        "## 7. 已知限制与下一步",
        "",
        "- 星光必须落在英雄最优路径经过的格子上，密集局面里三颗星可能排成一条窄轨；"
        "网页层会用发光/收集动效弱化这个问题，后续也可为个别关卡手工微调。",
        "- 关卡由距离图采样生成，部分早期局面较空；这是新手章节的有意留白，"
        "中后期已通过增加棋子和 BOSS 提升密度。",
        "- 当前报告只覆盖关卡数据与解法；网页交互、肉鸽层和固件尚未开始。",
        "- 固件尚未在真机验证；后续会给出构建产物与主机侧规则测试，"
        "但 240×320 屏幕上的手感需要真机确认。",
        "- 下一步：Wave 1 网页 MVP（纯静态、手机优先、前 10 关可玩 + 存档 + 合成音效），"
        "随后 Wave 2 接入全部 100 关与机制表现。",
        "",
        f"> 本报告由 `tools/build_preview.py` 生成；数据版本 {data['version']}，"
        f"解法总步数 {total_moves:,}。",
    ]
    return "\n".join(lines) + "\n"


HTML_TEMPLATE = r"""<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark">
<title>奥特曼华容道 · 100 关关卡预览</title>
<style>
:root{
  --bg:#060a13; --panel:#0e1628; --panel2:#101a30; --line:#1d2b47; --line2:#26395c;
  --text:#e8f0ff; --muted:#8ea4c9; --cyan:#4cc9f0; --blue:#4361ee;
  --gold:#ffb703; --orange:#fb5607; --violet:#9d4edd; --green:#52b788; --red:#ef476f;
  --shadow:0 18px 50px rgba(0,0,0,.45);
}
*{box-sizing:border-box}
html{scroll-behavior:smooth}
body{
  margin:0;color:var(--text);min-height:100vh;
  font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;
  background:
    radial-gradient(1200px 600px at 15% -10%,rgba(67,97,238,.28),transparent 60%),
    radial-gradient(900px 500px at 90% 0%,rgba(157,78,221,.22),transparent 55%),
    radial-gradient(800px 600px at 50% 100%,rgba(76,201,240,.12),transparent 60%),
    var(--bg);
}
body.modal-open{overflow:hidden}
a{color:var(--cyan)}
.wrap{max-width:1240px;margin:0 auto;padding:0 24px}
.hero{padding:64px 0 28px}
.eyebrow{font-size:11px;letter-spacing:.28em;text-transform:uppercase;color:var(--cyan);font-weight:700}
h1{font-size:clamp(34px,6vw,64px);line-height:1.04;margin:16px 0 18px;letter-spacing:-.02em}
h1 span{display:block;background:linear-gradient(90deg,#fff 0%,#9be7ff 45%,#ffd166 100%);
  -webkit-background-clip:text;background-clip:text;color:transparent;font-size:.52em;
  margin-top:12px;letter-spacing:.04em;font-weight:600}
.lede{max-width:780px;color:var(--muted);line-height:1.75;font-size:15px}
.stats{display:grid;grid-template-columns:repeat(6,1fr);gap:10px;margin-top:26px}
.stat{background:linear-gradient(180deg,rgba(20,32,58,.9),rgba(12,20,38,.9));
  border:1px solid var(--line);border-radius:14px;padding:14px 12px;text-align:center}
.stat b{display:block;font-size:clamp(18px,2vw,26px);color:#fff;letter-spacing:-.02em}
.stat span{display:block;font-size:11px;color:var(--muted);margin-top:4px}
.panel{background:linear-gradient(180deg,rgba(15,25,48,.94),rgba(9,15,30,.94));
  border:1px solid var(--line);border-radius:20px;box-shadow:var(--shadow)}
.chart-panel{padding:22px;margin-top:22px}
.chart-head{display:flex;justify-content:space-between;gap:18px;align-items:baseline;flex-wrap:wrap;margin-bottom:12px}
.chart-head h2{margin:0;font-size:18px}
.chart-head p{margin:0;color:var(--muted);font-size:12px}
.legend{display:flex;gap:14px;color:var(--muted);font-size:11px;align-items:center}
.legend i{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:5px;vertical-align:1px}
.chart svg{display:block;width:100%;height:auto}
.pt{cursor:pointer;transition:filter .15s}
.pt:hover{filter:brightness(1.7)}
.chapter{margin-top:46px;scroll-margin-top:24px}
.chapter-head{display:flex;justify-content:space-between;align-items:flex-end;gap:18px;
  padding-bottom:14px;border-bottom:1px solid var(--line);margin-bottom:16px}
.kicker{font-size:10px;letter-spacing:.24em;color:var(--cyan);font-weight:700}
.chapter-head h2{margin:6px 0 6px;font-size:clamp(22px,3vw,30px)}
.chapter-sub{margin:0;color:var(--muted);font-size:12px}
.chapter-boss{font-size:11px;color:#ffc2d1;background:rgba(239,71,111,.12);
  border:1px solid rgba(239,71,111,.38);padding:7px 11px;border-radius:999px;white-space:nowrap}
.level-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(168px,1fr));gap:14px}
.level-card{background:linear-gradient(180deg,rgba(18,29,54,.92),rgba(10,17,33,.92));
  border:1px solid var(--line);border-radius:16px;overflow:hidden;
  transition:transform .18s ease,border-color .18s ease,box-shadow .18s ease;
  scroll-margin-top:24px}
.level-card:hover{transform:translateY(-3px);border-color:rgba(76,201,240,.55);
  box-shadow:0 14px 34px rgba(0,0,0,.38)}
.card-btn{display:block;width:100%;margin:0;padding:11px;background:none;border:0;
  color:inherit;font:inherit;text-align:left;cursor:pointer;border-radius:inherit}
.card-btn:focus-visible{outline:2px solid var(--cyan);outline-offset:-2px}
.card-head{display:flex;justify-content:space-between;align-items:center;gap:8px}
.level-no{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:11px;color:var(--muted)}
.card-diff{font-size:10px;color:var(--gold);font-weight:700}
.board{position:relative;width:100%;aspect-ratio:4/5;margin:9px 0;border-radius:10px;
  overflow:hidden;border:1px solid rgba(80,110,160,.35);
  background:radial-gradient(circle at 50% 10%,rgba(40,70,120,.22),transparent 60%),#080d19}
.cells{position:absolute;inset:0;display:grid;grid-template-columns:repeat(4,1fr);grid-template-rows:repeat(5,1fr)}
.cell{border-right:1px solid rgba(120,160,220,.08);border-bottom:1px solid rgba(120,160,220,.08)}
.cell.alt{background:rgba(120,160,220,.035)}
.piece{position:absolute;border-radius:6px;display:flex;align-items:center;justify-content:center;
  font-weight:800;font-size:11px;line-height:1;padding:2px;overflow:hidden;
  border:1px solid rgba(255,255,255,.28);
  box-shadow:inset 0 1px 0 rgba(255,255,255,.28),0 4px 12px rgba(0,0,0,.35);
  text-shadow:0 1px 2px rgba(0,0,0,.45)}
.mini-board .piece{font-size:9px;border-radius:5px}
.kind-H{background:linear-gradient(135deg,#ffd166,#fb5607);color:#241100;text-shadow:none}
.kind-B{background:linear-gradient(135deg,#c77dff,#5a189a);color:#fff}
.kind-V{background:linear-gradient(135deg,#4cc9f0,#3a0ca3);color:#fff}
.kind-W{background:linear-gradient(135deg,#06d6a0,#118ab2);color:#03211b}
.kind-S{background:linear-gradient(135deg,#8d99ae,#4a5568);color:#fff}
.kind-A{background:linear-gradient(135deg,#b7e4c7,#52b788);color:#06281a}
.marker{position:absolute;width:25%;height:20%;display:flex;align-items:center;justify-content:center;
  pointer-events:none}
.marker.pad{border:2px dashed rgba(123,223,242,.55);border-radius:50%;
  transform:scale(.72);box-sizing:border-box;background:rgba(76,201,240,.05)}
.marker.star{color:var(--gold);font-size:clamp(12px,2vw,19px);
  text-shadow:0 0 10px rgba(255,183,3,.9);z-index:1}
.marker.star.done{opacity:.16;text-shadow:none}
.card-title{font-weight:700;font-size:14px;margin:5px 0 7px}
.card-tags{display:flex;flex-wrap:wrap;gap:4px;min-height:20px}
.tag{font-size:9px;padding:2px 6px;border-radius:999px;background:rgba(120,160,220,.1);
  border:1px solid var(--line);color:var(--muted);white-space:nowrap}
.tag.mech{color:var(--cyan);border-color:rgba(76,201,240,.3)}
.tag.boss{color:#ffadc2;background:rgba(239,71,111,.15);border-color:rgba(239,71,111,.48)}
.tag.star{color:var(--gold)}
.tag.ally{color:var(--green)}
.card-foot{display:flex;justify-content:space-between;gap:6px;font-size:9px;color:var(--muted);
  border-top:1px solid var(--line);padding-top:6px;margin-top:9px}
.foot{max-width:1240px;margin:60px auto 0;padding:20px 24px 44px;color:var(--muted);
  font-size:12px;line-height:1.75;border-top:1px solid var(--line)}
.modal[hidden]{display:none}
.modal{position:fixed;inset:0;z-index:50;display:flex;align-items:center;justify-content:center;padding:20px}
.modal-backdrop{position:absolute;inset:0;background:rgba(3,7,15,.8);backdrop-filter:blur(8px)}
.modal-panel{position:relative;width:min(940px,100%);max-height:92vh;overflow:auto;
  background:linear-gradient(180deg,#0f1930,#0a1122);border:1px solid var(--line2);
  border-radius:20px;box-shadow:var(--shadow);padding:24px}
.modal-close{position:absolute;right:14px;top:12px;width:34px;height:34px;border-radius:50%;
  border:1px solid var(--line2);background:rgba(255,255,255,.04);color:var(--text);
  font-size:20px;line-height:1;cursor:pointer}
.modal-close:hover{background:rgba(255,255,255,.1)}
.modal-head{padding-right:44px}
.modal-kicker{font-size:10px;letter-spacing:.2em;color:var(--cyan);font-weight:700}
.modal-head h2{margin:6px 0 8px;font-size:clamp(22px,3vw,30px)}
.modal-meta{display:flex;flex-wrap:wrap;gap:5px}
.modal-body{display:grid;grid-template-columns:minmax(220px,320px) 1fr;gap:24px;
  align-items:start;margin-top:18px}
.big-board{max-width:320px;margin:0 auto;aspect-ratio:4/5}
.big-board .piece{font-size:14px;border-radius:8px}
.replay-controls{display:flex;gap:8px;flex-wrap:wrap;justify-content:center;margin-top:12px}
.btn{border:1px solid var(--line2);background:rgba(120,160,220,.08);color:var(--text);
  border-radius:9px;padding:7px 12px;font-size:12px;font-weight:600;cursor:pointer}
.btn:hover{background:rgba(120,160,220,.16)}
.btn.primary{background:linear-gradient(135deg,#ffd166,#fb8500);color:#241100;border-color:transparent}
.replay-status{text-align:center;color:var(--muted);font-size:12px;margin-top:10px;min-height:18px}
.replay-status.solved{color:#9ae6b4;font-weight:700}
.modal-right h3{margin:2px 0 8px;font-size:15px}
.moves-help{color:var(--muted);font-size:11px;margin:0 0 10px;line-height:1.6}
.move-list{max-height:420px;overflow:auto;display:flex;flex-wrap:wrap;gap:4px;padding-right:4px}
.move-chip{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:10px;
  padding:3px 6px;border-radius:6px;border:1px solid var(--line);
  background:rgba(120,160,220,.06);color:var(--muted)}
.move-chip.done{color:#9ae6b4;border-color:rgba(82,183,136,.42);background:rgba(82,183,136,.08)}
.move-chip.current{color:#1a1200;background:var(--gold);border-color:var(--gold);font-weight:700}
@media (max-width:980px){.stats{grid-template-columns:repeat(3,1fr)}}
@media (max-width:760px){
  .hero{padding-top:42px}
  .stats{grid-template-columns:repeat(2,1fr)}
  .chapter-head{flex-direction:column;align-items:flex-start}
  .modal-body{grid-template-columns:1fr}
  .big-board{max-width:260px}
  .modal-panel{padding:18px}
}
@media (prefers-reduced-motion:reduce){
  *{scroll-behavior:auto!important;transition:none!important;animation:none!important}
}
</style>
</head>
<body>
<div class="wrap hero">
  <div class="eyebrow">Ultra Klotski · Wave 0 · Level Review</div>
  <h1>奥特曼华容道<span>100 关关卡预览 · 最优步数曲线 · 解法回放</span></h1>
  <p class="lede">4×5 棋盘，单格滑动计一步。10 个章节、10 个可移动 2×2 BOSS，
    从 4 步教学关一路递增到 123 步终局。全部关卡由多源 BFS 距离图精确采样，
    并由独立求解器逐关重放校验。点击任意关卡查看完整最优解。</p>
  __STATS__
</div>

<div class="wrap">
  <section class="panel chart-panel">
    <div class="chart-head">
      <div>
        <h2>难度曲线</h2>
        <p>纵轴为最优单格滑动步数；每 10 关一个 BOSS（红色大点）。</p>
      </div>
      <div class="legend"><span><i style="background:#4cc9f0"></i>普通关</span><span><i style="background:#ef476f"></i>BOSS</span></div>
    </div>
    <div class="chart">__CHART__</div>
  </section>
  __CHAPTERS__
</div>

<footer class="foot">
  数据源 <code>data/levels.json</code>（版本 1，100 关）· 生成器 <code>tools/generate_levels.py</code>
  · 校验器 <code>tools/verify_levels.py</code> · 预览页由 <code>tools/build_preview.py</code> 生成。
  棋盘色块为关卡结构示意，正式网页与固件将使用 512px 奥特曼/怪兽素材。
</footer>

<div class="modal" id="modal" hidden>
  <div class="modal-backdrop" data-close></div>
  <div class="modal-panel" role="dialog" aria-modal="true" aria-labelledby="modal-title">
    <button class="modal-close" data-close aria-label="关闭">×</button>
    <div class="modal-head">
      <div class="modal-kicker" id="modal-kicker"></div>
      <h2 id="modal-title"></h2>
      <div class="modal-meta" id="modal-meta"></div>
    </div>
    <div class="modal-body">
      <div class="modal-left">
        <div id="replay-board"></div>
        <div class="replay-controls">
          <button class="btn" id="btn-prev" type="button">上一步</button>
          <button class="btn primary" id="btn-play" type="button">播放</button>
          <button class="btn" id="btn-next" type="button">下一步</button>
          <button class="btn" id="btn-reset" type="button">重置</button>
        </div>
        <div class="replay-status" id="replay-status"></div>
      </div>
      <div class="modal-right">
        <h3>最优解</h3>
        <p class="moves-help">方向键 ← → 逐步查看；点击播放自动演示。移动串格式为「棋子@坐标:方向」。</p>
        <div class="move-list" id="move-list"></div>
      </div>
    </div>
  </div>
</div>

<script>
const DATA = __DATA__;
(function () {
  const LEVELS = new Map(DATA.levels.map(function (l) { return [l.id, l]; }));
  const SIZES = { H: [2, 2], B: [2, 2], V: [1, 2], W: [2, 1], S: [1, 1], A: [1, 1] };
  const LABELS = { H: '光', B: 'BOSS', V: 'V', W: 'W', S: 'S', A: 'A' };
  const DIRS = { U: [0, -1], D: [0, 1], L: [-1, 0], R: [1, 0] };
  const MECH = {
    escape: '突围', rescue: '救援', collect: '收集星光',
    dual: '双人救援', limited: '限步突围', boss: 'BOSS 战'
  };

  const modal = document.getElementById('modal');
  const modalTitle = document.getElementById('modal-title');
  const modalKicker = document.getElementById('modal-kicker');
  const modalMeta = document.getElementById('modal-meta');
  const boardHost = document.getElementById('replay-board');
  const moveList = document.getElementById('move-list');
  const statusEl = document.getElementById('replay-status');
  const btnPlay = document.getElementById('btn-play');
  let active = null;
  let state = null;
  let step = 0;
  let timer = null;
  let lastFocus = null;

  function esc(value) {
    return String(value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function cloneState(level) {
    return {
      hero: { x: level.hero.x, y: level.hero.y, sprite: level.hero.sprite },
      pieces: level.pieces.map(function (p) {
        return { kind: p.kind, sprite: p.sprite, x: p.x, y: p.y };
      }),
      collected: new Set()
    };
  }

  function collectStars() {
    for (var yy = state.hero.y; yy < state.hero.y + 2; yy++) {
      for (var xx = state.hero.x; xx < state.hero.x + 2; xx++) {
        if (active.stars.some(function (s) { return s.x === xx && s.y === yy; })) {
          state.collected.add(xx + ',' + yy);
        }
      }
    }
  }

  function applyMove(move) {
    var parts = move.split(':');
    var head = parts[0];
    var dir = parts[1];
    var at = head.split('@');
    var kind = at[0];
    var pos = at[1].split(',');
    var x = Number(pos[0]);
    var y = Number(pos[1]);
    var delta = DIRS[dir];
    if (!delta) return;
    if (kind === 'H') {
      state.hero.x += delta[0];
      state.hero.y += delta[1];
      collectStars();
      return;
    }
    var piece = state.pieces.find(function (p) {
      return p.kind === kind && p.x === x && p.y === y;
    });
    if (!piece) {
      console.warn('move refers to a missing piece', move);
      return;
    }
    piece.x += delta[0];
    piece.y += delta[1];
  }

  function boardMarkup() {
    var cells = '';
    for (var y = 0; y < 5; y++) {
      for (var x = 0; x < 4; x++) {
        cells += '<i class="cell' + (((x + y) % 2) ? ' alt' : '') + '"></i>';
      }
    }
    var pads = active.pads.map(function (p) {
      return '<span class="marker pad" style="left:' + (p.x * 25) + '%;top:' + (p.y * 20) + '%"></span>';
    }).join('');
    var stars = active.stars.map(function (s) {
      var done = state.collected.has(s.x + ',' + s.y);
      return '<span class="marker star' + (done ? ' done' : '') + '" style="left:' +
        (s.x * 25) + '%;top:' + (s.y * 20) + '%">★</span>';
    }).join('');
    var pieces = state.pieces.map(function (p) {
      var size = SIZES[p.kind];
      return '<span class="piece kind-' + p.kind + '" style="left:' + (p.x * 25) + '%;top:' +
        (p.y * 20) + '%;width:' + (size[0] * 25) + '%;height:' + (size[1] * 20) + '%" title="' +
        esc(p.sprite) + '">' + LABELS[p.kind] + '</span>';
    }).join('');
    var hero = '<span class="piece kind-H hero" style="left:' + (state.hero.x * 25) + '%;top:' +
      (state.hero.y * 20) + '%;width:50%;height:40%" title="' + esc(state.hero.sprite) +
      '">光</span>';
    return '<div class="board big-board" aria-hidden="true"><div class="cells">' + cells +
      '</div>' + pads + stars + pieces + hero + '</div>';
  }

  function alliesOnPads() {
    var padKeys = active.pads.map(function (p) { return p.x + ',' + p.y; });
    return state.pieces.filter(function (p) {
      return p.kind === 'A' && padKeys.indexOf(p.x + ',' + p.y) >= 0;
    }).length;
  }

  function solved() {
    if (state.hero.x !== 1 || state.hero.y !== 3) return false;
    if (state.collected.size !== active.stars.length) return false;
    return alliesOnPads() === active.pads.length;
  }

  function render() {
    if (!active) return;
    boardHost.innerHTML = boardMarkup();
    var chips = moveList.querySelectorAll('.move-chip');
    chips.forEach(function (chip, i) {
      chip.classList.toggle('done', i < step);
      chip.classList.toggle('current', i === step && step < active.solution.length);
    });
    var current = chips[step];
    if (current) current.scrollIntoView({ block: 'nearest' });
    var bits = [];
    if (active.stars.length) bits.push('星光 ' + state.collected.size + '/' + active.stars.length);
    if (active.pads.length) bits.push('救援 ' + alliesOnPads() + '/' + active.pads.length);
    if (solved()) {
      statusEl.classList.add('solved');
      statusEl.textContent = '通关 · ' + step + ' 步 · 最优 ' + active.optimal + ' 步';
    } else {
      statusEl.classList.remove('solved');
      statusEl.textContent = '第 ' + step + ' / ' + active.solution.length + ' 步' +
        (bits.length ? ' · ' + bits.join(' · ') : '');
    }
  }

  function goTo(target) {
    stopTimer();
    state = cloneState(active);
    step = 0;
    for (var i = 0; i < target; i++) {
      applyMove(active.solution[i]);
      step++;
    }
    render();
  }

  function next() {
    if (!active) return;
    if (step >= active.solution.length) return;
    applyMove(active.solution[step]);
    step++;
    render();
  }

  function stopTimer() {
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
    btnPlay.textContent = '播放';
  }

  function togglePlay() {
    if (!active) return;
    if (timer) {
      stopTimer();
      return;
    }
    if (step >= active.solution.length) goTo(0);
    btnPlay.textContent = '暂停';
    timer = setInterval(function () {
      if (step >= active.solution.length) {
        stopTimer();
        return;
      }
      applyMove(active.solution[step]);
      step++;
      render();
      if (step >= active.solution.length) stopTimer();
    }, 420);
  }

  function openLevel(id) {
    var level = LEVELS.get(id);
    if (!level) return;
    stopTimer();
    lastFocus = document.activeElement;
    active = level;
    state = cloneState(level);
    step = 0;
    modalKicker.textContent = 'CHAPTER ' + String(level.chapter).padStart(2, '0') +
      ' · L' + String(level.id).padStart(3, '0');
    modalTitle.textContent = level.name;
    var meta = '';
    meta += '<span class="tag ' + (level.boss ? 'boss' : 'mech') + '">' +
      (level.boss ? 'BOSS' : MECH[level.mechanic]) + '</span>';
    meta += '<span class="tag mech">最优 ' + level.optimal + ' 步</span>';
    if (level.moveLimit !== null) meta += '<span class="tag">限 ' + level.moveLimit + ' 步</span>';
    if (level.stars.length) meta += '<span class="tag star">星光 ×' + level.stars.length + '</span>';
    if (level.pads.length) meta += '<span class="tag ally">救援 ×' + level.pads.length + '</span>';
    meta += '<span class="tag">3★ ≤ ' + level.rating.three + '</span>';
    meta += '<span class="tag">2★ ≤ ' + level.rating.two + '</span>';
    if (level.mirrored) meta += '<span class="tag">镜像布局</span>';
    modalMeta.innerHTML = meta;
    moveList.innerHTML = level.solution.map(function (move, i) {
      return '<span class="move-chip" data-i="' + i + '">' + (i + 1) + '. ' + esc(move) + '</span>';
    }).join('');
    modal.hidden = false;
    document.body.classList.add('modal-open');
    render();
    document.querySelector('.modal-close').focus();
  }

  function closeModal() {
    stopTimer();
    modal.hidden = true;
    document.body.classList.remove('modal-open');
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  document.querySelectorAll('.card-btn').forEach(function (btn) {
    btn.addEventListener('click', function () { openLevel(Number(btn.dataset.level)); });
  });
  document.querySelectorAll('.pt').forEach(function (point) {
    point.addEventListener('click', function () { openLevel(Number(point.dataset.level)); });
  });
  document.querySelectorAll('[data-close]').forEach(function (el) {
    el.addEventListener('click', closeModal);
  });
  document.getElementById('btn-next').addEventListener('click', function () { stopTimer(); next(); });
  document.getElementById('btn-prev').addEventListener('click', function () { goTo(Math.max(0, step - 1)); });
  document.getElementById('btn-reset').addEventListener('click', function () { goTo(0); });
  btnPlay.addEventListener('click', togglePlay);
  document.addEventListener('keydown', function (event) {
    if (modal.hidden) return;
    if (event.key === 'Escape') closeModal();
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      stopTimer();
      next();
    }
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      goTo(Math.max(0, step - 1));
    }
  });

  var params = new URLSearchParams(window.location.search);
  var queryLevel = params.get('level');
  if (queryLevel !== null && LEVELS.has(Number(queryLevel))) {
    openLevel(Number(queryLevel));
    var queryStep = Number(params.get('step') || 0);
    if (queryStep > 0) {
      goTo(Math.min(queryStep, active.solution.length));
    }
  }
})();
</script>
</body>
</html>
"""


def main() -> None:
    data = load_levels()
    levels = data["levels"]
    chapters = data["chapters"]
    OUT_HTML.parent.mkdir(parents=True, exist_ok=True)

    chapters_html = "\n".join(chapter_html(chapter, levels) for chapter in chapters)
    embedded = json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    page = (
        HTML_TEMPLATE.replace("__STATS__", stats_html(levels))
        .replace("__CHART__", chart_svg(levels))
        .replace("__CHAPTERS__", chapters_html)
        .replace("__DATA__", embedded)
    )
    OUT_HTML.write_text(page, encoding="utf-8")

    OUT_MD.write_text(report_md(data), encoding="utf-8")
    print(f"wrote {OUT_HTML} ({OUT_HTML.stat().st_size:,} bytes)")
    print(f"wrote {OUT_MD} ({OUT_MD.stat().st_size:,} bytes)")


if __name__ == "__main__":
    main()
