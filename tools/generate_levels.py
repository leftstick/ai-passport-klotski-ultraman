#!/usr/bin/env python3
"""Generate the 100-level campaign from solver distance maps.

Each chapter has a fixed piece loadout. A multi-source BFS from every goal
placement gives the exact optimal move count for every reachable state, so a
level is sampled at an exact target distance instead of hoping a random layout
lands in the right band. Every second level is mirrored for visual variety;
mirroring preserves the optimal distance.

Output: data/levels.json (compact JSON, single source of truth for web + firmware).
"""
from __future__ import annotations

import itertools
import json
import random
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import klotski_core as kc

ROOT = Path(__file__).resolve().parent.parent
OUT_PATH = ROOT / "data" / "levels.json"

CHAPTERS = [
    {
        "id": 1,
        "name": "光之起点",
        "hero": "zero",
        "mechanic": "escape",
        "loadout": ["V", "V", "W", "S"],
        "pads": (),
        "targets": [4, 5, 6, 7, 8, 9, 10, 11, 13],
        "stars": 0,
        "move_extra": None,
        "pool": ["baltan", "bemular", "golza"],
        "boss": {"loadout": ["B", "V", "W", "S"], "target": 15, "sprite": "bemular"},
        "names": [
            "初次变身", "城市警报", "碎石小径", "左顾右盼", "双子怪兽",
            "狭窄通道", "引怪入瓮", "一步之遥", "最后的空隙", "怪兽王降临",
        ],
    },
    {
        "id": 2,
        "name": "宇宙警备队",
        "hero": "seven",
        "mechanic": "rescue",
        "loadout": ["V", "V", "V", "W", "S", "S", "A"],
        "pads": ((0, 4),),
        "targets": [16, 17, 18, 19, 20, 21, 22, 23, 24],
        "stars": 0,
        "move_extra": None,
        "pool": ["bemular", "redking", "kingjoe"],
        "boss": {"loadout": ["B", "V", "V", "W", "S", "S"], "target": 26, "sprite": "redking"},
        "names": [
            "救援信号", "失联的战友", "角落的光", "交错火线", "先手开路",
            "被困的伙伴", "唯一的落脚点", "双线并行", "最后一格", "暴君拦路",
        ],
    },
    {
        "id": 3,
        "name": "星屑回收",
        "hero": "mebius",
        "mechanic": "collect",
        "loadout": ["V", "V", "V", "V", "W", "S", "S", "S"],
        "pads": (),
        "targets": [27, 28, 29, 30, 31, 32, 33, 34, 36],
        "stars": 3,
        "move_extra": None,
        "pool": ["golza", "eleking", "gomora"],
        "boss": {"loadout": ["B", "V", "V", "W", "S", "S", "S"], "target": 38, "sprite": "golza"},
        "names": [
            "星屑初现", "三颗光点", "绕过巨石", "顺路拾星", "星轨交错",
            "死角取星", "时限之前", "先星后门", "最后的光", "红王挡道",
        ],
    },
    {
        "id": 4,
        "name": "双生救援",
        "hero": "tiga-multi",
        "mechanic": "dual",
        "loadout": ["V", "V", "V", "W", "W", "S", "S", "A", "A"],
        "pads": ((0, 4), (3, 4)),
        "targets": [39, 40, 41, 42, 43, 44, 45, 46, 47],
        "stars": 0,
        "move_extra": None,
        "pool": ["redking", "blackking", "twintail"],
        "boss": {"loadout": ["B", "V", "V", "W", "S", "S", "S", "S"], "target": 49, "sprite": "kingjoe"},
        "names": [
            "双人成行", "左右为难", "先救一个", "双灯亮起", "交错救援",
            "缝隙求生", "双线并进", "最后一角", "双星归位", "王者双杀",
        ],
    },
    {
        "id": 5,
        "name": "限界突破",
        "hero": "z",
        "mechanic": "limited",
        "loadout": ["V", "V", "V", "V", "W", "S", "S", "S"],
        "pads": (),
        "targets": [50, 51, 52, 53, 54, 55, 56, 57, 59],
        "stars": 0,
        "move_extra": 8,
        "pool": ["eleking", "gomora", "zetton"],
        "boss": {"loadout": ["B", "V", "V", "W", "S", "S", "S", "S"], "target": 61, "sprite": "eleking"},
        "names": [
            "步数告急", "精打细算", "一步千金", "紧箍咒", "逆风而行",
            "断舍离", "背水一战", "极限压缩", "最后一手", "电击魔王",
        ],
    },
    {
        "id": 6,
        "name": "星海连环",
        "hero": "x",
        "mechanic": "collect",
        "loadout": ["V", "V", "V", "W", "W", "S", "S", "S"],
        "pads": (),
        "targets": [62, 63, 64, 65, 66, 67, 68, 69, 71],
        "stars": 3,
        "move_extra": 8,
        "pool": ["gomora", "tyrant", "blackking"],
        "boss": {"loadout": ["B", "W", "W", "W", "S", "S", "S", "S"], "target": 73, "sprite": "gomora"},
        "names": [
            "连环星轨", "双星夹击", "绕后取星", "星海回廊", "层层设卡",
            "险中求星", "步步为营", "星门将闭", "最后一颗", "哥莫拉之怒",
        ],
    },
    {
        "id": 7,
        "name": "暗域疾行",
        "hero": "trigger",
        "mechanic": "limited",
        "loadout": ["V", "V", "V", "W", "W", "S", "S", "S"],
        "pads": (),
        "targets": [74, 75, 76, 77, 78, 79, 80, 81, 83],
        "stars": 0,
        "move_extra": 6,
        "pool": ["blackking", "twintail", "zetton"],
        "boss": {"loadout": ["B", "V", "W", "W", "S", "S", "S", "S"], "target": 85, "sprite": "blackking"},
        "names": [
            "暗域入口", "影子走廊", "快速穿插", "封锁线", "逆向思维",
            "缝隙突袭", "疾行时刻", "步步紧逼", "暗域尽头", "黑王降临",
        ],
    },
    {
        "id": 8,
        "name": "星云迷阵",
        "hero": "decker",
        "mechanic": "collect",
        "loadout": ["V", "V", "V", "W", "W", "S", "S", "S"],
        "pads": (),
        "targets": [86, 87, 88, 89, 90, 91, 92, 93, 95],
        "stars": 3,
        "move_extra": 7,
        "pool": ["twintail", "tyrant", "golza"],
        "boss": {"loadout": ["B", "V", "W", "S", "S", "S", "S", "S", "S"], "target": 97, "sprite": "tyrant"},
        "names": [
            "星云迷雾", "错位空间", "幻影回廊", "迷阵初开", "光点迷踪",
            "曲折通途", "星云深处", "最后的路标", "迷阵核心", "泰兰特咆哮",
        ],
    },
    {
        "id": 9,
        "name": "终局倒计时",
        "hero": "blazar",
        "mechanic": "limited",
        "loadout": ["V", "V", "V", "V", "W", "S", "S", "S", "S"],
        "pads": (),
        "targets": [98, 99, 100, 101, 102, 103, 104, 105, 107],
        "stars": 0,
        "move_extra": 6,
        "pool": ["zetton", "eleking", "redking"],
        "boss": {"loadout": ["B", "V", "W", "S", "S", "S", "S", "S", "S"], "target": 109, "sprite": "zetton"},
        "names": [
            "倒计时开始", "分秒必争", "快刀斩乱麻", "最后十步", "时间裂缝",
            "极限读秒", "绝地反击", "一秒之差", "终局前夜", "泽顿的黄昏",
        ],
    },
    {
        "id": 10,
        "name": "贝利亚的阴影",
        "hero": "ultimate-zero",
        "mechanic": "limited",
        "loadout": ["V", "V", "V", "V", "W", "S", "S", "S", "S"],
        "pads": (),
        "targets": [110, 111, 112, 113, 114, 115, 116, 117, 120],
        "stars": 0,
        "move_extra": 5,
        "pool": ["tyrant", "blackking", "gomora"],
        "boss": {"loadout": ["B", "V", "W", "S", "S", "S", "S", "S", "S"], "target": 123, "sprite": "belial"},
        "names": [
            "阴影降临", "黑暗回廊", "光之逆袭", "最后的警备队", "破晓之前",
            "背水一战", "希望之光", "最终空隙", "光与暗", "贝利亚决战",
        ],
    },
]

