"""共用 Content Patcher 原生标记的文本替换。"""

import re


def expand_mod_id(text, mod_id):
    return re.sub(r"\{\{modid\}\}", lambda _: mod_id, str(text), flags=re.I)
