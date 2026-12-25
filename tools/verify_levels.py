#!/usr/bin/env python3
"""Independent verification of data/levels.json.

Checks, for every level:
  * pieces are on-board, non-overlapping; pads/stars are sane
  * every solution move is legal and reaches the goal
  * solution length == optimal, and stars are collected on the way
  * an independently rebuilt distance map agrees with the stored optimal
Then checks the campaign-wide monotonic difficulty and unique start states.

Exit code 0 only when every check passes.
"""
from __future__ import annotations

import json
import sys
import time
from collections import defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import klotski_core as kc

ROOT = Path(__file__).resolve().parent.parent
LEVELS_PATH = ROOT / "data" / "levels.json"


def cell_bit(x: int, y: int) -> int:
    return 1 << (y * kc.COLS + x)


def mirror_state(state: kc.State) -> kc.State:
    hx, hy, rest, smask = state
    mirrored = []
    for kind, x, y in rest:
        w, _h = kc.SHAPES[kind]
        mirrored.append((kind, kc.COLS - x - w, y))
    return kc.COLS - hx - 2, hy, tuple(sorted(mirrored)), smask


def mirror_pads(pads: list[dict]) -> list[dict]:
    return [{"x": kc.COLS - 1 - p["x"], "y": p["y"]} for p in pads]


def start_state(level: dict, star_mask: int = 0) -> kc.State:
    hero = level["hero"]
    pieces = [(p["kind"], p["x"], p["y"]) for p in level["pieces"]]
    return kc.make_state((hero["x"], hero["y"]), pieces, star_mask=star_mask)


def check_level(level: dict) -> list[str]:
    errors: list[str] = []
    lid = level["id"]
    pads = [(p["x"], p["y"]) for p in level["pads"]]
    stars = [(s["x"], s["y"]) for s in level["stars"]]
    star_mask = sum(cell_bit(x, y) for x, y in stars)
    state = start_state(level, star_mask)

    if state[3] != 0:
        errors.append(f"L{lid}: a star is already covered at the start")

    pieces = level["pieces"]
    kinds = [p["kind"] for p in pieces]
    if level["boss"]:
        if kinds.count("B") != 1:
            errors.append(f"L{lid}: boss level must have exactly one B piece")
        if level["mechanic"] != "boss":
            errors.append(f"L{lid}: boss flag/mechanic mismatch")
    else:
        if "B" in kinds:
            errors.append(f"L{lid}: non-boss level contains a B piece")

    allies = [(p["x"], p["y"]) for p in pieces if p["kind"] == "A"]
    if len(allies) != len(pads):
        errors.append(f"L{lid}: {len(allies)} allies but {len(pads)} pads")
    if any(pos in set(pads) for pos in allies):
        errors.append(f"L{lid}: an ally starts on a pad")

    if level["goalType"] == "collect":
        if len(stars) != 3:
            errors.append(f"L{lid}: collect level needs 3 stars, got {len(stars)}")
    elif stars:
        errors.append(f"L{lid}: non-collect level has stars")

    for x, y in stars:
        if (x, y) in set(pads):
            errors.append(f"L{lid}: star on a pad")
        if y == 4 and x in (1, 2):
            errors.append(f"L{lid}: star on the exit")
        if state[3] & cell_bit(x, y):
            errors.append(f"L{lid}: star under the hero")

    # Replay the stored solution.
    cur = state
    for step, move in enumerate(level["solution"], start=1):
        nxt = kc.apply_move(cur, move, star_mask=star_mask)
        if nxt is None:
            errors.append(f"L{lid}: illegal move #{step} {move}")
            break
        cur = nxt
    else:
        if len(level["solution"]) != level["optimal"]:
            errors.append(
                f"L{lid}: solution length {len(level['solution'])} != optimal {level['optimal']}"
            )
        if not kc.is_goal(cur, star_mask, tuple(pads)):
            errors.append(
                f"L{lid}: solution does not reach goal "
                f"(hero={cur[0]},{cur[1]} stars={bin(cur[3])} pads={pads})"
            )
        if level["goalType"] == "collect" and cur[3] != star_mask:
            errors.append(f"L{lid}: stars not fully collected")

    limit = level["moveLimit"]
    extra = level["moveExtra"]
    if level["boss"]:
        if limit != level["optimal"] + 10 or extra != 10:
            errors.append(f"L{lid}: boss move limit {limit}/{extra} != optimal+10")
        if level["rating"]["three"] != level["optimal"] + 3:
            errors.append(f"L{lid}: boss three-star rating mismatch")
        if level["rating"]["two"] != level["optimal"] + 6:
            errors.append(f"L{lid}: boss two-star rating mismatch")
    else:
        if extra is None:
            if limit is not None:
                errors.append(f"L{lid}: unlimited level has a move limit")
        else:
            if limit != level["optimal"] + extra:
                errors.append(
                    f"L{lid}: move limit {limit} != optimal {level['optimal']} + {extra}"
                )
        if limit is not None and limit < level["optimal"]:
            errors.append(f"L{lid}: move limit below optimal")
        if level["rating"]["three"] != level["optimal"]:
            errors.append(f"L{lid}: three-star rating must equal optimal")
        if limit is not None and level["rating"]["two"] > limit:
            errors.append(f"L{lid}: two-star rating exceeds the move limit")

    return errors