ALLY_SPRITES = ["zoffy", "taro"]


def cell_bit(x: int, y: int) -> int:
    return 1 << (y * kc.COLS + x)


def state_signature(state: kc.State) -> tuple:
    hx, hy, rest, _smask = state
    return hx, hy, rest


def mirror_state(state: kc.State) -> kc.State:
    hx, hy, rest, smask = state
    mirrored = []
    for kind, x, y in rest:
        w, _h = kc.SHAPES[kind]
        mirrored.append((kind, kc.COLS - x - w, y))
    return kc.COLS - hx - 2, hy, tuple(sorted(mirrored)), smask


def mirror_move(move: str) -> str:
    head, direction = move.split(":")
    kind, pos = head.split("@")
    x, y = (int(v) for v in pos.split(","))
    w, _h = kc.SHAPES[kind]
    opposite = {"L": "R", "R": "L"}.get(direction, direction)
    return f"{kind}@{kc.COLS - x - w},{y}:{opposite}"


def mirror_pads(pads: tuple[tuple[int, int], ...]) -> tuple[tuple[int, int], ...]:
    return tuple(sorted((kc.COLS - 1 - x, y) for x, y in pads))


def bucket_candidates(
    dist: dict[kc.State, int], targets: list[int], pads: tuple[tuple[int, int], ...]
) -> dict[int, list[kc.State]]:
    """Collect start states per exact distance.

    Rescue starts must have allies *off* the pads: the point of the mechanic is
    to bring them in, not to find them already parked.
    """
    wanted = set(targets)
    pad_set = set(pads)
    buckets: dict[int, list[kc.State]] = {d: [] for d in targets}
    for state, d in dist.items():
        if d not in wanted:
            continue
        hx, hy, rest, _smask = state
        if hy > 2:
            continue
        allies = [(x, y) for kind, x, y in rest if kind == "A"]
        if pads:
            if len(allies) != len(pads):
                continue
            if any(pos in pad_set for pos in allies):
                continue
        elif allies:
            continue
        buckets[d].append(state)
    return buckets


