# -*- coding: utf-8 -*-
"""Read 南方汉族「移民岛」基本情况.xlsx and emit ana_migrant_island_case + ana_case_dimension_text SQL."""

from __future__ import annotations

import pathlib
import sys

import pandas as pd

CASE_CODE_BY_NAME: dict[str, str] = {
    "屯堡人": "TUNBAO",
    "隆里汉族移民": "LONGLI_HAN",
    "云南建水汉族移民": "YUNNAN_JIANSHUI",
    "云南和顺汉族移民": "YUNNAN_HESHUN",
    "四川木里项脚乡汉族移民": "SICHUAN_MULI_XIANGJIAO",
    "重庆市荣昌盘龙客家人": "CHONGQING_RONGCHANG_PANLONG",
    "广西高山汉": "GUANGXI_GAOSHAN_HAN",
    "广西六甲人": "GUANGXI_LIUJIA",
    "湖南五宝田": "HUNAN_WUBAOTIAN",
    "海南村人": "HAINAN_CUNREN",
    "福建军家人": "FUJIAN_JUNJIA",
    "福建崇武镇": "FUJIAN_CHONGWU",
}

DIM_COLS: list[tuple[str, str, str]] = [
    ("HISTORY", "历史脉络梳理", "历史脉络梳理"),
    ("DIET", "饮食", "饮食"),
    ("ARCHITECTURE", "建筑", "建筑"),
    ("LANGUAGE", "语言", "语言"),
    ("CLOTHING", "服饰", "服饰"),
    ("LIFE_RITUAL", "人生仪礼", "人生仪礼"),
    ("FESTIVAL", "岁时节庆", "岁时节庆"),
    ("ART", "艺术", "艺术"),
    ("RELIGION", "宗教信仰", "宗教信仰"),
    ("LIVELIHOOD", "生计方式", "生计方式"),
]


def sql_str(s: object | None, *, strip: bool = False) -> str:
    if s is None:
        return "NULL"
    if isinstance(s, float) and pd.isna(s):
        return "NULL"
    t = str(s).replace("'", "''")
    if strip:
        t = t.strip()
    return "'" + t + "'"


def norm_header(h: object) -> str:
    if h is None:
        return ""
    return str(h).strip().replace("\n", "").strip()


def find_excel(root: pathlib.Path) -> pathlib.Path:
    for f in sorted(root.rglob("*.xlsx")):
        if f.name.startswith("~$"):
            continue
        return f
    raise FileNotFoundError(f"No .xlsx under {root}")


def main() -> None:
    preferred = pathlib.Path(r"D:\bigfinal\datafiles\明清以来南方汉族移民岛人类学调查数据库")
    root = preferred if preferred.is_dir() else pathlib.Path(r"D:\bigfinal\datafiles")
    if len(sys.argv) > 1:
        root = pathlib.Path(sys.argv[1])
    if root.is_file() and root.suffix.lower() == ".xlsx":
        xlsx = root
    else:
        xlsx = find_excel(root)

    out_path = (
        pathlib.Path(__file__).resolve().parent.parent / "sql" / "seed_ana_migrant_island_from_excel.sql"
    )

    df = pd.read_excel(xlsx, header=0)
    df.columns = [norm_header(c) for c in df.columns]

    lines: list[str] = []
    lines.append("-- 由原始 Excel 导入（南方汉族「移民岛」基本情况.xlsx）")
    lines.append("-- 目标：ana_migrant_island_case + ana_case_dimension_text（需已执行 ana_migrant_island_module.sql）")
    lines.append("-- 若 case_code / case_name 已存在，请先处理冲突或改用 ON DUPLICATE KEY UPDATE")
    lines.append("")
    lines.append("SET NAMES utf8mb4;")
    lines.append("")
    lines.append("-- 如需按批次重导，可先按 source_version 删除（级联子表）")
    lines.append("-- DELETE FROM ana_migrant_island_case WHERE source_version = 'excel-import-v1';")
    lines.append("")

    case_rows: list[str] = []
    for i, row in df.iterrows():
        name = str(row["汉族移民岛典型案例"]).strip()
        code = CASE_CODE_BY_NAME.get(name)
        if not code:
            raise KeyError(f"未配置 case_code，请在脚本 CASE_CODE_BY_NAME 中补充：{name!r}")
        mig = row["移民类型"]
        loc = row["地理位置信息"]
        case_rows.append(
            "  ({}, {}, {}, {}, {}, {})".format(
                sql_str(code),
                sql_str(name, strip=True),
                sql_str(mig, strip=True) if pd.notna(mig) else "NULL",
                sql_str(loc, strip=True) if pd.notna(loc) else "NULL",
                str(int(i)),
                sql_str("excel-import-v1"),
            )
        )

    lines.append("INSERT INTO ana_migrant_island_case (")
    lines.append("  case_code, case_name, migration_type_label, location_text, sort_order, source_version")
    lines.append(") VALUES")
    lines.append(",\n".join(case_rows) + ";")
    lines.append("")

    for _, row in df.iterrows():
        name = str(row["汉族移民岛典型案例"]).strip()
        code = CASE_CODE_BY_NAME[name]
        selects: list[str] = []
        for key, label, col in DIM_COLS:
            val = row[col]
            if pd.isna(val):
                body_sql = "''"
            else:
                body_sql = sql_str(val, strip=True)
            selects.append(
                "SELECT id, {}, {}, {} FROM ana_migrant_island_case WHERE case_code = {}".format(
                    sql_str(key), sql_str(label), body_sql, sql_str(code)
                )
            )
        lines.append("INSERT INTO ana_case_dimension_text (case_id, dimension_key, dimension_label, body)")
        lines.append("\nUNION ALL\n".join(selects) + ";")
        lines.append("")

    out_path.write_text("\n".join(lines), encoding="utf-8")
    print(f"Wrote {out_path} ({out_path.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
