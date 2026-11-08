# 轻量实体描述契约2

> 类型：架构合同；适用：PC 手册及其公共数据与呈现；独立手机范围以手机合同为准；状态：现役。

descriptor2 提供只读轻量描述，供综合图鉴及公共实体入口使用。ready 的非空 brief 和 acquisition.summary 分别表达自身短说明与取得／出现／进入／学习摘要；item.description 保留完整原文。各 owner 从显式事实生成，items 按明确 owner 优先级合并；不从 DOM、中文名或整页文字推业务。当前字段如下；原设计与执行分别由历史计划和 review 保留，不据本页推定新实体已实现。

## 输入、输出与所有权

各领域application公开describe(reference)，接受显式原生物品或已登记实体引用，返回schemaVersion:2的ready描述，未匹配返回{schemaVersion:2,status:'unavailable'}。本接口不依赖页面行、列、搜索、页码、收益规划、DOM或存储，不调用完整itemFacet。现役itemFacet复用描述的item，完整变体、食用、价格与正文仍由原owner负责；选中实例可以覆盖自身展示name／description，不能改变native identity或owner。

ready结构为：

```text
{
 schemaVersion: 2, status: 'ready', owner: string,
 nativeReference: {kind:string,id:string},
 item: {id:string,name:string,description:string,contentPack:string,sourceLabel:string},
 brief: string,
 detailReference: 当前严格Reference | null,
 classification: {primaryId:string|null,tagIds:string[],roleIds:string[],nativeType:string|null,
                  nativeCategory:integer|null,ruleId:string},
 acquisition: {semantic:'acquire'|'appear'|'enter'|'learn'|'not-applicable',
               methodIds:string[],factsStatus:'positive'|'unrecorded'|'not-applicable',
               coverage:'known'|'partial'|'unknown'|'not-assessed',summary:string},
 coreFacts:'basic'|'domain'|'unassessed', evidenceSelectors:string[]
}
```

所有ID、状态、类型、分类和证据选择器均无单位。description为空字符串表示owner当前没有原文说明，不能从空字段认定实体没有正文；brief为owner根据当前显式事实生成的非空短简介，最多160个UTF16单位，acquisition.summary为非空获取／出现短说明，最多500单位。完整description保留原文，不从长正文或DOM截取片段作为业务事实。nativeType／nativeCategory仅保存原生字段，未知为null；不是玩家分类显示名。detailReference允许null表示公共入口尚缺，不能造假引用。item.contentPack为明确稳定归属ID，同一nativeReference跨owner归属冲突严格失败，显示标签不参与身份。

nativeReference.kind为item／plant／animal／building／fishing-site／combat-monster／combat-location／combat-operation／combat-skill／profession等本批明确登记类型；物品id始终qualified。工艺、区域或早收规则无独立游戏ID时只用已有明确规则复合身份。证据路径只是维护归因，不作实体身份或业务解析输入。

acquisition.methodIds按owner真实正向事实提供，当前方法为planting／animal／fishing／pond／purchase／crafting／machine／drop／reward／forage／event／collection／incubation／spawn／level／other。方法数组空时为unrecorded或not-applicable，不能解释成游戏中无法取得；known只表示已有核实途径，不保证穷尽渠道。partial不能因已有配方而升级，not-assessed也不冒充unknown。semantic区别取得、出现、进入、学习及不适用；summary复用动物明确获取、技能解锁及地点进入说明，怪物出现按统一monsterIds／choices关联，Shadow Guy等真实未知仍保留。摘要不复制全量捕获、掉落或机器表，不从中文章节／费用／说明猜来源。

metadataOwnerOrder(nativeReference)／preferredItem([{owner,item}],nativeReference)统一投影权威名称与原文。O按cooking优先、生产BC按processing优先、其他物品按combat优先；相关实体按所属owner，linked plant／building仍使用自身原生身份。组合不依赖到达顺序、不按中文或非空文本挑名称，selected真实口味名称继续由同一owner提供。brief使用同一权威owner；获取summary合并已知正向owner的短说明，原方法ID和覆盖状态独立合并。

