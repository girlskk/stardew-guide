"""Pure provenance summary for independently checked processing rules."""


def summary(data, evidence):
    return {
        "profile": data.get("profile"),
        "sourceId": evidence.get("sourceId"),
        "routes": sum(len(routes) for routes in data["routes"].values()),
        "limits": "Only explicitly modeled recipes; no exhaustive gameplay testing claim.",
    }
