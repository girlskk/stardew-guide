"""按原生身份建立手机实体详情关联及其内容包适用范围。"""


def item_link(kind, item):
    dependencies = set(item.get("requires", ())) | {item["contentPack"]}
    return dict(kind=kind, id=item["id"], requires=sorted(dependencies - {"V"}))


def object_catalogue_links(profiles, profile):
    result = {}
    for domain, field, kind in (
        ("catalogue", "fish", "fish"),
        ("crops", "crops", "crop"),
        ("animals", "products", "animal-product"),
        ("forage", "items", "forage"),
        ("artisan", "items", "artisan"),
        ("plants", "items", "plant-item"),
    ):
        for item in profiles[domain][profile][field]:
            qid = item["id"] if item["id"].startswith("(") else "(O)" + item["id"]
            if not qid.startswith("(O)") or qid in result:
                continue
            result[qid] = item_link(kind, item)
    return result


def scoped_monster_link(links, item, kind, paths):
    qid = "(O)" + item["id"]
    link = links.get(qid)
    if not link or link["kind"] != kind:
        return
    routes = [set(link["requires"]) | (set(path) - {"V"}) for path in paths]
    common = set.intersection(*routes) if routes else None
    # 仅当单个依赖集合确实构成一条路线时，才可单独使用。
    if common in routes:
        link["requires"] = sorted(common)
    else:
        del links[qid]


def monster_links(profiles):
    links = object_catalogue_links(profiles, "modded")
    for domain, field, kind in (
        ("equipment", "items", "equipment"),
        ("cooking", "items", "cooking"),
        ("devices", "devices", "device"),
    ):
        for item in profiles[domain]["modded"][field]:
            links.setdefault(item["id"], item_link(kind, item))
    for crop in profiles["crops"]["modded"]["crops"]:
        scoped_monster_link(
            links,
            crop,
            "crop",
            ((p["seed"]["contentPack"],) for p in crop["plantings"]),
        )
        for planting in crop["plantings"]:
            seed = planting["seed"]
            links.setdefault("(O)" + seed["id"], item_link("seed", seed))
    for item in profiles["forage"]["modded"]["items"]:
        scoped_monster_link(
            links,
            item,
            "forage",
            (source["contentPacks"] for source in item["sources"]),
        )
    return links


def link_animal_product_references(artisan, products):
    """更新已收录畜产品的详情类型并沿用工匠图标。"""
    identities = {item["id"] for item in products}
    for reference in artisan["references"]:
        if reference["id"] in identities:
            reference["detailKind"] = "animal-product"
