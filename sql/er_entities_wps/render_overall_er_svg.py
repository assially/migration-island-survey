"""
Generate 图4.5 系统总体ER.svg — Chen-style：实体–菱形（联系）–实体，与 sql/immigrant_analyze_er.mmd 一致。
Run: python sql/er_entities_wps/render_overall_er_svg.py
"""
from __future__ import annotations

import math
from pathlib import Path

W, H = 1380, 900
# 横向椭圆放置卫星：Rx>Ry，整体偏左右展开
R_SPOKE_X = 398.0
R_SPOKE_Y = 232.0

# 字号（放大）与实体框：框随字收紧，留白小 → 视觉更饱满
FS_TITLE = 26
FS_NOTE = 14
FS_HUB = 23
FS_SAT = 19
FS_AUTH = 19
FS_DIAMOND = 14
FS_CARD = 13
FS_AUTH_DIAMOND = 14

HUB_LABEL = "移民岛个案宽表"
# hub 宽按字数估算 + 左右内边距；高略大于单行字高
_hub_w = max(216, min(280, len(HUB_LABEL) * FS_HUB * 0.92 + 36))
_hub_h = max(44, int(FS_HUB * 1.22 + 14))
HCX, HCY = 690.0, 486.0
HUB = (
    HCX - _hub_w / 2,
    HCY - _hub_h / 2,
    _hub_w,
    _hub_h,
    HUB_LABEL,
)

_auth_lab_max = max(len("数据分析用户表"), len("密码重置申请表"))
_auth_w = max(178, min(226, _auth_lab_max * FS_AUTH * 0.95 + 34))
_auth_h = max(40, int(FS_AUTH * 1.2 + 12))
AUTH_BOXES: list[tuple[float, float, float, float, str]] = [
    (160, 84, _auth_w, _auth_h, "数据分析用户表"),
    (160, 84 + _auth_h + 14, _auth_w, _auth_h, "密码重置申请表"),
]

# entity_label, angle_deg（椭圆坐标；偏向 ±x 展宽）, diamond_rel_name, cardinality_hub, cardinality_sat
SATELLITES: list[tuple[str, float, str, str, str]] = [
    ("历史脉络时段表", -88, "历史分段", "1", "N"),
    ("饮食关键词表", -26, "饮食归纳", "1", "N"),
    ("地理位置解析表", 14, "地理定位", "1", "1"),
    ("文献与链接资源表", 44, "文献关联", "1", "N"),
    ("宗教信仰归纳表", 86, "宗教归纳", "1", "1"),
    ("人生仪礼归纳表", 128, "仪礼归纳", "1", "1"),
    ("艺术文化归纳表", 178, "艺术归纳", "1", "1"),
    ("建筑维度表", -156, "建筑维度", "1", "N"),
]


def rad(d: float) -> float:
    return d * math.pi / 180.0


def rect_center(b: tuple[float, float, float, float]) -> tuple[float, float]:
    x, y, w, h = b
    return x + w / 2, y + h / 2


def rect_edge_toward(
    rx: float, ry: float, rw: float, rh: float, tx: float, ty: float
) -> tuple[float, float]:
    """Point on rect border from center toward (tx, ty)."""
    cx, cy = rx + rw / 2, ry + rh / 2
    dx, dy = tx - cx, ty - cy
    if abs(dx) < 1e-12 and abs(dy) < 1e-12:
        return cx, cy
    inv_x = (rw / 2) / abs(dx) if abs(dx) > 1e-12 else float("inf")
    inv_y = (rh / 2) / abs(dy) if abs(dy) > 1e-12 else float("inf")
    t = min(inv_x, inv_y)
    return cx + t * dx, cy + t * dy


def unit(dx: float, dy: float) -> tuple[float, float]:
    ln = math.hypot(dx, dy)
    if ln < 1e-12:
        return 1.0, 0.0
    return dx / ln, dy / ln