def score_state(state: kc.State) -> int:
    _hx, _hy, rest, _smask = state
    occ = kc.state_occupancy(state)
    bottom = sum(1 for x in range(kc.COLS) if occ & cell_bit(x, kc.ROWS - 1))
    lower = sum(1 for _kind, _x, y in rest if y >= 2)
    spread = len({x for _kind, x, _y in rest})
    return bottom * 6 + lower * 3 + spread


def reconstruct_path(start: kc.State, dist: dict[kc.State, int], rng: random.Random):
    """Walk downhill on the exact distance map. Prefer hero moves for looks."""
    cur = start
    depth = dist[start]
    moves: list[str] = []
    states = [start]
    while depth > 0:
        options = [
            (nxt, label)
            for nxt, label in kc.neighbors(cur)
            if dist.get(nxt) == depth - 1
        ]
        if not options:
            raise RuntimeError(f"no downhill move at distance {depth}")
        hero = [opt for opt in options if opt[1].startswith("H@")]
        boss = [opt for opt in options if opt[1].startswith("B@")]
        if hero and rng.random() < 0.68:
            nxt, label = rng.choice(hero)
        elif boss and rng.random() < 0.22:
            nxt, label = rng.choice(boss)
        else:
            nxt, label = rng.choice(options)
        cur = nxt
        moves.append(label)
        states.append(cur)
        depth -= 1
    return moves, states


