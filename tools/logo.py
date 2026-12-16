"""Draw the Wizz logo (shown at 8x on the title screen).

    python3 tools/logo.py

The letter shapes follow the original logo, redrawn as clean pixels:
navy letters with a pale lilac rim, a dark outer outline so it reads on
the night sky, and a soft drop shadow. The menu adds the moving shine.
"""
import os

from pngio import write_rgba

ASSETS = os.path.join(os.path.dirname(__file__), "..", "assets")

# The letters' bodies, 59 x 19. "#" is the navy part of a letter; the rim
# and outlines around it are worked out below.
BODY = """
...........................................................
.....########.########.#######.............................
....########...######...#####..............................
...###.####......####....###...............................
..##....##........##......#................................
..##....##........##......#................................
..##....##.......###......#........##########..##########..
..##.....##.....#.##.....#.........#......##...#......##...
...##....##.....#.##.....#..######.#.....##....#.....##....
....##...##.....#.##.....#...####.......##..........##.....
..........##...#...##...#.....##.......##..........##......
..........##...#...##...#.....##......##..........##.......
..........##...#...##...#.....##.....##..........##........
...........##.#.....##.#......##....##..........##.........
...........##.#.....##.#......##...##.......#..##.......#..
...........##.#.....##.#......##..##........#.##........#..
............##.......##......####.##.......##.##.......##..
............##.......##.....################.##########....
...........................................................
""".strip("\n").split("\n")

MARGIN = 2  # room for the rim and the outer outline
SHADOW = 1  # pixels the shadow drops below the logo

NAVY_TOP = (0x2c, 0x3f, 0x8a)  # body colour at the top of the letters
NAVY_BOTTOM = (0x0b, 0x1a, 0x40)  # ...and at the bottom
BODY_EDGE = (0x4a, 0x63, 0xb8)  # top edge of each stroke, lit from above
RIM = (0xe9, 0xd6, 0xf2)  # the logo's pale lilac
RIM_TOP = (0xff, 0xff, 0xff)
RIM_BOTTOM = (0xc7, 0x9b, 0xff)  # purple, like player 1
OUTLINE = (0x1a, 0x0b, 0x2e)
SHADOW_RGBA = (0x12, 0x07, 0x1f, 140)


def lerp(a, b, t):
    return tuple(round(x + (y - x) * t) for x, y in zip(a, b))


def main():
    rows, cols = len(BODY), len(BODY[0])
    assert all(len(r) == cols for r in BODY), "BODY rows must all be the same width"
    w, h = cols + 2 * MARGIN, rows + 2 * MARGIN + SHADOW

    body = {
        (x + MARGIN, y + MARGIN)
        for y, row in enumerate(BODY)
        for x, ch in enumerate(row)
        if ch == "#"
    }

    def around(cells, diagonal):
        steps = [(-1, 0), (1, 0), (0, -1), (0, 1)]
        if diagonal:
            steps += [(-1, -1), (1, -1), (-1, 1), (1, 1)]
        return {(x + dx, y + dy) for x, y in cells for dx, dy in steps} - cells

    rim = around(body, diagonal=True)
    outline = around(body | rim, diagonal=False)
    logo = body | rim | outline

    top = min(y for _, y in body)
    bottom = max(y for _, y in body)
    pixels = [[(0, 0, 0, 0)] * w for _ in range(h)]

    for x, y in logo:
        if (x, y + SHADOW) not in logo:
            pixels[y + SHADOW][x] = SHADOW_RGBA

    for x, y in outline:
        pixels[y][x] = OUTLINE + (255,)
    for x, y in rim:
        if (x, y + 1) in body:
            color = RIM_TOP
        elif (x, y - 1) in body:
            color = RIM_BOTTOM
        else:
            color = RIM
        pixels[y][x] = color + (255,)
    for x, y in body:
        if (x, y - 1) not in body:
            color = BODY_EDGE
        else:
            color = lerp(NAVY_TOP, NAVY_BOTTOM, (y - top) / (bottom - top))
        pixels[y][x] = color + (255,)

    path = os.path.join(ASSETS, "Logo.png")
    write_rgba(path, pixels)
    print(f"wrote {path} ({w}x{h})")


if __name__ == "__main__":
    main()
