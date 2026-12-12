"""Make player 2's emerald wizard from player 1's purple sprites.

Only the purple robe pixels change hue; black outlines, grey shading
and the yellow eyes are left alone.

    python3 tools/recolor.py
"""
import colorsys
import os

from pngio import read_rgba, write_rgba

ASSETS = os.path.join(os.path.dirname(__file__), "..", "assets")
SPRITES = [("idle.png", "idle_green.png"), ("attack.png", "attack_green.png")]
TARGET_HUE = 145 / 360  # emerald
SATURATION_BOOST = 1.05


def recolor(px):
    r, g, b, a = px
    hue, light, sat = colorsys.rgb_to_hls(r / 255, g / 255, b / 255)
    is_purple = sat > 0.25 and 250 / 360 <= hue <= 310 / 360
    if a == 0 or not is_purple:
        return px
    nr, ng, nb = colorsys.hls_to_rgb(TARGET_HUE, light, min(1, sat * SATURATION_BOOST))
    return (round(nr * 255), round(ng * 255), round(nb * 255), a)


for src, dst in SPRITES:
    _, _, rows = read_rgba(os.path.join(ASSETS, src))
    write_rgba(os.path.join(ASSETS, dst), [[recolor(px) for px in row] for row in rows])
    print("wrote", dst)
