"""Render verified acquisition actions without data access.

Inputs are a stable planting ID and the presentation registry entry assembled by
the source adapter.  Full source procedures stay in the shared detail dialog.
"""

from html import escape


class _AcquisitionMarkup(str):
    """HTML text with its separately supplied acquisition sort text."""


def notes(entry):
    """Return exact, nonempty inline notes once, in their declared order."""
    return list(dict.fromkeys(note for note in entry["inlineNotes"] if note))


def text(entry):
    """Plain text for the corresponding Markdown cell and explicit sort value."""
    return " ".join([entry["summary"], *notes(entry)])


def cell(seed, entry):
    """Keep one source action; complete notes belong to its shared dialog."""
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
    # Search and sorting continue to consume explicit source notes even though
    # the table itself shows only the action that opens their complete details.
    markup.sort_text = "  ".join([entry["summary"], *lines]).strip()
    return markup
