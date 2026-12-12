"""Draw the magic crystals that attacks place (28x44, shown at 4x in game).

    python3 tools/crystal.py
"""
import os

from pngio import write_rgba

ASSETS = os.path.join(os.path.dirname(__file__), "..", "assets")
W, H = 28, 44
OUTLINE = "#0b2540"
# darkest -> lightest: shadow side, mid, lit side, edge light, highlight/rune
PALETTES = {
    "purple": ["#2d1140", "#551c7a", "#7d3fb0", "#b98ae6", "#f1e2ff"],
    "green": ["#0b3a24", "#16683f", "#27a362", "#7fe0a6", "#e2ffee"],
}
RUNE = ["..#..", ".#.#.", "#.#.#", ".#.#.", "..#.."]
CENTER_X = 13.5


def rgba(hex_color):
    return (int(hex_color[1:3], 16), int(hex_color[3:5], 16), int(hex_color[5:7], 16), 255)


def half_width(y):
    """Half-width of the crystal at row y: pointed top and bottom, straight sides."""
    if y < 1 or y > 42:
        return -1
    if y < 10:
        return (y - 1) * 11 / 9
    if y > 33:
        return (42 - y) * 11 / 9
    return 11


def inside(x, y):
    return half_width(y) >= 0 and abs(x - CENTER_X) <= half_width(y)


def draw(palette):
    shadow, mid, lit, edge, glow = palette
    rows = [[(0, 0, 0, 0)] * W for _ in range(H)]
    for y in range(H):
        for x in range(W):
            if not inside(x, y):
                continue
            neighbours = ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1))
            if not all(inside(nx, ny) for nx, ny in neighbours):
                rows[y][x] = rgba(OUTLINE)
                continue
            side = (x - CENTER_X) / max(half_width(y), 1)  # -1 left .. 1 right
            color = edge if side < -0.45 else lit if side < 0.1 else mid if side < 0.6 else shadow
            if -0.75 < side < -0.55 and 6 < y < 38:
                color = glow  # highlight stripe
            if abs(side) < 0.12 and (y < 9 or y > 34):
                color = edge  # ridge at the tips
            rows[y][x] = rgba(color)
    for ry, line in enumerate(RUNE):
        for rx, ch in enumerate(line):
            if ch == "#":
                rows[19 + ry][12 + rx] = rgba(glow)
    return rows


for name, palette in PALETTES.items():
    write_rgba(os.path.join(ASSETS, f"crystal_{name}.png"), draw(palette))
    print(f"wrote crystal_{name}.png")
