"""Finite mobile seed acquisition adapter over current declared source inputs.

Layer: evidence/data adaptation. Normal export reads declared captured shops and
CP patches, then reuses existing shop matching/pricing and acquisition owners.
No PC model, save, installed game or formatted report participates. Gold quotes
are per seed at 100% margins; barter remains a native material amount. Coverage
is partial, and unresolved random prices stay None rather than a copied range.
"""
from __future__ import annotations

from pathlib import Path
import json
import re

from stardew_guide.data.content_ownership import CREATOR_PACKS
from stardew_guide.data.cooking_localization import shop_display_name, object_display_text
from stardew_guide.data.source_json import read_source_json
from stardew_guide.domain.crops.shop_prices import constant_condition, offer_price


def identity(*parts):
    return json.dumps(parts, ensure_ascii=False, separators=(',', ':'))


def declared_shop_dependencies(source_root):
    """Resolve native shop/entry claims from declared CP definitions, not IDs."""
    root = Path(source_root) / 'data_sources/2026-10-02'
    manifest = read_source_json(root / 'manifest.json')
    files = [name for name in manifest['files'] if name.startswith('mods/') and name.endswith('.json')]
    creators = {}
    for name in files:
        if name.endswith('/manifest.json'):
            value = read_source_json(root / name)
            if isinstance(value, dict) and isinstance(value.get('UniqueID'), str):
                creators[name.rsplit('/', 1)[0]] = value['UniqueID']
    shops, entries, refs, evidence = {}, {}, {}, {}
    for name in files:
        candidates = [(folder, uid) for folder, uid in creators.items() if name.startswith(folder + '/')]
        if not candidates:
            continue
        _, creator = max(candidates, key=lambda row: len(row[0]))
        pack = CREATOR_PACKS.get(creator.casefold())
        if not pack:
            continue
        refs[name] = pack
        refs['2026-10-02:' + name] = pack
        if '/i18n/' in name or name.endswith(('/manifest.json', '/config.json')):
            continue
        raw_text = (root / name).read_text('utf-8-sig')
        if 'Data/Shops' not in raw_text and 'Data\\\\Shops' not in raw_text:
            continue
        document = read_source_json(root / name)
        if not isinstance(document, dict):
            continue
        for patch in document.get('Changes', []):
            if not isinstance(patch, dict) or str(patch.get('Target', '')).replace('\\', '/') != 'Data/Shops':
                continue
            target = patch.get('TargetField') or []
            definitions = patch.get('Entries') or {}
            if not isinstance(definitions, dict):
                continue
            normalize = lambda value: re.sub(r'\{\{modid\}\}', lambda _: creator, str(value), flags=re.I)
            reference = '2026-10-02:' + name
            if not target:
                for shop_id, definition in definitions.items():
                    shop_id = normalize(shop_id)
                    if not isinstance(definition, dict):
                        continue
                    shops.setdefault(shop_id, set()).add(pack)
                    evidence.setdefault(('shop', shop_id), []).append(reference)
                    for row in definition.get('Items') or []:
                        if isinstance(row, dict) and row.get('Id'):
                            rule = normalize(row['Id'])
                            entries.setdefault((shop_id, rule), set()).add(pack)
                            evidence.setdefault(('entry', shop_id, rule), []).append(reference)
            elif len(target) == 1:
                # CP can replace the whole native shop record through its
                # fields; SVE's Joja Items and price modifiers use this form.
                shop_id = normalize(target[0])
                shops.setdefault(shop_id, set()).add(pack)
                evidence.setdefault(('shop', shop_id), []).append(reference)
                for row in definitions.get('Items') or []:
                    if isinstance(row, dict) and row.get('Id'):
                        rule = normalize(row['Id'])
                        entries.setdefault((shop_id, rule), set()).add(pack)
                        evidence.setdefault(('entry', shop_id, rule), []).append(reference)
            elif len(target) == 2 and target[1] == 'Items':
                for rule, definition in definitions.items():
                    if isinstance(definition, dict):
                        shop_id, rule = normalize(target[0]), normalize(definition.get('Id') or rule)
                        entries.setdefault((shop_id, rule), set()).add(pack)
                        evidence.setdefault(('entry', shop_id, rule), []).append(reference)
    return shops, entries, refs, evidence