profession原生ID为字符串0—29，skill关联采用明确nativeSkillId整数0—4（耕种0、钓鱼1、采集2、采矿3、战斗4），来源为同版本Farmer.GetUnmodifiedSkillLevel；技能记录提供nativeSkillSourceRef，不由显示名反查。该静态事实不改变conditions快照1或领域偏好。纯职业model复用全部合法5／10级分支和现役效果，公共查询不写选择，职业面板资料按钮与选择控件独立；关闭按原触发上下文回焦点，停用／切页不能复活。

公共items/descriptor.js只校验、分类和合并显式描述。玩家分类使用稳定primaryId及tagIds；按原生Category／明确Type／领域角色判定，规则ID记录判据。Fish Type不单独证明鱼类；同物品的多用途由tagIds保留。对未建分类的原始数据明确保留普通物品／未分类，不能按名称或Litter标签擅自排除玩家实体。

工厂make还接受roles:string[]及nativeType／nativeCategory事实，统一形成classification；roleIds原样规范化保存owner明确角色，tagIds包含派生分类，两者不得混用。校验／合并只从roleIds重建规则，防止把由原生类别派生的fish标签反当成owner鱼类角色。Category=-102为书籍；料理owner明确饮品角色可以覆盖Joja可乐的原生垃圾类别作为玩家主分类，但保留其原生-20值；果酒等Category=-26仍归工匠物品并保留饮品标签。分类不是改写游戏原生类别。

作物现役获取registry直接新增methodIds:string[]、coverage枚举，均无单位、不接受null；由实际offers和原有特殊获取分支产出，不读说明或source路径推方法，不用seedPurchaseAvailable规划标志判购买。仅能由混合种子长出作物而未证实独立种子取得的分支，种苗方法为空并为not-assessed。现役methods.fertilizers每条新增item:{id,name,description,contentPack}|null，none为null，其余三项为原生O物品；boost保留原始比例值，显示百分比不改计算。

## 身份、详情目标与行政策

普通物品身份如item/(BC)13与详情processing-device/13分别登记。加工owner仅对显式machine记录证明该映射；building/Mill的现役目标为processing-device/Mill，绝不创建(BC)Mill。公共服务遇到普通BC时按需取加工describe，再走既有实体分派；非生产BC不映射。仅缺省或显式quality0／preserve null可映射，任何variantId、非零quality、非null preserve都保持原明确请求并返回未收录，不静默丢条件。现役processing-device只接受raw device.id，不保留qualified related别名。

现役物品模型resolveReference(input,descriptor)只对严格匹配的native identity应用已证detailReference；视图采用成功查询的canonical result.reference记录内部历史，原始origin触发引用仍用于回焦点。迟到、取消、切环境和停用不得复活详情。

维护台账保存证据entities全集并另记rowPolicy=main／linked-fact／internal／unresolved及canonicalEntityKey。物品一qualified ID一主候选；种苗／收获物各自保留，植物定义linked-fact不再额外复制为同名植物主行。早收仅规则，全部原生产物保留。此政策不把当前已收录范围冒充全游戏全集；20类目标unknown和无公共桥接的实体继续明确记录。

## 维护验证

维护工具只消费当前接受模型及同批生产describe，通过一次Node桥读取明确数据槽，不解析HTML业务文字，不把完整facet遍历当摘要服务。台账不得反向成为产品输入。独立验证分别核对原生集合、描述证据、分类、目标引用、获取方法与状态，不用生产输出自证；当前详情可打开、核心资料充分和获取资料完整分别记账。
## 原生归属与种植身份

对象创建归属在证据／数据适配层统一生产，输入为原生对象 ID、当前作者声明和明确创建归属证据，作物、料理等适配共享结果。缺证据明确未知，禁止各域按名称或前缀猜测。完整原生对象集合跨生产者一致性与公共 descriptor 一致性分别检查。

植物 describe 直接消费当前 views.plants[id].kindLabel 与 seedItem.name 组成 brief，必要类型缺失失败，不掩盖 undefined。独立检查从原始事实按原生 ID 核对，不能仅比较同一 descriptor 输出。派生种植身份只按 nativeSeedId 与明确 harvestRuleId 解释：normal／early-harvest，后者当前只绑定原生 Cornucopia_MungBeans 并核对真实扩展。字段版本和页面输入见[作物合同](crop-state.md#页面模型与最小事实)。

