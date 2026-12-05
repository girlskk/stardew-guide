"""根据已核实的事实渲染获取方式操作。

输入为稳定的种植 ID 和来源适配器组装的展示注册表条目。
完整的获取步骤留在共用详情弹框中。
"""

from html import escape


class _AcquisitionMarkup(str):
    """带有独立获取方式排序文本的 HTML。"""


def notes(entry):
    """按声明顺序返回非空的内联说明，逐字保留并对完全相同的说明去重。"""
    return list(dict.fromkeys(note for note in entry["inlineNotes"] if note))


def text(entry):
    """为对应的 Markdown 单元格和明确的排序值提供纯文本。"""
    return " ".join([entry["summary"], *notes(entry)])


def cell(seed, entry):
    """保留一个获取方式操作，完整说明由共用弹框展示。"""
    button = (
        '<button type="button" class="plant-acquisition-link" data-seed="'
        + escape(seed, quote=True)
        + '" title="查看完整获取条件和种植说明">'
        + escape(entry["summary"])
        + "</button>"
    )
    lines = notes(entry)
    markup = _AcquisitionMarkup(
        '<div class="plant-acquisition-cell">' + button + "</div>"
    )
    # 表格只展示打开完整详情的操作，搜索与排序仍读取显式来源说明。
    markup.sort_text = "  ".join([entry["summary"], *lines]).strip()
    return markup