def star_layout_score(items) -> tuple:
    """Wider spacing and more distinct rows/columns wins."""
    if len(items) < 2:
        return (0, 0, 0)
    min_md = min(
        abs(a[0] - b[0]) + abs(a[1] - b[1])
        for a, b in itertools.combinations(items, 2)
    )
    rows = len({y for _x, y in items})
    cols = len({x for x, _y in items})
    bbox = (max(x for x, _y in items) - min(x for x, _y in items) + 1) * (
        max(y for _x, y in items) - min(y for _x, y in items) + 1
    )
    return min_md, rows + cols, bbox


def choose_stars(
    start: kc.State,
    path_states: list[kc.State],
    count: int,
    pads: tuple[tuple[int, int], ...],
):
    """Pick cells the hero actually crosses, empty at the start, clear of pads and exit."""
    _hx, _hy, rest, _smask = start
    blocked = kc.state_occupancy(start)
    pad_bits = sum(cell_bit(x, y) for x, y in pads)
    exit_bits = sum(cell_bit(x, 4) for x in (1, 2))
    seen = 0
    found: list[tuple[int, int]] = []
    for state in path_states[1:]:
        shx, shy, _srest, _smask = state
        hero_mask = kc.shape_mask("H", shx, shy) or 0
        bits = hero_mask & ~seen
        while bits:
            bit = bits & -bits
            bits ^= bit
            idx = bit.bit_length() - 1
            x, y = idx % kc.COLS, idx // kc.COLS
            if blocked & bit or exit_bits & bit or pad_bits & bit:
                continue
            found.append((x, y))
        seen |= hero_mask
    if len(found) < count:
        return found
    if count == 1:
        return found[-1:]
    # Choose the cells with the widest pairwise spacing: stars that sit
    # shoulder-to-shoulder read as one blob instead of separate pickups.
    best = max(itertools.combinations(found, count), key=star_layout_score)
    return list(best)


def rating_for(optimal: int, move_limit: int | None, boss: bool) -> dict[str, int]:
    if boss:
        return {"three": optimal + 3, "two": optimal + 6}
    two = optimal + max(3, int(optimal * 0.2 + 0.5))
    if move_limit is not None:
        two = min(two, move_limit)
    return {"three": optimal, "two": two}


def assign_sprites(kinds: list[str], pool: list[str], level_id: int, boss_sprite: str | None):
    rng = random.Random(9000 + level_id)
    deck = list(pool)
    rng.shuffle(deck)
    result = []
    ally_index = 0
    cursor = 0
    for kind in kinds:
        if kind == "B":
            result.append(boss_sprite or deck[0])
        elif kind == "A":
            result.append(ALLY_SPRITES[ally_index % len(ALLY_SPRITES)])
            ally_index += 1
        else:
            result.append(deck[cursor % len(deck)])
            cursor += 1
    return result


