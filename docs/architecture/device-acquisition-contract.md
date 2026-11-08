# 生产设备的制作与获取

> 类型：架构合同；适用：PC 手册及其公共数据与呈现；独立手机范围以手机合同为准；状态：现役。

本合同属于证据／数据适配和加工页面模型，消费者为设备图鉴、明确设备获取专题与公共 `processing-device` 实体详情。设备事实直接采用 `processing-equipment-data` schema4；不读取schema1或保留旧字段别名。加工偏好schema8不变。

2026-11-04现有实体准备收口核实8配方学习及碎木机价格。registry内部recipeUnlocks按原生recipe key提供明确kind／label／sourceRefs，最终仍为schema4现有recipes.unlock字段并保留原native值；事件／房屋升级／订单邮件／精通／岛屿奖励通过同版本原生脚本和IL验证。碎木机Carpenter两条nativePrice=-1由GetBasePrice→Object.salePrice的原生500×2解释为1000g，供货条件与Kent25三花蛋兑换保持。已有渠道已解释不承诺穷尽未来版本。公共详情不显示无决策意义的known状态占位；当前原生配方ID已全部解释的crafting频道、无额外条件的已展示建造频道不重复正文，购买配方由真实报价行承担，真实额外规则／partial不隐藏。执行见[本批review](../review/entity-readiness-2026-11-04.md)。

## 身份、输入与边界

设备采用原生大型工艺品ID，磨坊采用原生建筑ID `Mill`。来源为当前1.6.15完整资产及同版本必要语义摘录，不升级快照；Mod补丁以原生ID关联。原生商店未限定类型的ID，仅在已明确定位的同一大型工艺品目录中规范为`(BC)`引用，不把普通对象的同数字ID当设备。中文只显示与搜索。

数据适配读取来源和校验，页面模型消费完整显式事实，不依赖偏好或DOM。公共实体的`item.contentPack`为设备稳定归属ID；显示标签由页面目录映射，不充当归属身份。

## 唯一当前字段

- `craftingStatus: 'recipe'|'construction'|'not-craftable'`：分别表示有普通制作配方、原生建筑建造、当前完整普通制作配方资产没有此设备。`recipeStatus`退出。普通配方存在与学习方式是否已知是两件事。
- `acquisition.coverage: 'known'|'partial'|'unknown'`：known为至少一条完整可说明的已证渠道且无已识别未说明部分；partial为已有真实渠道但仍有已识别未说明的条件／渠道；unknown为未证实任何真实渠道。它不声称穷尽所有未支持Mod或所有未来版本。
- `acquisition.summary/detail:string`与`sourceRefs:string[]`继续提供紧凑玩家说明及准确证据。未知占位只显示一次；实体基础区不再重复获取摘要。
- `acquisition.channels:object[]`：每条包含稳定`id`、`kind`、`label`、`conditionText`、`locationId:string|null`、`movable:boolean|null`、`cost:object|null`、`sourceRefs:string[]`。kind为`crafting/construction/purchase/quest-mail/event-reward/location-fixture/interaction/replacement`；id由原生来源和明确规则组成。地点附属实例与同ID普通物品分别说明；未知可移动性用null，不把基础Fragility等同已放实例属性。领取、首次奖励及遗失补领分别为独立渠道。原生条件ID写入`conditions:string[]`，不能由显示文字反推。
- `offers[].cost: {currencyId:int,amount:number|null,itemId:string|null,itemLabel:string|null}`：currencyId直接来自原生商店Currency；有兑换物时amount为TradeItemAmount、itemId为qualified对象ID、itemLabel为该ID已定位名称；否则amount为已证实际币价。0为金币、2为齐币、4为齐钻，未知币价为null。旧`priceG/nativePriceG`退出，原始报价保留为`nativePrice`。`shopId/id/recipe/stock/condition/sourceRefs`继续采用真实原生值。

花费单位由cost自身决定，不将齐币、齐钻或兑换材料写成g；建筑`construction.priceG`仍为金币。商店查询生成的遗失物库存须有明确资格语义证据，不能把所有设备都接入补购。未带前缀的商店ID只与已定位设备的原生ID精确匹配。

固定商店渠道另提供`shopId/offerId:string`原生引用，两个字段同时提供；设备完整详情由同一offer展示一次费用／条件，渠道仍保留给独立获取专题消费。它不按标题或渠道id字符串解析镜像来源。

280首次领取的`conditions`使用`host-mail-received:Farm_Eternal`和`host-mail-not-received:GotPerfectionStatue`，明确标记所属主机。这是同版本方法证据的描述性条件身份，不是可执行GSQ；首次领取记录由主机保存，联机全农场共享一次。遗失补购继续使用独立渠道及其已证资格／缺额条件。

## 呈现与验证

设备图鉴和公共设备详情消费同一应用生成的制作状态、获取覆盖、渠道及费用文字。完整配方材料、条件配方、商品条目和真实渠道保留，摘要不重复铺开。无普通配方明确写“无普通制作配方”；unknown不是“不可获得”。公共获取section仅按明确coverage标known／unknown；partial仍展示已知渠道并注明待核实部分。

定点验证覆盖六个原版设备117／128／246／127／160／280、Mod珠宝雕像原生ID、101建筑实例、265成品／264配方各20齐钻、珠宝雕像12000齐币、同数字普通对象不误关联、未知价格与未知实例移动、共同公开详情和设备图鉴状态一致。构建、实际浏览器与覆盖台账由本批统一集成验收负责。