def main() -> int:
    data = json.loads(LEVELS_PATH.read_text(encoding="utf-8"))
    levels = data["levels"]
    chapters = data["chapters"]
    errors: list[str] = []

    if len(levels) != 100:
        errors.append(f"expected 100 levels, got {len(levels)}")
    if len(chapters) != 10:
        errors.append(f"expected 10 chapters, got {len(chapters)}")

    ids = [level["id"] for level in levels]
    if ids != list(range(1, 101)):
        errors.append("level ids are not 1..100 in order")

    optimals = [level["optimal"] for level in levels]
    for i in range(1, len(optimals)):
        if optimals[i] <= optimals[i - 1]:
            errors.append(
                f"difficulty not strictly increasing at L{levels[i]['id']}: "
                f"{optimals[i - 1]} -> {optimals[i]}"
            )

    for level in levels:
        errors.extend(check_level(level))

    # Rebuild one distance map per (kinds, base pads) group and compare optima.
    groups: dict[tuple, list[dict]] = defaultdict(list)
    for level in levels:
        base_pads = mirror_pads(level["pads"]) if level["mirrored"] else level["pads"]
        base_pads_t = tuple(sorted((p["x"], p["y"]) for p in base_pads))
        kinds = tuple(sorted(p["kind"] for p in level["pieces"]))
        groups[(kinds, base_pads_t)].append(level)

    print(f"verifying {len(levels)} levels in {len(groups)} solver groups")
    for (kinds, pads), group in groups.items():
        t0 = time.time()
        dist = kc.goal_distance_map(list(kinds), ally_pads=pads)
        print(
            f"  group kinds={','.join(kinds)} pads={pads} levels={len(group)} "
            f"states={len(dist):,} {time.time() - t0:.2f}s"
        )
        for level in group:
            state = start_state(level)
            if level["mirrored"]:
                state = mirror_state(state)
            key = (state[0], state[1], state[2], 0)
            actual = dist.get(key)
            if actual != level["optimal"]:
                errors.append(
                    f"L{level['id']}: solver distance {actual} != stored {level['optimal']}"
                )

    # Unique starts, normalised back to the unmirrored orientation.
    seen: dict[tuple, int] = {}
    for level in levels:
        state = start_state(level)
        if level["mirrored"]:
            state = mirror_state(state)
        sig = (state[0], state[1], state[2])
        if sig in seen:
            errors.append(f"L{level['id']}: duplicate start of L{seen[sig]}")
        seen[sig] = level["id"]

    if errors:
        print(f"\nFAIL ({len(errors)} issues)")
        for err in errors:
            print(f"  - {err}")
        return 1

    print("\nOK: 100 levels verified")
    print(f"optimal range: {optimals[0]}..{optimals[-1]}")
    for chapter in chapters:
        chapter_levels = [l for l in levels if l["chapter"] == chapter["id"]]
        print(
            f"  ch{chapter['id']} {chapter['name']}: "
            f"{chapter_levels[0]['optimal']}..{chapter_levels[-1]['optimal']} "
            f"({len(chapter_levels)} levels)"
        )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