def readable_conditions(query):
    """Describe explicit native terms; unsupported terms stay a visible gap."""
    if not query or constant_condition(query) is True:
        return []
    seasons = {'spring': '春季', 'summer': '夏季', 'fall': '秋季', 'winter': '冬季'}
    notes = []
    unknown = False
    for term in re.split(r',(?=(?:[^\"]*\"[^\"]*\")*[^\"]*$)', query):
        words = term.strip().split()
        if not words:
            continue
        if words[0] == 'SEASON' and all(word.lower() in seasons for word in words[1:]):
            notes.append('出售季节：' + '、'.join(seasons[word.lower()] for word in words[1:]))
        elif words[0] == 'YEAR' and len(words) in (2, 3) and all(word.isdigit() for word in words[1:]):
            notes.append('第' + words[1] + ('年起' if len(words) == 2 else '至' + words[2] + '年'))
        elif words[0] in ('RANDOM', 'SYNCED_RANDOM'):
            notes.append('随机库存，不保证每次到访有货。')
        elif term.strip() in ('PLAYER_HAS_SEEN_EVENT Any 502261', '!PLAYER_HAS_SEEN_EVENT Any 502261'):
            notes.append('Joja仓库竣工剧情（事件502261）' + ('前' if words[0].startswith('!') else '后') + '购买。')
        elif term.strip() in (
                'IS_PASSIVE_FESTIVAL_TODAY FlashShifter.StardewValleyExpandedCP_JojaDay',
                '!IS_PASSIVE_FESTIVAL_TODAY FlashShifter.StardewValleyExpandedCP_JojaDay'):
            notes.append(('非' if words[0].startswith('!') else '仅') + 'Joja日购买。')
        else:
            unknown = True
    if unknown:
        notes.append('另有解锁或购买条件，当前资料未完整收录。')
    return list(dict.fromkeys(notes))


def _label(objects, native, localizer):
    obj = objects.get(native)
    return (object_display_text('(O)' + native, localizer.resolve(obj.get('DisplayName') or obj['Name']))
            if obj else '兑换材料名称待补充')


def price_for_route(base, entry, shop, condition):
    """Resolve only modifier facts guaranteed by this native purchase route.

    Exact top-level conjunctions can prove a price query or its negation.
    Other conditions remain unknown; no current player state is inferred and
    no price arithmetic is duplicated from the shared price owner.
    """
    terms = {term.strip() for term in re.split(r',(?=(?:[^\"]*\"[^\"]*\")*[^\"]*$)', condition or '')}
    included = []
    layers = []
    for modifiers in (entry.get('PriceModifiers'),
                      None if entry.get('IgnoreShopPriceModifiers') else shop.get('PriceModifiers')):
        active = []
        for modifier in modifiers or []:
            query = modifier.get('Condition')
            if constant_condition(query) is not None:
                active.append(modifier)
            elif query in terms:
                included.append(query)
                active.append(modifier)
            elif (query[1:] if query.startswith('!') else '!' + query) not in terms:
                return None
        layers.append(active)
    return offer_price(base, {**entry, 'PriceModifiers': layers[0]},
                       {**shop, 'PriceModifiers': layers[1]}, tuple(included))


