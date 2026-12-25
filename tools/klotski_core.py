"""Klotski core: 4x5 board, single-cell moves, BFS solver, goal distance maps.

Board coordinates: x in [0, 3], y in [0, 4], origin at top-left.
The hero is a 2x2 piece; it wins when its top-left corner reaches EXIT_HERO.
A single-cell slide counts as one move (this is also one key press on the device).
"""

from __future__ import annotations

from collections import deque
from typing import Iterator

COLS, ROWS = 4, 5
EXIT_HERO = (1, 3)
EXIT_CELLS = frozenset({(1, 4), (2, 4)})

# H hero 2x2, B boss 2x2 (movable), V vertical 1x2, W horizontal 2x1, S small 1x1, A ally 1x1
SHAPES: dict[str, tuple[int, int]] = {
    "H": (2, 2),
    "B": (2, 2),
    "V": (1, 2),
    "W": (2, 1),
    "S": (1, 1),
    "A": (1, 1),
}

DIRS: dict[str, tuple[int, int]] = {
    "U": (0, -1),
    "D": (0, 1),
    "L": (-1, 0),
    "R": (1, 0),
}

# state = (hx, hy, rest, star_mask)
# rest = sorted tuple of (kind, x, y); identical kinds are interchangeable
State = tuple[int, int, tuple[tuple[str, int, int], ...], int]


def cells_mask(x: int, y: int, w: int, h: int) -> int | None:
    if x < 0 or y < 0 or x + w > COLS or y + h > ROWS:
        return None
    mask = 0
    for yy in range(y, y + h):
        base = yy * COLS
        for xx in range(x, x + w):
            mask |= 1 << (base + xx)
    return mask


def shape_mask(kind: str, x: int, y: int) -> int | None:
    w, h = SHAPES[kind]
    return cells_mask(x, y, w, h)


def state_occupancy(state: State) -> int:
    hx, hy, rest, _ = state
    mask = shape_mask("H", hx, hy) or 0
    for kind, x, y in rest:
        mask |= shape_mask(kind, x, y) or 0
    return mask


def make_state(
    hero: tuple[int, int],
    pieces: list[tuple[str, int, int]] | tuple[tuple[str, int, int], ...],
    extra_occ: int = 0,
    star_mask: int = 0,
) -> State:
    """Build a canonical state and collect stars already covered by the hero."""
    hero_mask = shape_mask("H", *hero)
    if hero_mask is None:
        raise ValueError(f"hero out of board: {hero}")
    occ = hero_mask | extra_occ
    for kind, x, y in pieces:
        mask = shape_mask(kind, x, y)
        if mask is None:
            raise ValueError(f"piece out of board: {(kind, x, y)}")
        if mask & occ:
            raise ValueError(f"overlapping piece: {(kind, x, y)}")
        occ |= mask
    rest = tuple(sorted(pieces))
    return (hero[0], hero[1], rest, hero_mask & star_mask)


def is_goal(state: State, star_full: int = 0, ally_pads: tuple[tuple[int, int], ...] = ()) -> bool:
    hx, hy, rest, smask = state
    if (hx, hy) != EXIT_HERO or smask != star_full:
        return False
    ally_positions = sorted((x, y) for kind, x, y in rest if kind == "A")
    return tuple(ally_positions) == tuple(sorted(ally_pads))


def neighbors(state: State, extra_occ: int = 0, star_mask: int = 0) -> Iterator[tuple[State, str]]:
    hx, hy, rest, smask = state
    occ = state_occupancy(state) | extra_occ

    hero_mask = shape_mask("H", hx, hy) or 0
    for d, (dx, dy) in DIRS.items():
        nx, ny = hx + dx, hy + dy
        target = cells_mask(nx, ny, 2, 2)
        if target is None:
            continue
        if target & (occ ^ hero_mask):
            continue
        new_mask = smask | (target & star_mask)
        yield (nx, ny, rest, new_mask), f"H@{hx},{hy}:{d}"

    for i, (kind, x, y) in enumerate(rest):
        w, h = SHAPES[kind]
        piece_mask = cells_mask(x, y, w, h) or 0
        for d, (dx, dy) in DIRS.items():
            nx, ny = x + dx, y + dy
            target = cells_mask(nx, ny, w, h)
            if target is None:
                continue
            if target & (occ ^ piece_mask):
                continue
            new_rest = rest[:i] + ((kind, nx, ny),) + rest[i + 1 :]
            new_rest = tuple(sorted(new_rest))
            yield (hx, hy, new_rest, smask), f"{kind}@{x},{y}:{d}"


