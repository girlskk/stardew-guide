"""为独立核验的加工规则汇总纯来源信息。"""


def summary(data, evidence):
    return {
        "profile": data.get("profile"),
        "sourceId": evidence.get("sourceId"),
        "routes": sum(len(routes) for routes in data["routes"].values()),
        "limits": "Only explicitly modeled recipes; no exhaustive gameplay testing claim.",
    }
