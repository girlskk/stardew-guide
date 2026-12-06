"""投影共用原生定义和明确的内容修改。

数据层接收来源文档和明确的内容选择，输出新的定义。
通过映射键和记录 ID 定位变动。
数组位置、显示标签、日期、环境变量和用户设置均不作为输入。
"""

from __future__ import annotations

from copy import deepcopy


def apply_change(base, change):
    if not isinstance(change, dict):
        raise ValueError("Public definition change must be an object")
    kind = change.get("kind")
    if kind == "value":
        return deepcopy(change["value"])
    if kind == "fields":
        if not isinstance(base, dict):
            raise ValueError("Public field changes require an object")
        result = deepcopy(base)
        for key in change["remove"]:
            if key not in result:
                raise ValueError("Unknown removed public field: " + key)
            del result[key]
        for key, value in change["add"].items():
            if key in result:
                raise ValueError("Duplicate added public field: " + key)
            result[key] = deepcopy(value)
        for key, value in change["change"].items():
            if key not in result:
                raise ValueError("Unknown modified public field: " + key)
            result[key] = apply_change(result[key], value)
        return result
    if kind == "records":
        if not isinstance(base, list) or any(
            not isinstance(row, dict)
            or not isinstance(row.get("id"), str)
            or not row["id"]
            for row in base
        ):
            raise ValueError("Public record changes require native IDs")
        original = {row["id"]: row for row in base}
        if len(original) != len(base):
            raise ValueError("Duplicate public native record ID")
        order = change["order"]
        if not isinstance(order, list) or any(
            not isinstance(identity, str) or not identity for identity in order
        ):
            raise ValueError("Public record order requires native IDs")
        if len(order) != len(set(order)):
            raise ValueError("Duplicate public native record order")
        records = {
            key: deepcopy(value)
            for key, value in original.items()
            if key not in change["remove"]
        }
        if set(change["remove"]) - set(original):
            raise ValueError("Unknown removed public record")
        for key, value in change["add"].items():
            if key in records or not isinstance(value, dict) or value.get("id") != key:
                raise ValueError("Invalid added public record: " + str(key))
            records[key] = deepcopy(value)
        for key, value in change["change"].items():
            if key not in records:
                raise ValueError("Unknown changed public record: " + str(key))
            records[key] = apply_change(records[key], value)
            if not isinstance(records[key], dict) or records[key].get("id") != key:
                raise ValueError("Public content change cannot replace native identity")
        if set(order) != set(records):
            raise ValueError("Incomplete public native record order")
        return [records[key] for key in order]
    raise ValueError("Unknown public definition change kind: " + str(kind))


def project_definitions(document, *, content):
    """生成现役原生游戏定义，可应用显式声明的内容编辑。"""
    if (
        type(content) is not bool
        or not isinstance(document, dict)
        or type(document.get("schemaVersion")) is not int
        or document.get("schemaVersion") != 2
        or document.get("packageId") != "public-data"
        or "game" not in document
        or "contentChanges" not in document
    ):
        raise ValueError("Current public native definition contract required")
    return (
        apply_change(document["game"], document["contentChanges"])
        if content
        else deepcopy(document["game"])
    )
