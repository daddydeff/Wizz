"""Minimal PNG reader/writer (8-bit RGBA only), so the art tools need no extra packages."""
import struct
import zlib


def read_rgba(path):
    """Return (width, height, rows), where rows[y][x] is an (r, g, b, a) tuple."""
    data = open(path, "rb").read()
    i, idat = 8, b""
    while i < len(data):
        n, kind = struct.unpack(">I4s", data[i : i + 8])
        if kind == b"IHDR":
            w, h, depth, color = struct.unpack(">IIBB", data[i + 8 : i + 18])
            if (depth, color) != (8, 6):
                raise ValueError(f"{path}: only 8-bit RGBA PNGs are supported")
        elif kind == b"IDAT":
            idat += data[i + 8 : i + 8 + n]
        i += 12 + n
    raw, stride, bpp = zlib.decompress(idat), w * 4, 4
    prev, rows = bytearray(stride), []
    for y in range(h):
        f = raw[y * (stride + 1)]
        line = bytearray(raw[y * (stride + 1) + 1 : (y + 1) * (stride + 1)])
        for x in range(stride):
            a = line[x - bpp] if x >= bpp else 0
            b = prev[x]
            c = prev[x - bpp] if x >= bpp else 0
            if f == 1:
                v = a
            elif f == 2:
                v = b
            elif f == 3:
                v = (a + b) // 2
            elif f == 4:
                p = a + b - c
                pa, pb, pc = abs(p - a), abs(p - b), abs(p - c)
                v = a if pa <= pb and pa <= pc else b if pb <= pc else c
            else:
                v = 0
            line[x] = (line[x] + v) & 255
        rows.append([tuple(line[x : x + 4]) for x in range(0, stride, 4)])
        prev = line
    return w, h, rows


def write_rgba(path, rows):
    h, w = len(rows), len(rows[0])
    raw = b"".join(b"\0" + bytes(c for px in row for c in px) for row in rows)

    def chunk(kind, body):
        return struct.pack(">I", len(body)) + kind + body + struct.pack(">I", zlib.crc32(kind + body))

    with open(path, "wb") as f:
        f.write(b"\x89PNG\r\n\x1a\n")
        f.write(chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0)))
        f.write(chunk(b"IDAT", zlib.compress(raw, 9)))
        f.write(chunk(b"IEND", b""))
