# -*- coding: utf-8 -*-
"""Replace chapter 5 body in 初稿_需求分析.docx with migration-island-survey thesis text."""
from __future__ import annotations

import re
import shutil
import sys
from pathlib import Path

from docx import Document
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.text.paragraph import Paragraph

REPO = Path(__file__).resolve().parents[1]
TEXT_PATH = REPO / "初稿_第5章_系统编码与实现_改写稿.txt"
# 默认处理仓库内副本，避免 D:\ 原稿被 Word 占用导致 PermissionError
DEFAULT_SRC = REPO / "_thesis_source.docx"
DEFAULT_OUT = REPO / "初稿_需求分析_第5章已替换.docx"
ORIGINAL_DOC = Path(r"D:\bigfinal\初稿_需求分析.docx")


def _block_text(el) -> str:
    texts: list[str] = []
    for t in el.iter(qn("w:t")):
        if t.text:
            texts.append(t.text)
    return "".join(texts).strip()


def _is_chapter5_start(text: str) -> bool:
    t = text.strip()
    if not t:
        return False
    if re.match(r"^第5章", t):
        return True
    if t == "系统编码与实现" or t.startswith("系统编码与实现\n"):
        return True
    if "第5章" in t and "系统编码" in t:
        return True
    return False


def _is_chapter6_start(text: str) -> bool:
    t = text.strip()
    if not t:
        return False
    if re.match(r"^第6章", t):
        return True
    if t == "系统测试" or t.startswith("系统测试\n"):
        return True
    if "第6章" in t and "系统测试" in t:
        return True
    return False


def find_chapter5_range(doc: Document) -> tuple[int, int] | None:
    body = doc.element.body
    children = list(body)
    start_i: int | None = None
    end_i: int | None = None

    for i, child in enumerate(children):
        tag = child.tag.split("}")[-1]
        if tag != "p":
            continue
        text = _block_text(child)
        if start_i is None and _is_chapter5_start(text):
            start_i = i
            continue
        if start_i is not None and end_i is None and _is_chapter6_start(text):
            end_i = i
            break

    if start_i is None or end_i is None:
        return None
    return start_i, end_i


def prev_paragraph_element(children: list, idx: int):
    j = idx - 1
    while j >= 0:
        if children[j].tag.split("}")[-1] == "p":
            return children[j]
        j -= 1
    return None


def delete_body_elements(body, indices: list[int]) -> None:
    ch = list(body)
    for i in sorted(indices, reverse=True):
        ch[i].getparent().remove(ch[i])


def paragraph_style_for_line(line: str) -> str | None:
    s = line.strip()
    if re.match(r"^第5章", s):
        return "Heading 1"
    if re.match(r"^5\.\d+", s):
        return "Heading 2"
    return None


def load_blocks() -> list[str]:
    raw = TEXT_PATH.read_text(encoding="utf-8")
    lines = [ln.rstrip() for ln in raw.splitlines()]
    blocks: list[str] = []
    buf: list[str] = []
    for ln in lines:
        if ln.strip() == "":
            if buf:
                blocks.append("\n".join(buf))
                buf = []
            continue
        buf.append(ln)
    if buf:
        blocks.append("\n".join(buf))
    return blocks


def insert_blocks_after(doc: Document, anchor_p_el, blocks: list[str]) -> None:
    cursor = anchor_p_el
    for block in blocks:
        style = paragraph_style_for_line(block)
        new_p = OxmlElement("w:p")
        cursor.addnext(new_p)
        cursor = new_p
        para = Paragraph(new_p, doc)
        if style:
            try:
                para.style = style
            except (ValueError, KeyError):
                para.style = "Normal"
        else:
            para.style = "Normal"
        parts = block.split("\n")
        for j, part in enumerate(parts):
            if j:
                para.add_run().add_break()
            para.add_run(part)


def main() -> int:
    src = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_SRC
    out = Path(sys.argv[2]) if len(sys.argv) > 2 else DEFAULT_OUT

    if not src.is_file():
        print("ERROR: source docx not found:", src, file=sys.stderr)
        print("Hint: copy thesis to", DEFAULT_SRC, "or pass path as argv[1]", file=sys.stderr)
        return 1
    if not TEXT_PATH.is_file():
        print("ERROR: rewrite text not found:", TEXT_PATH, file=sys.stderr)
        return 1

    shutil.copy2(src, out.with_suffix(".prereplace.docx"))
    print("Backup (pre-replace):", out.with_suffix(".prereplace.docx"))

    doc = Document(str(src))
    body = doc.element.body
    children = list(body)
    rng = find_chapter5_range(doc)
    if rng is None:
        print("ERROR: could not find chapter 5 / 6 boundaries.", file=sys.stderr)
        for i, child in enumerate(children):
            if child.tag.split("}")[-1] != "p":
                continue
            t = _block_text(child).replace("\n", " ")[:120]
            if t:
                print(i, repr(t), file=sys.stderr)
        return 2

    start_i, end_i = rng
    anchor = prev_paragraph_element(children, start_i)
    if anchor is None:
        print("ERROR: no paragraph before chapter 5 to anchor insert.", file=sys.stderr)
        return 3

    to_remove = list(range(start_i, end_i))
    delete_body_elements(body, to_remove)
    blocks = load_blocks()
    insert_blocks_after(doc, anchor, blocks)
    doc.save(str(out))
    print("OK: removed", len(to_remove), "body blocks; inserted", len(blocks), "paragraphs.")
    print("Saved:", out)
    if out.resolve() != ORIGINAL_DOC.resolve() and ORIGINAL_DOC.is_file():
        print("Note: 未覆盖原路径", ORIGINAL_DOC, "；关闭 Word 后可自行用本输出文件替换原稿。", sep="")
    return 0


if __name__ == "__main__":
    sys.exit(main())
