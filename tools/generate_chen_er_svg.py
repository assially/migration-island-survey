# -*- coding: utf-8 -*-
"""
生成 Chen 风格「实体—属性」放射状 ER 图（SVG），白底黑线 + 浅灰网格，便于插入 WPS。
"""
from __future__ import annotations

import math
import os
import xml.sax.saxutils as xml


def esc(s: str) -> str:
    return xml.escape(s, entities={'"': "&quot;", "'": "&apos;"})


def point_rect_edge_toward(cx: float, cy: float, hw: float, hh: float, ex: float, ey: float) -> tuple[float, float]:
    dx, dy = ex - cx, ey - cy
    best_u: float | None = None
    if abs(dx) > 1e-9:
        for sign_hw in (hw, -hw):
            u = sign_hw / dx
            if u >= 0 and abs(u * dy) <= hh + 0.5:
                best_u = u if best_u is None else min(best_u, u)
    if abs(dy) > 1e-9:
        for sign_hh in (hh, -hh):
            u = sign_hh / dy
            if u >= 0 and abs(u * dx) <= hw + 0.5:
                best_u = u if best_u is None else min(best_u, u)
    if best_u is None:
        return cx + (hw if dx >= 0 else -hw), cy
    return cx + best_u * dx, cy + best_u * dy


def ellipse_point_toward(
    ex: float, ey: float, rx: float, ry: float, cx: float, cy: float
) -> tuple[float, float]:
    vx, vy = cx - ex, cy - ey
    ln = math.hypot(vx, vy)
    if ln < 1e-9:
        return ex + rx, ey
    ux, uy = vx / ln, vy / ln
    s = 1.0 / math.sqrt((ux / rx) ** 2 + (uy / ry) ** 2)
    return ex + ux * s, ey + uy * s


def build_svg(
    title: str,
    attrs: list[str],
    *,
    width: float = 820,
    height: float = 820,
    cx: float | None = None,
    cy: float | None = None,
    entity_w: float = 200,
    entity_h: float = 52,
    attr_rx: float = 88,
    attr_ry: float = 26,
    radius: float | None = None,
    font_entity: int = 16,
    font_attr: int = 12,
) -> str:
    cx = width / 2 if cx is None else cx
    cy = height / 2 if cy is None else cy
    n = len(attrs)
    if n == 0:
        raise ValueError("attrs empty")
    if radius is None:
        radius = min(width, height) * 0.36 + max(0, (n - 8) * 8)

    hw, hh = entity_w / 2, entity_h / 2
    lines: list[str] = []
    ellipses: list[str] = []
    texts: list[str] = []

    for i, label in enumerate(attrs):
        theta = -math.pi / 2 + 2 * math.pi * i / n
        ex = cx + radius * math.cos(theta)
        ey = cy + radius * math.sin(theta)
        x1, y1 = point_rect_edge_toward(cx, cy, hw, hh, ex, ey)
        x2, y2 = ellipse_point_toward(ex, ey, attr_rx, attr_ry, cx, cy)
        lines.append(f'<line x1="{x1:.2f}" y1="{y1:.2f}" x2="{x2:.2f}" y2="{y2:.2f}" stroke="#000" stroke-width="1.2"/>')
        ellipses.append(
            f'<ellipse cx="{ex:.2f}" cy="{ey:.2f}" rx="{attr_rx}" ry="{attr_ry}" '
            f'fill="#fff" stroke="#000" stroke-width="1.2"/>'
        )
        # 属性文字：过长时缩小字号（简单按长度）
        fs = font_attr if len(label) <= 14 else max(9, font_attr - 2)
        texts.append(
            f'<text x="{ex:.2f}" y="{ey:.2f}" text-anchor="middle" dominant-baseline="middle" '
            f'font-family="SimSun, SimHei, Microsoft YaHei, sans-serif" font-size="{fs}" fill="#000">{esc(label)}</text>'
        )

    rect_x, rect_y = cx - hw, cy - hh
    rect = (
        f'<rect x="{rect_x:.2f}" y="{rect_y:.2f}" width="{entity_w}" height="{entity_h}" '
        f'fill="#fff" stroke="#000" stroke-width="1.4"/>'
    )
    title_text = (
        f'<text x="{cx:.2f}" y="{cy:.2f}" text-anchor="middle" dominant-baseline="middle" '
        f'font-family="SimSun, SimHei, Microsoft YaHei, sans-serif" font-size="{font_entity}" font-weight="600" fill="#000">'
        f"{esc(title)}</text>"
    )

    grid = """
  <defs>
    <pattern id="chenGrid" width="20" height="20" patternUnits="userSpaceOnUse">
      <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#d8d8d8" stroke-width="0.6"/>
    </pattern>
  </defs>
  <rect x="0" y="0" width="100%" height="100%" fill="url(#chenGrid)"/>
"""

    parts = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" viewBox="0 0 {width} {height}">',
        grid,
        *lines,
        *ellipses,
        rect,
        title_text,
        *texts,
        "</svg>",
    ]
    return "\n".join(parts)


