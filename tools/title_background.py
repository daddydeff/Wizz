"""Make the title screen background without the logo baked in, so the menu
can draw the logo on top and animate it.

    python3 tools/title_background.py

Reads assets/TitleScreen.png (which has the old logo painted on) and
writes assets/TitleBackground.png. The sky where the logo was is filled
with mirrored strips of the open sky to its right, at the same heights,
and the moon's hidden lower half is the mirror image of its top half.
"""
import os

from pngio import read_rgba, write_rgba

ASSETS = os.path.join(os.path.dirname(__file__), "..", "assets")

# Where the old logo was, in image pixels (the right and bottom are excluded)
LEFT, RIGHT, TOP, BOTTOM = 80, 612, 76, 260
# Open sky right of the logo, copied into its place
SKY_WIDTH = 64
# The moon, partly behind the old logo
MOON_X, MOON_Y, MOON_R = 364, 72, 57


def main():
    w, h, rows = read_rgba(os.path.join(ASSETS, "TitleScreen.png"))
    out = [list(row) for row in rows]

    for y in range(TOP, BOTTOM):
        for x in range(LEFT, RIGHT):
            if (x - MOON_X) ** 2 + (y - MOON_Y) ** 2 <= MOON_R ** 2:
                # Mirror the moon's visible top half
                out[y][x] = rows[2 * MOON_Y - y][x]
            else:
                # Mirror the sky strip back and forth, so the strip joins
                # the real sky at the logo's right edge without a seam
                d = (RIGHT - 1 - x) % (2 * SKY_WIDTH)
                if d >= SKY_WIDTH:
                    d = 2 * SKY_WIDTH - 1 - d
                out[y][x] = rows[y][RIGHT + d]

    path = os.path.join(ASSETS, "TitleBackground.png")
    write_rgba(path, out)
    print(f"wrote {path} ({w}x{h})")


if __name__ == "__main__":
    main()