def prepare_state(
    *,
    level_id: int,
    target: int,
    dist: dict[kc.State, int],
    pads: tuple[tuple[int, int], ...],
    star_count: int,
    candidates: list[kc.State],
    rng: random.Random,
    mirrored: bool,
):
    """Sample one state, reconstruct its path, mirror if needed, pick stars."""
    ranked = sorted(candidates, key=score_state, reverse=True)
    head_len = min(len(ranked), max(30, len(ranked) // 3))
    head = ranked[:head_len]
    rng.shuffle(head)
    order = head + ranked[head_len:]
    for cand in order:
        best = None
        attempts = 6 if star_count else 1
        for _ in range(attempts):
            moves, states = reconstruct_path(cand, dist, rng)
            start = cand
            level_pads = pads
            if mirrored:
                moves = [mirror_move(m) for m in moves]
                states = [mirror_state(s) for s in states]
                start = states[0]
                level_pads = mirror_pads(pads)
            stars = choose_stars(start, states, star_count, level_pads) if star_count else []
            if star_count and len(stars) < star_count:
                continue
            score = star_layout_score(stars) if star_count else (0, 0, 0)
            if best is None or score > best[0]:
                best = (score, start, moves, stars, level_pads)
        if best is None:
            continue
        if dist[cand] != target:
            raise RuntimeError("distance mismatch while preparing state")
        _score, start, moves, stars, level_pads = best
        return start, moves, stars, level_pads, mirrored
    raise RuntimeError(
        f"level {level_id}: no candidate at d={target} yielded {star_count} collectible stars"
    )


def pieces_json(state: kc.State, pool: list[str], level_id: int, boss_sprite: str | None):
    rest = list(state[2])
    sprites = assign_sprites([kind for kind, _x, _y in rest], pool, level_id, boss_sprite)
    return [
        {"kind": kind, "sprite": sprites[i], "x": x, "y": y}
        for i, (kind, x, y) in enumerate(rest)
    ]


def build_level(
    *,
    chapter: dict,
    level_id: int,
    index: int,
    target: int,
    dist: dict[kc.State, int],
    candidates: list[kc.State],
    boss: bool,
) -> dict:
    rng = random.Random(20261225 + level_id * 7919)
    star_count = 0 if boss else chapter["stars"]
    pads = () if boss else chapter["pads"]
    mirrored = (chapter["id"] % 2 == 1) if boss else (level_id % 2 == 0)
    state, moves, stars, level_pads, mirrored = prepare_state(
        level_id=level_id,
        target=target,
        dist=dist,
        pads=pads,
        star_count=star_count,
        candidates=candidates,
        rng=rng,
        mirrored=mirrored,
    )
    optimal = target
    if boss:
        move_limit = optimal + 10
        boss_sprite = chapter["boss"]["sprite"]
    else:
        move_limit = optimal + chapter["move_extra"] if chapter["move_extra"] else None
        boss_sprite = None
    hx, hy, _rest, _smask = state
    return {
        "id": level_id,
        "chapter": chapter["id"],
        "chapterName": chapter["name"],
        "index": index,
        "name": chapter["names"][index - 1],
        "mechanic": "boss" if boss else chapter["mechanic"],
        "goalType": "escape" if boss else chapter["mechanic"],
        "hero": {"sprite": chapter["hero"], "x": hx, "y": hy},
        "pieces": pieces_json(state, chapter["pool"], level_id, boss_sprite),
        "pads": [{"x": x, "y": y} for x, y in level_pads],
        "stars": [{"x": x, "y": y} for x, y in stars],
        "optimal": optimal,
        "moveLimit": move_limit,
        "moveExtra": 10 if boss else chapter["move_extra"],
        "rating": rating_for(optimal, move_limit, boss),
        "solution": moves,
        "boss": boss,
        "mirrored": mirrored,
    }


def render_ascii(level: dict) -> str:
    grid = [["." for _ in range(kc.COLS)] for _ in range(kc.ROWS)]
    for pad in level["pads"]:
        grid[pad["y"]][pad["x"]] = "="
    for star in level["stars"]:
        grid[star["y"]][star["x"]] = "*"
    for piece in level["pieces"]:
        w, h = kc.SHAPES[piece["kind"]]
        for yy in range(piece["y"], piece["y"] + h):
            for xx in range(piece["x"], piece["x"] + w):
                grid[yy][xx] = piece["kind"]
    hero = level["hero"]
    for yy in range(hero["y"], hero["y"] + 2):
        for xx in range(hero["x"], hero["x"] + 2):
            grid[yy][xx] = "H"
    return "\n".join("".join(row) for row in grid)


def chapter_meta(chapter: dict, level_ids: list[int]) -> dict:
    return {
        "id": chapter["id"],
        "name": chapter["name"],
        "hero": chapter["hero"],
        "mechanic": chapter["mechanic"],
        "loadout": chapter["loadout"],
        "pads": [{"x": x, "y": y} for x, y in chapter["pads"]],
        "moveExtra": chapter["move_extra"],
        "levelIds": level_ids,
    }


def main() -> None:
    started = time.time()
    levels: list[dict] = []
    chapters_meta: list[dict] = []
    seen_states: set[tuple] = set()

    for chapter in CHAPTERS:
        t0 = time.time()
        dist = kc.goal_distance_map(chapter["loadout"], ally_pads=chapter["pads"])
        buckets = bucket_candidates(dist, chapter["targets"], chapter["pads"])
        missing = [d for d in chapter["targets"] if not buckets.get(d)]
        if missing:
            raise RuntimeError(f"chapter {chapter['id']}: no candidates at {missing}")
        print(
            f"[ch{chapter['id']}] {chapter['name']} map={len(dist):,} states "
            f"{time.time() - t0:.2f}s"
        )
        level_ids = []
        for index, target in enumerate(chapter["targets"], start=1):
            level_id = (chapter["id"] - 1) * 10 + index
            level = build_level(
                chapter=chapter,
                level_id=level_id,
                index=index,
                target=target,
                dist=dist,
                candidates=buckets[target],
                boss=False,
            )
            levels.append(level)
            level_ids.append(level_id)
            sig = state_signature(
                kc.make_state(
                    (level["hero"]["x"], level["hero"]["y"]),
                    [(p["kind"], p["x"], p["y"]) for p in level["pieces"]],
                )
            )
            if sig in seen_states:
                raise RuntimeError(f"duplicate start state at level {level_id}")
            seen_states.add(sig)
            print(
                f"  L{level_id:03d} d={target:3d} pieces={len(level['pieces'])} "
                f"stars={len(level['stars'])} mirror={level['mirrored']}"
            )

        boss = chapter["boss"]
        boss_dist = kc.goal_distance_map(boss["loadout"])
        boss_candidates = bucket_candidates(boss_dist, [boss["target"]], ())[boss["target"]]
        if not boss_candidates:
            raise RuntimeError(f"chapter {chapter['id']}: boss target unavailable")
        boss_id = chapter["id"] * 10
        level = build_level(
            chapter=chapter,
            level_id=boss_id,
            index=10,
            target=boss["target"],
            dist=boss_dist,
            candidates=boss_candidates,
            boss=True,
        )
        # Boss pieces must include the 2x2 B.
        if not any(p["kind"] == "B" for p in level["pieces"]):
            raise RuntimeError(f"level {boss_id}: boss piece missing")
        levels.append(level)
        level_ids.append(boss_id)
        sig = state_signature(
            kc.make_state(
                (level["hero"]["x"], level["hero"]["y"]),
                [(p["kind"], p["x"], p["y"]) for p in level["pieces"]],
            )
        )
        if sig in seen_states:
            raise RuntimeError(f"duplicate start state at level {boss_id}")
        seen_states.add(sig)
        chapters_meta.append(chapter_meta(chapter, level_ids))
        print(
            f"  L{boss_id:03d} BOSS d={boss['target']} pieces={len(level['pieces'])} "
            f"mirror={level['mirrored']}"
        )

    data = {
        "version": 1,
        "generator": "tools/generate_levels.py",
        "board": {
            "cols": kc.COLS,
            "rows": kc.ROWS,
            "exit": {"x": kc.EXIT_HERO[0], "y": kc.EXIT_HERO[1]},
        },
        "chapters": chapters_meta,
        "levels": levels,
    }
    OUT_PATH.write_text(
        json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n",
        encoding="utf-8",
    )

    print(f"\nwrote {len(levels)} levels -> {OUT_PATH}")
    print(f"json size: {OUT_PATH.stat().st_size:,} bytes")
    print(f"total time: {time.time() - started:.1f}s")
    for chapter in CHAPTERS:
        sample = levels[(chapter["id"] - 1) * 10]
        print(f"\nch{chapter['id']} L{sample['id']} ({sample['name']}) d={sample['optimal']}")
        print(render_ascii(sample))
    final = levels[-1]
    print(f"\nfinal boss L{final['id']} d={final['optimal']}")
    print(render_ascii(final))


if __name__ == "__main__":
    main()
