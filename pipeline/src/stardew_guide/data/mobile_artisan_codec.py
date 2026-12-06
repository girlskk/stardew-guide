"""读写手机工匠标准资料中的文件内复合身份表。"""

import json
from pathlib import Path

_PROFILES = ("vanilla", "modded")


def _map_profile(profile, identity):
    items = [
        dict(
            item,
            branchIds=[identity(value) for value in item["branchIds"]],
            variantIds=[identity(value) for value in item["variantIds"]],
        )
        for item in profile["items"]
    ]
    variants = [
        dict(
            variant,
            id=identity(variant["id"]),
            groupId=identity(variant["groupId"]),
            sourceCaseIds=[identity(value) for value in variant["sourceCaseIds"]],
        )
        for variant in profile["variants"]
    ]
    branches = []
    for branch in profile["branches"]:
        branch_id = identity(branch["id"])
        cases = [
            dict(
                case,
                id=identity(case["id"]),
                groupId=identity(case["groupId"]),
                variantIds=[identity(value) for value in case["variantIds"]],
            )
            for case in branch["cases"]
        ]
        branches.append(dict(branch, id=branch_id, cases=cases))
    return dict(profile, items=items, variants=variants, branches=branches)


def pack_artisan_data(data):
    """按现役详情编码顺序，将稳定复合身份映射为文件内整数。"""
    identities = []
    offsets = {}

    def remember(identity):
        if identity not in offsets:
            offsets[identity] = len(identities)
            identities.append(identity)
        return offsets[identity]

    profiles = data["profiles"]
    return dict(
        identities=identities,
        profiles={name: _map_profile(profiles[name], remember) for name in _PROFILES},
    )


def unpack_artisan_data(data):
    """检查文件内引用并还原领域使用的稳定复合身份。"""
    if not isinstance(data, dict) or data.keys() != {"identities", "profiles"}:
        raise ValueError("Expected an artisan identity table and profiles")
    identities = data["identities"]
    if (
        not isinstance(identities, list)
        or any(not isinstance(identity, str) or not identity for identity in identities)
        or len(set(identities)) != len(identities)
    ):
        raise ValueError("Expected distinct artisan identities")
    profiles = data["profiles"]
    if (
        not isinstance(profiles, dict)
        or profiles.keys() != set(_PROFILES)
        or any(not isinstance(profile, dict) for profile in profiles.values())
    ):
        raise ValueError("Expected vanilla and modded artisan profiles")

    def restore(index):
        if type(index) is not int or not 0 <= index < len(identities):
            raise ValueError(f"Invalid artisan identity index: {index!r}")
        return identities[index]

    return dict(
        profiles={name: _map_profile(profiles[name], restore) for name in _PROFILES}
    )


def read_artisan_data(path):
    """读取当前标准文件并返回已还原的工匠事实。"""
    data = json.loads(Path(path).read_text("utf-8-sig"))
    return unpack_artisan_data(data)
