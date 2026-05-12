"""
Chen ER SVGs: uniform ring layout with non-overlapping attribute ellipses.

Run: python sql/er_entities_wps/tighten_er_diagrams.py
Safe to re-run; geometry derived from labels, entity rect, and canvas size.
"""
from __future__ import annotations

import math
import re
import xml.etree.ElementTree as ET
from pathlib import Path

SVG_NS = "http://www.w3.org/2000/svg"
ET.register_namespace("", SVG_NS)

TITLE_FS = 24
ATTR_FS = 20
ELLIPSE_GAP = 16
CANVAS_MARGIN = 28


def qtag(name: str) -> str:
    return f"{{{SVG_NS}}}{name}"


def fmt(x: float) -> str:
    return f"{x:.2f}"


def ray_rect_exit(
    cx: float, cy: float, ex: float, ey: float, x0: float, y0: float, x1: float, y1: float
) -> tuple[float, float]:
    dx, dy = ex - cx, ey - cy
    eps = 1e-12
    ts: list[float] = []
    if abs(dx) > eps:
        t = (x1 - cx) / dx if dx > 0 else (x0 - cx) / dx
        if t > eps:
            ts.append(t)
    if abs(dy) > eps:
        t = (y1 - cy) / dy if dy > 0 else (y0 - cy) / dy
        if t > eps:
            ts.append(t)
    if not ts:
        return cx, cy
    t0 = min(ts)
    return cx + t0 * dx, cy + t0 * dy


def line_ellipse_hit(
    sx: float,
    sy: float,
    ex: float,
    ey: float,
    ecx: float,
    ecy: float,
    rx: float,
    ry: float,
) -> tuple[float, float] | None:
    dx, dy = ex - sx, ey - sy
    px, py = sx - ecx, sy - ecy
    inv_rx2 = 1.0 / (rx * rx)
    inv_ry2 = 1.0 / (ry * ry)
    a = dx * dx * inv_rx2 + dy * dy * inv_ry2
    b = 2.0 * (px * dx * inv_rx2 + py * dy * inv_ry2)
    c = px * px * inv_rx2 + py * py * inv_ry2 - 1.0
    if abs(a) < 1e-15:
        return None
    disc = b * b - 4 * a * c
    if disc < 0:
        return None
    r = math.sqrt(disc)
    t1 = (-b - r) / (2 * a)
    t2 = (-b + r) / (2 * a)
    candidates = [t for t in (t1, t2) if -1e-6 < t <= 1.0 + 1e-6]
    if not candidates:
        return None
    t0 = min(candidates)
    return sx + t0 * dx, sy + t0 * dy


def _text_half_width(s: str, fs: float) -> float:
    em = 0.0
    for ch in s:
        em += 0.92 if ord(ch) > 127 else 0.52
    return max(em * fs * 0.52 / 2 + 10, fs * 0.65)


def layout_attributes(
    n: int,
    w_rect: float,
    h_rect: float,
    labels: list[str],
    canvas_w: float,
    canvas_h: float,
    rcx: float,
    rcy: float,
) -> tuple[list[tuple[float, float, float, float]], int]:
    """
    Ellipse list (ecx, ecy, rx, ry) per index; returns (positions, attribute_font_size).
    Guarantees chord spacing >= 2*rx + gap when possible within canvas.
    """
    r_max = min(canvas_w, canvas_h) / 2 - CANVAS_MARGIN
    gap = ELLIPSE_GAP
    sin_half = math.sin(math.pi / max(n, 2))

    fs = ATTR_FS
    while fs >= 14:
        ry = fs * 0.62 + 6.0
        rx0 = max(58.0, min(120.0, max((_text_half_width(s, fs) for s in labels), default=fs)))

        rx = rx0
        while True:
            # +4: small epsilon so adjacent outlines do not visually merge
            r_ring = (rx + gap / 2 + 4) / sin_half if n >= 2 else rx + gap
            r_rect = max(w_rect / 2 + rx + gap, h_rect / 2 + ry + gap)
            R = max(r_ring, r_rect)
            if R <= r_max + 1e-6 or rx <= 54:
                break
            rx -= 2.5

        r_ring = (rx + gap / 2 + 4) / sin_half if n >= 2 else rx + gap
        r_rect = max(w_rect / 2 + rx + gap, h_rect / 2 + ry + gap)
        R = max(r_ring, r_rect)

        if R <= r_max + 1e-6:
            out: list[tuple[float, float, float, float]] = []
            for i in range(n):
                theta = -math.pi / 2 + 2 * math.pi * i / n
                ecx = rcx + R * math.cos(theta)
                ecy = rcy + R * math.sin(theta)
                out.append((ecx, ecy, rx, ry))
            return out, fs

        fs -= 1

    # last resort: smallest font, tight rx
    fs = 14
    ry = fs * 0.62 + 6.0
    rx = 54.0
    r_ring = (rx + gap / 2 + 4) / sin_half if n >= 2 else rx + gap
    r_rect = max(w_rect / 2 + rx + gap, h_rect / 2 + ry + gap)
    R = min(max(r_ring, r_rect), r_max)
    out = []
    for i in range(n):
        theta = -math.pi / 2 + 2 * math.pi * i / n
        ecx = rcx + R * math.cos(theta)
        ecy = rcy + R * math.sin(theta)
        out.append((ecx, ecy, rx, ry))
    return out, fs