def diamond_horizontal_vertices(
    mx: float, my: float, hw: float, hh: float
) -> tuple[tuple[float, float], tuple[float, float], tuple[float, float], tuple[float, float]]:
    """轴对齐横向菱形：左–右为尖（同一水平线），上–下略扁，便于联系名单行排布不溢出。"""
    left = (mx - hw, my)
    bottom = (mx, my + hh)
    right = (mx + hw, my)
    top = (mx, my - hh)
    return left, bottom, right, top


def seg_seg_intersect(
    p1: tuple[float, float],
    p2: tuple[float, float],
    q1: tuple[float, float],
    q2: tuple[float, float],
) -> tuple[float, float] | None:
    x1, y1 = p1
    x2, y2 = p2
    x3, y3 = q1
    x4, y4 = q2
    den = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4)
    if abs(den) < 1e-14:
        return None
    t = ((x1 - x3) * (y3 - y4) - (y1 - y3) * (x3 - x4)) / den
    u = ((x1 - x3) * (y1 - y2) - (y1 - y3) * (x1 - x2)) / den
    if -1e-8 <= t <= 1 + 1e-8 and -1e-8 <= u <= 1 + 1e-8:
        return (x1 + t * (x2 - x1), y1 + t * (y2 - y1))
    return None


def segment_cross_horizontal_diamond(
    p_a: tuple[float, float],
    p_b: tuple[float, float],
    mx: float,
    my: float,
    hw: float,
    hh: float,
    depth: int = 0,
) -> tuple[tuple[float, float], tuple[float, float], tuple[tuple[float, float], ...]]:
    """线段 p_a–p_b 与横向菱形的两个交点（靠 p_a 侧、靠 p_b 侧），若弦未穿过则略放大菱形重试。"""
    verts = diamond_horizontal_vertices(mx, my, hw, hh)
    loop = list(verts)
    hits: list[tuple[float, float]] = []
    for i in range(4):
        pt = seg_seg_intersect(p_a, p_b, loop[i], loop[(i + 1) % 4])
        if pt is not None:
            hits.append(pt)
    uniq: list[tuple[float, float]] = []
    for p in hits:
        if not any((p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 < 0.25 for q in uniq):
            uniq.append(p)
    # 竖直线与横向菱形：上下尖点在同一条竖线上，棱边求交可能只得到一点，补全另一尖点
    if len(uniq) < 2 and abs(p_a[0] - p_b[0]) < 0.8:
        x0 = (p_a[0] + p_b[0]) / 2
        if abs(x0 - mx) < hw + 1e-6:
            top_v = (mx, my - hh)
            bot_v = (mx, my + hh)
            uniq = [top_v, bot_v]
    if len(uniq) < 2 and depth < 12:
        return segment_cross_horizontal_diamond(p_a, p_b, mx, my, hw * 1.12, hh * 1.1, depth + 1)
    if len(uniq) < 2:
        return p_a, p_b, verts
    dx, dy = p_b[0] - p_a[0], p_b[1] - p_a[1]

    def proj(p: tuple[float, float]) -> float:
        return (p[0] - p_a[0]) * dx + (p[1] - p_a[1]) * dy

    uniq.sort(key=proj)
    return uniq[0], uniq[-1], verts


def diamond_hw_for_label(text: str, fs: float = FS_DIAMOND) -> float:
    """联系名水平占位宽度（菱形半宽）。"""
    return max(34.0, min(58.0, len(text) * fs * 0.72 + 20.0))


def escape_xml(s: str) -> str:
    return (
        s.replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
        .replace('"', "&quot;")
    )


def fmt_pt(x: float, y: float) -> str:
    return f"{x:.2f},{y:.2f}"


def satellite_box(label: str) -> tuple[float, float]:
    """实体框略大于字宽，避免框过大、留白过多。"""
    rw = max(156, min(206, len(label) * FS_SAT * 0.95 + 24))
    rh = max(40, int(FS_SAT * 1.15 + 14))
    return rw, rh


def main() -> None:
    out = Path(__file__).resolve().parent / "04_5_系统总体ER.svg"

    hx, hy, hw, hh = HUB[:4]
    hub_label = HUB[4]
    hcx, hcy = rect_center((hx, hy, hw, hh))

    lines: list[str] = []
    diamonds: list[str] = []
    rects: list[str] = []
    texts: list[str] = []
    notes: list[str] = []

    header = f'''<?xml version="1.0" encoding="utf-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">
  <defs>
    <pattern id="chenGridOverall" width="20" height="20" patternUnits="userSpaceOnUse">
      <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#d8d8d8" stroke-width="0.6" />
    </pattern>
  </defs>
<rect x="0" y="0" width="100%" height="100%" fill="url(#chenGridOverall)" />
<text x="{W/2:.2f}" y="44" text-anchor="middle" font-family="SimSun, SimHei, Microsoft YaHei, sans-serif" font-size="{FS_TITLE}" font-weight="600" fill="#000">图4.5  系统总体ER图</text>
'''

    ax1, ay1, aw1, ah1, _ = AUTH_BOXES[0]
    ax2, ay2, aw2, ah2, _ = AUTH_BOXES[1]
    acx1, acy1 = rect_center((ax1, ay1, aw1, ah1))
    acx2, acy2 = rect_center((ax2, ay2, aw2, ah2))

    # ---- 用户 ↔ 密码重置：中间菱形「发起」----
    p_top = rect_edge_toward(ax1, ay1, aw1, ah1, acx2, ay2 + ah2 / 2)
    p_bot_top = rect_edge_toward(ax2, ay2, aw2, ah2, acx1, ay1)
    mx_u = (p_top[0] + p_bot_top[0]) / 2
    my_u = (p_top[1] + p_bot_top[1]) / 2
    ux_u, uy_u = unit(p_bot_top[0] - p_top[0], p_bot_top[1] - p_top[1])
    gap_y = abs(p_bot_top[1] - p_top[1])
    hw_u = diamond_hw_for_label("发起", FS_AUTH_DIAMOND)
    # 两认证框之间间隙窄：菱形压扁，竖线直接连上下尖点，避免短竖线在菱形内部导致求交失败
    hh_u = max(5.0, min(gap_y / 2 - 2.5, 8.5))
    vu = diamond_horizontal_vertices(mx_u, my_u, hw_u, hh_u)
    _, bottom_v, _, top_v = vu
    iu1, iu2 = top_v, bottom_v
    if p_top[1] > p_bot_top[1]:
        iu1, iu2 = bottom_v, top_v
    pts_u = " ".join(fmt_pt(*p) for p in vu)
    diamonds.append(
        f'<polygon points="{pts_u}" fill="#fff" stroke="#000" stroke-width="1.25" />'
    )
    lines.append(
        f'<line x1="{p_top[0]:.2f}" y1="{p_top[1]:.2f}" x2="{iu1[0]:.2f}" y2="{iu1[1]:.2f}" stroke="#000" stroke-width="1.25" />'
    )
    lines.append(
        f'<line x1="{iu2[0]:.2f}" y1="{iu2[1]:.2f}" x2="{p_bot_top[0]:.2f}" y2="{p_bot_top[1]:.2f}" stroke="#000" stroke-width="1.25" />'
    )
    texts.append(
        f'<text x="{mx_u:.2f}" y="{my_u:.2f}" text-anchor="middle" dominant-baseline="middle" font-family="SimSun, SimHei, Microsoft YaHei, sans-serif" font-size="{FS_AUTH_DIAMOND}" font-weight="600" fill="#000">{escape_xml("发起")}</text>'
    )
    # 基数靠近实体
    ch_u = (p_top[0] + iu1[0]) / 2 + uy_u * 10
    cw_u = (p_top[1] + iu1[1]) / 2 - ux_u * 10
    texts.append(
        f'<text x="{ch_u:.2f}" y="{cw_u:.2f}" text-anchor="middle" font-family="SimSun, SimHei, Microsoft YaHei, sans-serif" font-size="{FS_CARD}" fill="#222">1</text>'
    )
    cs_u = (p_bot_top[0] + iu2[0]) / 2 - uy_u * 10
    csw_u = (p_bot_top[1] + iu2[1]) / 2 + ux_u * 10
    texts.append(
        f'<text x="{cs_u:.2f}" y="{csw_u:.2f}" text-anchor="middle" font-family="SimSun, SimHei, Microsoft YaHei, sans-serif" font-size="{FS_CARD}" fill="#222">N</text>'
    )

    for x, y, w, h, lab in AUTH_BOXES:
        rects.append(
            f'<rect x="{x:.2f}" y="{y:.2f}" width="{w:.2f}" height="{h:.2f}" fill="#fff" stroke="#000" stroke-width="1.4" rx="2" />'
        )
        texts.append(
            f'<text x="{x+w/2:.2f}" y="{y+h/2:.2f}" text-anchor="middle" dominant-baseline="middle" font-family="SimSun, SimHei, Microsoft YaHei, sans-serif" font-size="{FS_AUTH}" font-weight="600" fill="#000">{escape_xml(lab)}</text>'
        )

    rects.append(
        f'<rect x="{hx:.2f}" y="{hy:.2f}" width="{hw:.2f}" height="{hh:.2f}" fill="#fff" stroke="#000" stroke-width="1.65" rx="2" />'
    )
    texts.append(
        f'<text x="{hcx:.2f}" y="{hcy:.2f}" text-anchor="middle" dominant-baseline="middle" font-family="SimSun, SimHei, Microsoft YaHei, sans-serif" font-size="{FS_HUB}" font-weight="600" fill="#000">{escape_xml(hub_label)}</text>'
    )

    # ---- 应用层 ↔ 个案：虚线 + 菱形「授权访问」----
    auth_right = ax2 + aw2
    p_hub_left = rect_edge_toward(hx, hy, hw, hh, auth_right, acy2)
    mx_a = (auth_right + p_hub_left[0]) / 2
    my_a = (acy2 + p_hub_left[1]) / 2
    hw_a = diamond_hw_for_label("授权访问")
    hh_a = 12.5
    ia1, ia2, va = segment_cross_horizontal_diamond(
        (auth_right, acy2), p_hub_left, mx_a, my_a, hw_a, hh_a
    )
    pts_a = " ".join(fmt_pt(*p) for p in va)
    diamonds.append(
        f'<polygon points="{pts_a}" fill="#fff" stroke="#555" stroke-width="1.1" />'
    )
    lines.append(
        f'<line x1="{auth_right:.2f}" y1="{acy2:.2f}" x2="{ia1[0]:.2f}" y2="{ia1[1]:.2f}" stroke="#555" stroke-width="1.05" stroke-dasharray="7 5" />'
    )
    lines.append(
        f'<line x1="{ia2[0]:.2f}" y1="{ia2[1]:.2f}" x2="{p_hub_left[0]:.2f}" y2="{p_hub_left[1]:.2f}" stroke="#555" stroke-width="1.05" stroke-dasharray="7 5" />'
    )
    texts.append(
        f'<text x="{mx_a:.2f}" y="{my_a:.2f}" text-anchor="middle" dominant-baseline="middle" font-family="SimSun, SimHei, Microsoft YaHei, sans-serif" font-size="{FS_DIAMOND}" font-weight="600" fill="#444">{escape_xml("授权访问")}</text>'
    )

    for label, ang_deg, rel_zh, ch, cs in SATELLITES:
        th = rad(ang_deg)
        sx = hcx + R_SPOKE_X * math.cos(th)
        sy = hcy + R_SPOKE_Y * math.sin(th)
        rw, rh = satellite_box(label)
        rx = sx - rw / 2
        ry = sy - rh / 2
        rects.append(
            f'<rect x="{rx:.2f}" y="{ry:.2f}" width="{rw:.2f}" height="{rh:.2f}" fill="#fff" stroke="#000" stroke-width="1.35" rx="2" />'
        )
        texts.append(
            f'<text x="{sx:.2f}" y="{sy:.2f}" text-anchor="middle" dominant-baseline="middle" font-family="SimSun, SimHei, Microsoft YaHei, sans-serif" font-size="{FS_SAT}" font-weight="600" fill="#000">{escape_xml(label)}</text>'
        )

        p_hub = rect_edge_toward(hx, hy, hw, hh, sx, sy)
        p_sat = rect_edge_toward(rx, ry, rw, rh, hcx, hcy)
        ux, uy = unit(p_sat[0] - p_hub[0], p_sat[1] - p_hub[1])
        mx = (p_hub[0] + p_sat[0]) / 2
        my = (p_hub[1] + p_sat[1]) / 2
        hw_d = diamond_hw_for_label(rel_zh)
        hh_d = 12.5
        id1, id2, vd = segment_cross_horizontal_diamond(p_hub, p_sat, mx, my, hw_d, hh_d)
        pts = " ".join(fmt_pt(*p) for p in vd)
        diamonds.append(f'<polygon points="{pts}" fill="#fff" stroke="#000" stroke-width="1.2" />')

        lines.append(
            f'<line x1="{p_hub[0]:.2f}" y1="{p_hub[1]:.2f}" x2="{id1[0]:.2f}" y2="{id1[1]:.2f}" stroke="#000" stroke-width="1.2" />'
        )
        lines.append(
            f'<line x1="{id2[0]:.2f}" y1="{id2[1]:.2f}" x2="{p_sat[0]:.2f}" y2="{p_sat[1]:.2f}" stroke="#000" stroke-width="1.2" />'
        )

        texts.append(
            f'<text x="{mx:.2f}" y="{my:.2f}" text-anchor="middle" dominant-baseline="middle" font-family="SimSun, SimHei, Microsoft YaHei, sans-serif" font-size="{FS_DIAMOND}" font-weight="600" fill="#000">{escape_xml(rel_zh)}</text>'
        )

        # 基数：靠近个案侧 / 靠近从表侧
        mid_h = ((p_hub[0] + id1[0]) / 2, (p_hub[1] + id1[1]) / 2)
        mid_s = ((p_sat[0] + id2[0]) / 2, (p_sat[1] + id2[1]) / 2)
        px, py = -uy, ux
        texts.append(
            f'<text x="{mid_h[0] + px * 12:.2f}" y="{mid_h[1] + py * 12:.2f}" text-anchor="middle" font-family="SimSun, SimHei, Microsoft YaHei, sans-serif" font-size="{FS_CARD}" fill="#222">{escape_xml(ch)}</text>'
        )
        texts.append(
            f'<text x="{mid_s[0] + px * 12:.2f}" y="{mid_s[1] + py * 12:.2f}" text-anchor="middle" font-family="SimSun, SimHei, Microsoft YaHei, sans-serif" font-size="{FS_CARD}" fill="#222">{escape_xml(cs)}</text>'
        )

    notes.append(
        f'<text x="{W/2:.2f}" y="{H - 26:.2f}" text-anchor="middle" font-family="SimSun, SimHei, Microsoft YaHei, sans-serif" font-size="{FS_NOTE}" fill="#333">个案域联系语义：island_case（逻辑外键）；用户侧：user_id 外键。菱形为联系集。</text>'
    )

    # 绘制顺序：实体矩形 → 连线 → 菱形 → 文字（连线不被矩形遮挡）
    body = "\n".join(rects + lines + diamonds + texts + notes)
    footer = "\n</svg>\n"
    out.write_text(header + body + footer, encoding="utf-8")
    print("wrote", out)


if __name__ == "__main__":
    main()