def project_offers(seed, found, *, objects, shops, vanilla_shops, localizer, owners,
                   claims, profile, shop_labels=None):
    """Project existing parsed offers, preserving original route dependencies."""
    shop_claims, entry_claims, _, claim_refs = claims
    result = []
    source_prefix = '2026-10-02:' + ('vanilla/' if profile == 'vanilla' else 'runtime/')
    for offer in found:
        shop_id, rule = offer['shopId'], str(offer['rule'])
        shop = shops[shop_id]
        source_rows = [row for row in shop['Items'] if str(row.get('Id')) == rule]
        if len(source_rows) != 1:
            raise ValueError('Seed shop rule must have one native identity: ' + shop_id + '/' + rule)
        raw = source_rows[0]
        vanilla_shop = vanilla_shops.get(shop_id, {})
        vanilla_rule = any(str(row.get('Id')) == rule for row in vanilla_shop.get('Items') or [])
        dependencies = {'V', owners[seed]}
        if not vanilla_shop:
            dependencies.update(shop_claims.get(shop_id, ()))
        elif shop.get('PriceModifiers') != vanilla_shop.get('PriceModifiers'):
            dependencies.update(shop_claims.get(shop_id, ()))
        if not vanilla_rule:
            dependencies.update(entry_claims.get((shop_id, rule), ()))
            if not shop_claims.get(shop_id) and not entry_claims.get((shop_id, rule)):
                # Unknown creation cannot become an always-on vanilla route.
                continue
        try:
            label, label_refs = shop_display_name(shop_id, shop, localizer,
                localizer.strings.get('Strings/NPCNames', {}))
        except (ValueError, KeyError):
            label, label_refs = (shop_labels or {}).get(shop_id, '商店名称待补充'), []
        if shop_id == 'FlashShifter.StardewValleyExpandedCP_YellowJunimoVendor':
            # The same native shop is verified and named by the existing
            # finite Ancient Seeds acquisition owner.
            label = '祝尼魔森林 · 黄色祝尼魔商店'
        conditions = readable_conditions(offer['condition'])
        if offer['festival']:
            conditions.append('仅对应节庆开放期间购买。')
        if offer['limited']:
            conditions.append('限量或随机供应，不能按无限购种规划。')
        trade = None
        if offer['trade']:
            native = str(raw['TradeItemId']).removeprefix('(O)')
            trade = dict(id=native, name=_label(objects, native, localizer), amount=raw.get('TradeItemAmount', 1))
            if native in owners:
                dependencies.add(owners[native])
        variants = [('reference', None if trade else offer['price'], conditions)]
        price_conditions = [modifier.get('Condition') for modifier in
            [*(raw.get('PriceModifiers') or []),
             *((shop.get('PriceModifiers') or []) if not raw.get('IgnoreShopPriceModifiers') else [])]
            if constant_condition(modifier.get('Condition')) is None]
        if not trade and offer['price'] is None and price_conditions:
            base = raw.get('Price', -1)
            if base is None or base < 0:
                base = objects[seed]['Price'] * (1 if raw.get('UseObjectDataPrice') else 2)
            price = price_for_route(base, raw, shop, offer['condition'])
            variants = [('reference', price, conditions)]
        if shop_id == 'Joja' and not trade and offer['price'] is None and price_conditions:
            modifiers = shop.get('PriceModifiers') or []
            # These are exact current native membership branches, not guessed
            # current player state. Both branches remain queryable.
            if (len(modifiers) == 1 and modifiers[0].get('Id') == 'NonMemberMarkup'
                    and modifiers[0].get('Condition') == '!PLAYER_HAS_MAIL Current JojaMember'):
                nonmember = offer_price(base, raw, shop, ('!PLAYER_HAS_MAIL Current JojaMember',))
                member_shop = {**shop, 'PriceModifiers': []}
                member = offer_price(base, raw, member_shop)
                variants = [('non-member', nonmember, [*conditions, '非Joja会员报价。']),
                            ('member', member, [*conditions, 'Joja会员报价。'])]
        for variant, price, notes in variants:
            if price is None and not trade:
                notes = [*notes, '该渠道价格尚未核实；不将随机报价视为固定价格。']
            result.append(dict(id=identity('seed-offer', shop_id, rule, seed, variant), shopId=shop_id,
                shop=label, kind='trade' if trade else 'gold', price=price,
                priceRange=None, trade=trade, conditions=list(dict.fromkeys(notes)),
                limited=offer['limited'], contentPacks=sorted(dependencies),
                sourceRefs=list(dict.fromkeys([source_prefix + 'Data_Shops.json#' + shop_id + '/' + rule,
                    *claim_refs.get(('shop', shop_id), ()), *claim_refs.get(('entry', shop_id, rule), ()),
                    *label_refs]))))
    return result


def load(source_root, profile, seed_ids, objects, owners, sources):
    """Read the same declared source snapshot and reuse finite source owners."""
    from stardew_guide.data.guide_context import asset, vanilla_asset
    from stardew_guide.data.planting_acquisition import offers, SHOP_NAMES
    from stardew_guide.data.processing_special_acquisition import special_acquisition as ordinary
    from stardew_guide.data.processing_mod_acquisition import special_acquisition as modded
    from stardew_guide.data.processing_cornucopia_acquisition import special_acquisition as cornucopia
    from stardew_guide.data.transition_acquisition import non_shop, SHOPS
    shops = asset('Data/Shops')
    vanilla_shops = vanilla_asset('Data/Shops')
    claims = declared_shop_dependencies(source_root) if profile != 'vanilla' else ({}, {}, {}, {})
    localizer = sources['localizer']
    data = dict(objects={native: {'name': _label(objects, native, localizer)} for native in objects})
    crops = asset('Data/Crops')
    result = {}
    for seed in seed_ids:
        parsed_offers = offers(seed, objects)
        projected = project_offers(seed, parsed_offers, objects=objects, shops=shops,
            vanilla_shops=vanilla_shops, localizer=localizer, owners=owners, claims=claims,
            profile=profile, shop_labels={**SHOP_NAMES, **SHOPS})
        plant = dict(seed=seed, nativeSeedId=seed, harvestRuleId='normal', kindId='crop',
                     item=str(crops[seed]['HarvestItemId']).removeprefix('(O)'))
        record = ordinary(plant, data) or modded(plant, data) or cornucopia(plant, data) or non_shop(plant, data)
        methods = []
        if record:
            dependencies = {owners[seed]}
            for reference in record['sources']:
                for path, owner in claims[2].items():
                    if reference.startswith(path):
                        dependencies.add(owner)
            methods.append(dict(id=identity('seed-method', seed, *record['methodIds']),
                label=record['summary'], notes=record['notes'], contentPacks=sorted(dependencies),
                sourceRefs=record['sources']))
        result[seed] = dict(coverage='partial' if projected or methods else 'unknown',
                            offers=projected, methods=methods)
    return result