def solve(
    start: State,
    extra_occ: int = 0,
    star_mask: int = 0,
    star_full: int = 0,
    ally_pads: tuple[tuple[int, int], ...] = (),
    *,
    max_states: int = 6_000_000,
    want_path: bool = False,
    max_depth: int | None = None,
) -> tuple[int | None, list[str] | None]:
    """BFS shortest solution. Returns (optimal single-cell moves, path or None)."""
    frontier: deque[State] = deque([start])
    dist: dict[State, int] = {start: 0}
    parent: dict[State, tuple[State, str]] | None = {} if want_path else None

    while frontier:
        cur = frontier.popleft()
        if is_goal(cur, star_full, ally_pads):
            if not want_path:
                return dist[cur], None
            moves: list[str] = []
            node = cur
            while node != start:
                prev, move = parent[node]  # type: ignore[index]
                moves.append(move)
                node = prev
            moves.reverse()
            return dist[cur], moves

        d = dist[cur]
        if max_depth is not None and d >= max_depth:
            continue
        for nxt, move in neighbors(cur, extra_occ, star_mask):
            if nxt in dist:
                continue
            dist[nxt] = d + 1
            if parent is not None:
                parent[nxt] = (cur, move)
            frontier.append(nxt)

        if len(dist) > max_states:
            raise RuntimeError(f"state space exceeded {max_states} while solving")

    return None, None


def enumerate_goal_states(
    kinds: list[str],
    extra_occ: int = 0,
    ally_pads: tuple[tuple[int, int], ...] = (),
    star_full: int = 0,
) -> Iterator[State]:
    """Enumerate every valid placement of `kinds` in a goal configuration.

    The hero sits at the exit; each ally sits on its rescue pad; the remaining
    identical pieces are placed in increasing anchor order, so each multiset
    placement is produced exactly once.
    """
    allies = sorted(k for k in kinds if k == "A")
    others = sorted(k for k in kinds if k != "A")
    if len(allies) != len(ally_pads):
        raise ValueError(f"{len(allies)} allies but {len(ally_pads)} rescue pads")

    hero_mask = shape_mask("H", *EXIT_HERO) or 0
    occ = hero_mask | extra_occ
    placed: list[tuple[str, int, int]] = []

    for pad in ally_pads:
        mask = cells_mask(pad[0], pad[1], 1, 1)
        if mask is None or mask & occ:
            raise ValueError(f"invalid rescue pad: {pad}")
        occ |= mask
        placed.append(("A", pad[0], pad[1]))

    def rec(idx: int, occupied: int) -> Iterator[State]:
        if idx == len(others):
            yield (*EXIT_HERO, tuple(sorted(placed)), star_full)
            return
        kind = others[idx]
        w, h = SHAPES[kind]
        same_as_prev = idx > 0 and others[idx - 1] == kind
        start_cell = 0
        if same_as_prev:
            _, px, py = placed[-1]
            start_cell = py * COLS + px + 1
        for cell in range(start_cell, COLS * ROWS):
            x, y = cell % COLS, cell // COLS
            mask = cells_mask(x, y, w, h)
            if mask is None or mask & occupied:
                continue
            placed.append((kind, x, y))
            yield from rec(idx + 1, occupied | mask)
            placed.pop()

    yield from rec(0, occ)


def goal_distance_map(
    kinds: list[str],
    extra_occ: int = 0,
    ally_pads: tuple[tuple[int, int], ...] = (),
    star_full: int = 0,
    *,
    max_dist: int = 200,
    max_states: int = 6_000_000,
) -> dict[State, int]:
    """Multi-source BFS from every goal placement; distances are exact optima."""
    dist: dict[State, int] = {}
    queue: deque[State] = deque()
    for source in enumerate_goal_states(kinds, extra_occ, ally_pads, star_full):
        if source not in dist:
            dist[source] = 0
            queue.append(source)

    while queue:
        cur = queue.popleft()
        d = dist[cur]
        if d >= max_dist:
            continue
        for nxt, _move in neighbors(cur, extra_occ, star_full):
            if nxt in dist:
                continue
            dist[nxt] = d + 1
            queue.append(nxt)
        if len(dist) > max_states:
            raise RuntimeError(
                f"distance map exceeded {max_states} states "
                f"(kinds={kinds}, extra_occ={extra_occ}, pads={ally_pads})"
            )
    return dist


def apply_move(state: State, move: str, extra_occ: int = 0, star_mask: int = 0) -> State | None:
    """Apply a move string like 'H@1,0:R' or 'V@0,0:D' to a state."""
    head, direction = move.split(":")
    kind, pos = head.split("@")
    x, y = (int(v) for v in pos.split(","))
    for nxt, label in neighbors(state, extra_occ, star_mask):
        if label == move:
            return nxt
    return None