DIAGRAMS: list[tuple[str, str, list[str], dict]] = [
    (
        "01_数据分析用户表.svg",
        "数据分析用户表",
        [
            "主键 id",
            "用户名",
            "密码",
            "角色",
            "组织单位",
            "电话",
            "审核状态",
            "创建时间",
            "更新时间",
        ],
        {},
    ),
    (
        "02_密码重置申请表.svg",
        "密码重置申请表",
        ["主键 id", "用户 id", "处理状态", "申请时间", "处理完成时间"],
        {"entity_w": 200, "radius": 260},
    ),
    (
        "03_移民岛个案宽表.svg",
        "移民岛个案宽表",
        [
            "主键 id",
            "个案名称",
            "移民类型",
            "地理位置",
            "历史脉络",
            "饮食",
            "建筑",
            "语言",
            "服饰",
            "人生仪礼",
            "节庆",
            "艺术",
            "宗教",
            "生计",
            "创建时间",
            "更新时间",
        ],
        {"entity_w": 220, "radius": 310, "width": 900, "height": 900, "attr_rx": 78, "attr_ry": 22, "font_attr": 11},
    ),
    (
        "04_地理位置解析表.svg",
        "地理位置解析表",
        [
            "主键 id",
            "个案名称",
            "移民类型",
            "位置原文",
            "省级",
            "地级字段",
            "中心经度",
            "中心纬度",
            "解析方式",
            "行政区边界 GeoJSON",
            "排序",
            "创建时间",
            "更新时间",
        ],
        {"entity_w": 220, "radius": 300, "width": 880, "height": 880, "attr_rx": 92, "attr_ry": 22, "font_attr": 10},
    ),
    (
        "05_历史脉络时段表.svg",
        "历史脉络时段表",
        [
            "主键 id",
            "个案名称",
            "移民类型",
            "时段排序",
            "起始年",
            "结束年",
            "是否延续至今",
            "朝代标签",
            "地理叙事",
            "阶段说明",
            "示意点纬度",
            "示意点经度",
            "路径边界 JSON",
            "创建时间",
        ],
        {"entity_w": 220, "radius": 310, "width": 900, "height": 900, "attr_rx": 88, "attr_ry": 22, "font_attr": 10},
    ),
    (
        "06_饮食关键词表.svg",
        "饮食关键词表",
        ["主键 id", "个案名称", "关键词", "饮食类型", "命中次数", "配图路径", "创建时间"],
        {"radius": 270},
    ),
    (
        "07_建筑维度表.svg",
        "建筑维度表",
        ["主键 个案名称", "主键 维度类型", "关键词取值", "创建时间", "更新时间"],
        {"entity_w": 180, "radius": 250},
    ),
    (
        "08_艺术文化归纳表.svg",
        "艺术文化归纳表",
        [
            "主键 个案名称",
            "非遗条目 JSON",
            "艺术形式 JSON",
            "来源地标签 JSON",
            "个案特色提要",
            "创建时间",
            "更新时间",
        ],
        {"entity_w": 200, "radius": 280, "attr_rx": 100, "attr_ry": 24},
    ),
    (
        "09_人生仪礼归纳表.svg",
        "人生仪礼归纳表",
        ["主键 个案名称", "礼制保留程度", "与中原及周边差异", "仪式环节 JSON", "创建时间", "更新时间"],
        {"entity_w": 200, "radius": 260},
    ),
    (
        "10_宗教信仰归纳表.svg",
        "宗教信仰归纳表",
        ["主键 个案名称", "保留程度", "与中原及周边差异", "祭祀与仪式 JSON", "创建时间", "更新时间"],
        {"entity_w": 200, "radius": 260},
    ),
    (
        "11_文献与链接资源表.svg",
        "文献与链接资源表",
        ["主键 id", "个案名称", "资源大类", "子类别", "标题", "链接或路径", "资源类型", "创建时间"],
        {"entity_w": 220, "radius": 280, "attr_rx": 92, "attr_ry": 24},
    ),
]


def main() -> None:
    root = os.path.join(os.path.dirname(__file__), "..", "sql", "er_entities_wps")
    os.makedirs(root, exist_ok=True)
    for name, title, attrs, extra in DIAGRAMS:
        kw = {
            "width": 820,
            "height": 820,
            "entity_w": 200,
            "entity_h": 52,
            "attr_rx": 88,
            "attr_ry": 26,
            "font_entity": 16,
            "font_attr": 12,
        }
        kw.update(extra)
        svg = build_svg(title, attrs, **kw)
        path = os.path.join(root, name)
        with open(path, "w", encoding="utf-8") as f:
            f.write(svg)
        print(path)


if __name__ == "__main__":
    main()
