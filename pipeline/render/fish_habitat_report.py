"""根据现有栖息地展示资料生成 PC Markdown 报告。"""


def markdown(rows):
    lines = [
        "",
        "## 鱼类季节、时间与地点",
        "",
        "按普通鱼饵列出常规获取方式；同一地点的不同规则分别列出。"
        "季节与时间必须对应同一行查看。",
    ]
    for r in rows:
        lines += [
            "",
            "### " + r["name"] + "（" + r["pack"] + "）",
            "",
            "| 地点 | 季节 | 时间 | 天气 | 方式 | 附加条件 |",
            "|---|---|---|---|---|---|",
        ]
        for h in r["habitats"]:
            if h["magic"]:
                continue
            lines += [
                "| "
                + " | ".join(
                    str(h[k]).replace("|", "／")
                    for k in [
                        "location",
                        "season",
                        "time",
                        "weather",
                        "method",
                        "notes",
                    ]
                )
                + " |"
            ]
    return "\n".join(lines)