def process_svg(path: Path) -> bool:
    tree = ET.parse(path)
    root = tree.getroot()

    cw = float(str(root.get("width", "900")).replace("%", "") or 900)
    ch = float(str(root.get("height", "900")).replace("%", "") or 900)
    vb = root.get("viewBox")
    if vb:
        parts = vb.replace(",", " ").split()
        if len(parts) == 4:
            cw = float(parts[2])
            ch = float(parts[3])

    entity = None
    ellipses: list[ET.Element] = []
    line_elems: list[ET.Element] = []

    for el in list(root):
        if el.tag == qtag("line"):
            line_elems.append(el)
        elif el.tag == qtag("ellipse"):
            ellipses.append(el)
        elif el.tag == qtag("rect"):
            w = el.get("width") or ""
            if "%" in w:
                continue
            try:
                wf = float(w)
            except ValueError:
                continue
            if 0 < wf < 800:
                entity = el

    if entity is None or not ellipses:
        print("skip (no Chen attributes)", path.name)
        return False

    texts = [ch for ch in root if ch.tag == qtag("text")]
    attr_texts = [t.text or "" for t in texts if t.get("font-weight") != "600"]
    n = len(ellipses)
    if len(attr_texts) != n:
        raise SystemExit(f"{path.name}: {n} ellipses vs {len(attr_texts)} attribute texts")

    x = float(entity.get("x", 0))
    y = float(entity.get("y", 0))
    w = float(entity.get("width", 0))
    h = float(entity.get("height", 0))
    rcx, rcy = x + w / 2, y + h / 2
    x0, y0, x1, y1 = x, y, x + w, y + h

    new_h = max(h, 56.0)
    if new_h != h:
        entity.set("y", fmt(rcy - new_h / 2))
        entity.set("height", fmt(new_h))
        y = float(entity.get("y"))
        h = new_h
        y0, y1 = y, y + h
        rcy = y + h / 2

    positions, attr_fs = layout_attributes(
        n, w, h, attr_texts, cw, ch, rcx, rcy
    )

    new_lines: list[tuple[float, float, float, float]] = []
    new_ell: list[tuple[float, float, float, float]] = []

    for el, (ecx, ecy, erx, ery) in zip(ellipses, positions):
        el.set("cx", fmt(ecx))
        el.set("cy", fmt(ecy))
        el.set("rx", fmt(erx))
        el.set("ry", fmt(ery))
        new_ell.append((ecx, ecy, erx, ery))
        sx, sy = ray_rect_exit(rcx, rcy, ecx, ecy, x0, y0, x1, y1)
        hit = line_ellipse_hit(sx, sy, ecx, ecy, ecx, ecy, erx, ery)
        if hit is None:
            hit = (ecx, ecy)
        new_lines.append((sx, sy, hit[0], hit[1]))

    all_ch = list(root)
    e_idx = all_ch.index(ellipses[0])
    removed_before = sum(1 for ch in line_elems if all_ch.index(ch) < e_idx)
    for ln in line_elems:
        root.remove(ln)
    insert_at = e_idx - removed_before

    for i, (sx, sy, ex, ey) in enumerate(new_lines):
        ln = ET.Element(qtag("line"))
        ln.set("x1", fmt(sx))
        ln.set("y1", fmt(sy))
        ln.set("x2", fmt(ex))
        ln.set("y2", fmt(ey))
        ln.set("stroke", "#000")
        ln.set("stroke-width", "1.2")
        root.insert(insert_at + i, ln)

    ei = 0
    for t in texts:
        if t.get("font-weight") == "600":
            t.set("font-size", str(TITLE_FS))
            t.set("x", fmt(rcx))
            t.set("y", fmt(rcy))
        else:
            t.set("font-size", str(attr_fs))
            if ei < len(new_ell):
                tcx, tcy, _, _ = new_ell[ei]
                t.set("x", fmt(tcx))
                t.set("y", fmt(tcy))
                ei += 1

    tree.write(path, encoding="utf-8", xml_declaration=True)
    _prettify_svg_tags(path)
    return True


def _prettify_svg_tags(path: Path) -> None:
    t = path.read_text(encoding="utf-8")
    t = re.sub(r">\s*<line ", ">\n<line ", t)
    t = re.sub(r">\s*<ellipse ", ">\n<ellipse ", t)
    t = re.sub(r">\s*<rect ", ">\n<rect ", t)
    t = re.sub(r">\s*<text ", ">\n<text ", t)
    path.write_text(t, encoding="utf-8")


def main() -> None:
    here = Path(__file__).resolve().parent
    for p in sorted(here.glob("*.svg")):
        if process_svg(p):
            print("ok", p.name)


if __name__ == "__main__":
    main()
