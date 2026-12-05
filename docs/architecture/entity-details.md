# 实体详情与明确场景

> 类型：架构合同；适用：PC 手册及其公共数据与呈现；独立手机范围以手机合同为准；状态：现役。

`web/pc/features/items/model.js` 校验公共物品与关联实体的 facet，轻量描述遵循[实体描述合同](entity-descriptor.md)。资料生产者和读取者同批切换，按字段结构校验。父子页面通过 `protocolVersion:1` 交换消息。各领域载荷见[领域合同索引](README.md#领域与公共合同索引)。公共详情只组合明确输入，不拥有领域计算或用户规划。局部条件见[详情试算](conditional-detail-controls.md)，自身内容与严格字段补充见[详情内容](entity-detail-completeness.md)，实现与接受阶段见[当前状态](../status.md)。

实体基础资料由原生身份、明确变体及当前有效内容范围决定，不由搜索、表格列、分页、排序、比较集合或其他页面的规划偏好决定。职业和事件可更新派生数值，不能裁掉其他合法资料。名称打开实体；来源、路线、重铸、养殖方案等明确动作打开各自专题。钓点使用 locationId／locationAreaId，原版职业使用原生 0—29 ID；两者复用公共弹窗历史。

物品详情不生产或展示“可用于制作哪些料理”的反向用途集合，不计算该用途专属缓存、表格或链接；此查询完整保留在料理模块的原料反查。料理成品自身的制作配方、学习、所需原料、食用和获取资料继续由详情提供。来源仍表示内容归属，获取／出现含义保持。

## 所有者与输入输出

- 作物应用的植物详情消费reference、全局conditions及局部preview，基础生长、产物和完整获取独立于作物偏好；只呈现所选肥料／农业学家组合的当前maturity，不铺互斥组合大表，不把当前设备最优结果作为植物事实。种苗与收获角色命中同一稳定planting ID时，保留原crop-seed-plant章节一次，取两角色事实并集：全部产物、数量／普通价、参考成本、成熟／复收、条件控件及去重备注。当前物品的种苗和收获名称为普通文本，其它产物仍用明确原生引用；已有获取摘要不再重复生成crop-seed-acquisition。不同种苗、normal／early规则和同名不同ID保持独立，不用显示名或数值去重。花源、陈酿规则的稳定复合身份继续保留。
- 动物应用提供animalDetail(animalId,{conditions})，读取完整有效动物及全部普通/豪华产物条件，不消费养殖结果行或表格列。物品详情按当前口味汇集全部合法品质，原料名称只进入公共物品视图，不恢复已退出的inputDetail专属接口或跨路线设备大表。具体路线和压蛋结果仍是明确场景。
- 作物、动物、料理、战斗与鱼类通过纯application公开物品facet；运行时GuideItemFacet.query(reference,conditions,preview)传递同一明确合同，适用领域显式消费局部preview。作物按产物ID关联全部有效种苗，蜂蜜保留真实花源变体；动物保留原料来源及同口味各品质价格；鱼类复用fishDetail／pondDetail的捕获、四品质及自身鱼塘事实，并由processingFacts保留鱼卵／成品真实风味身份。公共物品详情不生成已退出的跨路线生产／加工关系大表，完整加工查询仍归主模块。运行时的GuideItemFacet.query不激活页面、不提交偏好、不绘制隐藏视图。事实与计算仍归原领域，跨域物品组合不复制规则。
- 新增web/pc/features/items/model.js、view.js与client.js属于物品领域的资料组合/呈现与调用适配，接受显式facet及宿主注入的异步查询和关闭回调，不读取其他领域DOM或执行其他领域业务。本域client.js负责当前引用、消息、取消、返回与独立报告宿主适配，因消费本域模型/视图而不归shared；shared不反向依赖领域。shell准备当前环境已登记的planting/processing/animals/cooking/combat/fish六个provider并调用其公开接口，设备的权威目标与原生物品身份遵循[实体描述合同](entity-descriptor.md)。

## 当前物品引用与facet

引用为{id:string,variantId?:string,quality?:0|1|2|4,preserve?:string|null}，id为qualified native item ID；variantId为原生规则构成的现役变体ID，preserve为qualified (O)原生风味投入物身份，由各生产者从明确Object类型原始ID规范化。只读当前单一结构，不按名称猜测或双格式恢复。缺变体不解析显示名，合法候选由拥有该规则的领域给出。所有已提供的变体属性必须同时匹配；未收录的明确变体保留本体与合法候选，选中为空并提示，不暗选首项。

当前 facet 为{status:ready|unavailable,item:{id,name,description,contentPack,sourceLabel?},variants:[{id,label,flavorLabel,quality,preserve}],selectedVariantId:string|null,sections:[{id,title,paragraphs?:DetailCell[],facts?:[{label,value:DetailCell}],rows?:{columns:string[],columnKinds?:(text|number|enum)[],values:DetailCell[][]},links?:[{kind,id,label,reference?}],controls?:Control[]}],acquisitions?:Acquisition[],acquisitionNotes?:[{id,text}],acquisitionStatus?:known|unknown}。最终呈现 DetailCell 为 primitive 或严格 inline tokens；提供者 rows 内还允许明确 item-price，中间价格格在组合时正规化，详见[详情内容](entity-detail-completeness.md)。facts／paragraphs／获取三列不接受 item-price；不得提交旧costText／quantityText／conditionText公共获取形状。sections及候选有稳定ID；金额/概率/时间由原领域公开模型计算并提供语义单位或明确标签，组合层不复算。顶层controls直接拒绝，不以空数组或旧位置恢复；控件只由所属section.controls声明。item链接可带明确reference；其他链接只用已登记实体kind。无资料明确unavailable/待补充，不回退旧详情或读取旧产物。

已登记关联资料使用明确联合分支 `{kind:combat-monster|combat-location|combat-operation|combat-skill|animal|processing-device|fishing-site|profession,id:string}`，仅接受kind/id，不接受物品品质/风味字段。公共视图通过战斗application.entityFacet及只读GuideItemFacet.entity复用已有实体/关系模型，用相同结构呈现原有基础资料、全部关系、完整工艺结果与技能分支；不从业务表列反推内容。关联在同一详情内部历史中打开并返回，不改变外壳hash或激活隐藏领域页。原模块的非物品详情视图和明确pair专题仍各自保留，不为本批复制计算规则或加入新的游戏事实。

没有独立原生变体ID的现有产物用JSON.stringify(['item-variant',qualifiedItemId,quality,qualifiedPreserveOrNull])作为稳定复合身份；全部generic候选label统一为品质中文，存在风味时附明确原生风味物中文名；料理owner也遵守同一generic标签合同，非generic原生料理变体继续保留自己的规则标签。同ID事实冲突明确失败，不依名称去重。来源鱼链接也使用同一物品引用和内部返回历史，不因进入鱼类资料而离开原表。

物品宿主按同一引用合并五领域完整facet；同一物品在不同模块获得相同基础资料及关联，不把任何一域的有限来源说成全部来源。变体候选完整，同一口味各品质合并对照；详情仅按原生原料区分口味，精确变体引用保留作合法性与返回元数据。临时历史、滚动和焦点归详情视图，不保存业务偏好。

## 控件归属与原位结果

section.controls为可选数组，空数组表示该章节无适用控件。Control按kind使用严格字段：event为{id,kind,eventId,label,checked}，profession为{id,kind,professionId,label,checked}，mechanism为{id,kind,previewKey,label,checked}，choice为{id,kind,previewKey,label,value,options:[{id,label}]}；所有未知字段（包括description）拒绝。ID、previewKey及选择值消费既有preview白名单，不从标签推规则。同section不得重复control ID；跨section或provider共用ID时，规范化后的全部控件语义必须一致，否则明确失败。组合结果保留控件在各原生章节中的归属，不另输出顶层controls。

视图在相应结果章节内渲染item-detail-controls，不增加顶部试算框、标题、解释、hover说明或“当前试算”状态。作物原种植章节只保留一个随当前组合更新的“成熟（天）”，不追加maturity章节或重复基础／当前时间；固定木本时间不添加无效开关。料理事件邻接自身食用／售价表，设备机制邻接当前配方材料。多来源同ID控件保存{section,id}焦点，重绘恢复原章节的原控件；自然设备详情按recipe ID与previewKey恢复。局部preview及其历史、口味、刷新和关闭规则不变，见[当前效果合同](conditional-detail-controls.md)。

## 运行时与独立报告

主手册物品详情由顶层物品视图承载，消费登记的同环境/内容选择provider公开查询；隐藏provider仅准备/查询，不激活。公开Service.query(reference,conditions?,preview?)和provider.query／entity的第三参数为严格preview；物品视图内部注入的query(reference,preview)由宿主绑定当前conditions。每次新开创建明确默认preview，局部选择后历史、口味替换、刷新及重试均保留，最终关闭清除，不进入任何存储。客户端消息使用protocolVersion:1与独立requestId，严格核对来源窗口。请求、条件revision、环境及发起页身份绑定；切页/停用/释放取消，迟到结果不得复活。任意时刻只有一个活动详情；子实体返回恢复原详情滚动，关闭回到原表当前名称按钮。

独立作物、加工和鱼类 HTML 报告使用构建写入的 `guide-handbook` 元数据定位隐藏物品宿主。该路径相对于报告文件，正式报告指向仓库根 `index.html`，两环境候选报告指向同批候选 `index.html`。宿主的 `item-detail-provider=1` 模式只调用相同公开 provider 与物品组合，通过同一结构返回结果，由报告内同一物品视图呈现。宿主准备失败时由报告显示失败状态。

物品及关联跳转按钮仅在详情弹窗打开且按钮仍属于当前详情正文时有效。切页、关闭和重绘后，旧按钮不能发起查询或重新打开详情。

隐藏根宿主以明确readOnly条件runtime启动，不读写环境或全局条件键，不注册会保存条件的BFCache恢复监听；环境/条件与preview只来自父报告当前请求；隐藏查询消息必须显式提供完整合法preview，缺失、undefined、旧形状或非法事件状态拒绝，不能以API默认值接纳旧消息。正常手册与独立报告的当前版本偏好和BFCache恢复策略保持。真实验收分别记录首次创建、模拟persisted处理与实际导航，不将事件handler模拟称为真实BFCache导航。

## 专题与验收

怪物/地点总详情必须能访问全范围已收录关系；pair/奖励条件只保留在明确专题。技能总详情包括已存在的职业分支，名称可点击。重铸物品名/原料物品名走实体；重铸结果/获取途径保留专项。鱼类总详情、完整设备/工艺/讨伐详情保留其独立查询。

验收覆盖同ID跨模块一致、表格设置隔离、规划隔离、合法变体完整、全局条件更新、完整关系、单modal/返回/取消/重复激活/释放、原版/Mod及部分内容；在 Windows Chrome 上分别记录同批真实 `index.html` 的 file 和 HTTP 验收。旧共同窄屏的触摸模拟仅保留原执行身份。新增资源同批接入显式构建和真实消费者；不新增第七个导航模块，不恢复已删除逐项作物配方功能。

规范generic产物变体与唯一原生料理变体在物品ID/品质/风味同时相同且无其他原生规则歧义时，展示已有原生候选一次；原始引用仍按当前明确事实转换给各provider，不读旧字段或建立迁移。显式属性冲突不转换，多条真实原生规则不按同名或同品质合并。

## 详情与专项入口精简

用户后续要求：公共物品详情不再生产“制作、工艺与用途”的反向操作大表；完整操作／锻造／附魔查询由战斗模块拥有。装备属性、效果及实际已知获取覆盖继续提供，怪物掉落／讨伐奖励主模块保留完整专题；获取未知提示只消费既有itemSources.statusText，不将可锻造等适用关系当获取来源。料理反向用途同样由料理模块原料反查拥有。作物加工原料列退出“种植资料”独立入口，原料名仍走同一物品引用；植物本身详情归作物应用，入口专属跨页桥接在消费者结束后退出，不保留隐藏按钮或兼容消息。

工艺反向列表的唯一生产消费者退出后，itemRelatedOperationGroups纯辅助与entity.relatedOperationGroups专属字段同时退出；公开实际获取、工艺和重铸模型仍保留原真实消费者，不新增旧字段兼容。

## 本轮资料聚焦与入口统一

2026-10-31用户六图整改：名称详情按当前实体和明确品质／风味呈现自身资料，不汇总跨路线生产／加工关系或怪物区域掉落大表；原料理反查、加工图鉴、怪物／掉落与锻造主模块继续拥有完整专题。鱼类捕获只保留完整结构化条件表，料理来源适配不重复输出捕获摘要。商店等获取条件从已定位的native item与原始条件结构产生玩家说明；已在该上下文证明恒真的静态类别／标签约束省略，真实季节、随机、进度及未核实条件不能冒充成立，raw条件与证据保留。果汁／果酒只展开当前风味匹配的配方／获取原料，各品质合并展示；selector仅区分口味，明确未收录变体不暗选。

新增瞬时section.acquisitionStatus枚举known／unknown（无单位；非获取section不提供，提供时不允许null；来源为各领域明确真实来源或未收录占位，不从标题／DOM反推；适用于当前会话）。合并层对一般获取若有任一known来源，抑制unknown占位；全为unknown时只留一个占位。场景对象的cooking:scene-object-appearance表达出现而非一般获取，真实unknown仍保留，并抑制其它owner的一般unknown占位；独立known渠道始终保留。它不合并、删改真实独立来源，也不复算规则。

所有收获物／原料名称入口使用同一个qualified native item引用，包括种植、全年温室姜岛、陈酿以及三域加工方式对照；不加回已删除的植物资料按钮。陈酿路线等明确场景动作保留其专题，旧名称专属详情分支与失去消费者的接口、路由、说明和检查完整退出。弹弓详情保留自身属性／机制，弹药表和全集链接不进入物品正文；原生ammoRules继续由真实主模块消费者保留。

料理详情的条件说明按原生查询及已由qualified ID定位的物品字段解释。类别、类型、标签、ID和可食用值等物品自身条件，仅在显式Input/Target候选全部可证明为真时省略；未知规则、缺字段和混合结果不视为真，季节、随机、邮件及世界进度仍保留。原始condition、原生身份和sourceRefs不改，不按中文占位文字strip。料理成品的合法变体目录完整，选中preserve决定自身配方、成品获取和原料候选，同一口味合法quality合并；未收录引用不暗选。自身已有配方/获取的镜像ingredientSources不再次铺开，鱼的kind=fish捕获摘要归鱼类完整表负责；跨域获取known/unknown语义由明确section字段组合。

用户随后明确覆盖弹弓分组方案：弹弓详情直接退出整个弹药表与弹药按钮集，不新增分组表；弹弓自身属性／机制保留。原始ammoRules和伤害规则仍由其他真实装备查询消费者保留，既有原生default=1并非数值错误，不修改规则或数据迎合呈现。所有物品详情限定当前明确风味，各合法品质在同一正文合并对照，其他风味通过口味selector切换。

同店镜像来源去重只消费当前acquisitions[].identities中的{kind:shop,shopId:string,offerId:string}，按原生item/shop/offer定位，无单位。料理shop acquisition／ingredient source的offerId直接来自Data/Shops row.Id，缺失为null，不造别名；raw条件、规则和sourceRefs保持。组合层仅抑制已有完整同offer来源的镜像，不合并不同概率／条件或独立货品；不从显示文字、路径或复合ID反推字段。section级旧身份字段明确拒绝。

facet级acquisitionStatus同为可选known／unknown（无单位，提供时不允许null），表示领域对当前实体是否已知真实获取来源，不要求将用户已删除的大表重新渲染；组合层同时消费facet覆盖与section可见来源。这样仅有已知怪物掉落／工艺产出而按要求不展示时，也不会被另一领域的unknown占位误报成全局未收录。

原料商店来源的当前字段itemVariant为{quality:0|1|2|4,preserve:qualified (O)ID|null}|null，来源是本条原生row.Quality及实际item query/flavored input；未知动态scope为null，不猜正常品质。料理facet对非cooked商店来源按当前明确preserve及已收录合法quality范围组织，缺省风味null；明确未匹配variant不带出另一风味。完整ingredientSources接口仍保留全部独立库存／概率／offer，raw条件和sourceRefs不变。

视觉复核补充：商店原料来源必须标明原生商品品质并匹配当前风味；各品质合并后普通商品作为明确普通行展示，不能冒充金星商品。鱼卵同来源鱼的多条可达原生规则只取最低可获取鱼群，不展开概率与规则重复行，不跨鱼合并。战斗详情对已定位shop原生条件MINE_LOWEST_LEVEL_REACHED N作“曾到达矿井第N层”的纯展示译述，保留原数据字段／sourceRefs，不从展示文字反推任何计算。

## 同口味品质合并与紧凑获取（2026-11-01）

用户澄清覆盖上一批“只展示当前星级”：物品详情按原生preserve区分口味，同一口味的合法品质合并为对照表，不再提供星级切换。不同果汁／果酒／鱼籽／花蜜原料口味继续独立。各领域itemFacet只从本域完整事实生产同口味各品质，公共items不新增跨品质查询或复制领域公式；明确未收录quality／variantId仍为空选择，不暗选其他口味或规则。作物仅有普通售价事实时继续明确普通价，不补造公式。自身制作和获取按native recipe／acquisition身份汇集同口味合法品质，质量要求和不同规则继续保留；捕获、生产、加工、掉落及弹药已退出的重复区块不恢复。

每个variants条目新增必填flavorLabel:string（非空、无单位），来自preserve已定位的原料名称；preserve为null使用“原味”。不能从旧label剥星级得到口味。原id、quality、preserve及label继续是实际变体事实。items.combine新增flavors:[{id,label,preserve,variantIds}]和selectedFlavorId:string|null，id为JSON(['item-flavor',qualifiedItemId,qualifiedPreserveOrNull])，variantIds是本组实际native/canonical候选，所有均为瞬时呈现字段、无持久化／旧结构兼容。选择器只在多口味或明确未收录选择需要人工恢复时展示“口味”；选同口味时优先当前合法品质、其次普通、否则该口味首个合法候选，只是主动选择口味后的引用，不改变计算事实或自动替代未匹配输入。原selectedVariantId仍记录精确引用，历史、刷新与全局条件沿原生命周期。

料理facet不再生产kind=planting的重复原料获取块，作物自身种植来源仍归作物facet。原料商店获取由当前同口味合法品质范围投影到一个紧凑获取表；按原生shopId组织，不逐条展开重复dl。真实货位／报价／数量库存／条件保留，不因名称相同合并来源身份或相加独立概率。Cornucopia荞麦三Traveler记录是produce1/2/3三个货位的每日启用判定（70%／30%／20%），启用后仍须从候选池选中物品，不称其为物品出现概率。

聚合获取行沿同一acquisitions[].identities数组表达原生身份；章节不再接受acquisitionIdentity或acquisitionIdentities，旧校验、生成及章节镜像过滤退出。完整ingredientSources和原始数据继续提供专题反查；详情宿主prepare／query各有20秒时限，关闭、停用、释放撤销pending，旧事件不得影响新宿主，见[只读宿主与获取身份](#只读宿主准备与获取身份)。

所有面向玩家的数值最多显示一位小数：公共详情numeric facts／cells直接按原数值格式化，共用已有0／1位格式器，概率和倍率等其他展示出口同样最多一位；原始数据、ID、排序、概率与收益计算维持原精度。时间钟面、版本号和原生标识不是十进制数值展示，不作文本正则截断。不能通过遍历DOM或改写任意段落中的数字实现。

公共详情numeric呈现复用现役shared/semantic-columns.formatNumber。其原已在独立报告/领域页面加载；顶层外壳由render/global_controls.script_source(shell=True)明确前置同一资源，非shell路径不变。该资源原本已是显式构建输入，不新增模块/泛化框架或第二套数字规则；view在draw时消费，不提前读取尚未准备的provider。公式文案以等价分数/百分比保留精确常量，避免把真实1.25倍率误写为1.3。

数值显示审计补充：data/combat_equipment._number的现役消费者为装备价格／投射物参数／效果展示文字，收口一位；data/combat_rules的已定位规则说明中多位百分比用等价分数／百分比表达（原本近似值仍标近似）。允许两combat模型的这些纯展示text字段按原生记录精确许可变化，原生stats/value/amount、ID、规则、sourceRefs和其他字段保护。料理获取条件仅概率说明格式变化；有限比较必须逐native记录与字段列出许可，不能整模型忽略。

## 玩家可读获取记录

公共 facet 的可选 `acquisitions` 条目为{id,kind,label,cost:DetailCell,quantity:DetailCell,condition:DetailCell,reference?,links?,identities?}。id为非空稳定字符串，label为展示字符串；三个正文cell使用下文的唯一DetailCell合同，不接受旧Text别名。kind为shop／animal／pond／machine／other，reference为当前物品／已登记关联引用；identities仅为原生商店offer的{kind:'shop',shopId,offerId}数组。全部为瞬时结构，不涉及用户设置或存储迁移。成本、库存、概率及条件由拥有规则的领域生产；公共层不计算或从格式化文字反推。每个provider内同kind/id唯一，组合层按kind/id去重；同动物来源使用更完整的animals事实，同shop/offer镜像只排除已由料理完整覆盖的战斗行。独立报价、随机判定及不同鱼不合并。

动物来源id为JSON(['animal-source',animalId,qualifiedProductId])，鱼塘为JSON(['pond-source',qualifiedTargetId,qualifiedPreserveOrNull,fishId])。鱼塘行保留最低可达鱼群并链接原鱼详情。统一视图用一张“获取途径”表展示全部来源，原分离的动物／鱼塘获取section退出；真正不同的制作配方、工艺及完整鱼塘专题仍由原领域负责。已有任何真实acquisition时抑制未知占位。料理食用与售价表完整覆盖动物同口味全部合法品质时，移除动物重复售价表，原数据和计算保留。

战斗业务数据保存原始获取条件、成本、证据和规则。shop获取新增purchase{currency,price,tradeItemId,tradeAmount}与player{label,costText,quantityText,conditionText}，不存在的费用字段为null，金额／材料数量为原生数值。两种费用同时存在时同时展示，零金币且需材料不能叫免费。公共详情和战斗专题消费相同player适配，未知原生条件明确标为未核实。裁缝材料按原生槽内任选、槽间同时、实际消耗及随机／性别规则表达一次，不展示标签或命名空间。

料理业务数据使用当前字段合同。动物原生可产出的乳品品质从animalId/productItemId及game.FarmAnimal.product-quality规则定位，四品质食用值由料理领域、售价由动物领域计算。新增来源中的animalId/productItemId为原生ID，不解析派生id。动物结构化获取acquisition明确提供methodLabel、requiredBuildingId、buildingLabel，建筑要求与动物购买方式分别呈现。商店supplyKind及实际机器来源身份由生产适配层提供；不能从中文说明识别来源类型。所有原始材料／规则及sourceRefs继续保留。

生产日只改变展示，复用现役格式器表达每日、每月范围或自然周期。熏鱼名称使用原生鱼ID、品质和来源行身份打开现役详情；钓点内鱼名通过同一详情客户端打开，关闭恢复地点弹窗、滚动和原名称焦点。切页、条件更新和释放沿现役请求取消规则。内部异常／原生编号不作为玩家错误正文；维护数据仍保留准确引用。失效的鱼塘请求物品明确标为配置资料异常，不按相似名称或大小写创建别名。

## 查询修复与弹窗外框（2026-11-01）

用户授权复审F01–F12及可选导航／文案全部修复，执行见[本批计划](../plans/player-query-repairs-2026-11-01.md)。该批使用当时的料理事实 schema8 和战斗事实 schema13（偏好11／规则10）。当前 facet 提供可选的 `acquisitions[].links` 数组，条目与section.links相同{kind,id,label,reference?}，明确native引用及item风味/品质，不从成本文字反查。动物与processing-device是新增登记相关实体kind，仍只接kind/id；其领域entityFacet复用已有animalDetail／equipmentDetail事实，外壳按公开provider分派、不激活业务表，不复制计算或引入额外领域页。传输包结构与protocolVersion1保持。

recipe-shop只用于配方学习／成本；普通原料食用事实为独立detailItems，主料理图鉴items范围保持。机器来源只消费一个有序分支接口及由同批真实来源提供的合法InputStates，不默认所有物品四品质；原生触发规则、首有效输出、动态前置排除、额外消耗、复制品质、批量与口味均保留。商店purchase新增quotedPrice:number|null（单位沿currency；未知报价为null），原price／GSQ不改，格式化消费真实公共规则结果。共同店名上下文在data/shop_contexts纯解析供两个adapter使用，不能反向依赖战斗私有函数。

桌面弹窗的关闭按钮位于外框右上角，正文在独立滚动容器中滚动。`web/pc/ui/dialog-chrome.js` 挂载显式声明的弹窗和关闭控件，领域所有者负责关闭、取消、应用、焦点和历史。静态弹窗声明关闭目标，动态弹窗创建时挂载。滚动历史由正文滚动容器读取和恢复。配置弹窗沿用自身的应用和取消动作。统一外壳和独立报告使用同一外框资源，表格使用原生横向滚动。

料理新增食用变体的isEdible由实际对象或原生风味构造决定；priceSource=fish明确价格归鱼类所有者，公共营养表不重复报价，熏鱼四品质价格复用fishDetail的smoked结果。其他售价依赖已丢失的额外投入属性时，price/salePrices为null并保留priceCases原生来源，显示原因及已知营养，不按价格派生假身份、默取某一个价格或当作0参与排序。当前熊的知识事件使用同一领域生成的bearSalePrices。详细类型、单位及来源见[料理契约](domains/cooking.md#当前数据入口)。

公共 facet 的 `acquisitionNotes` 为可选{id,text}数组，以明确note ID去重；正常详情共用随机供货解释只出现一次，逐offer原始条件、报价、库存及概率仍独立保留。提供字段必须符合当前结构，不双读null／旧别名。

原生风味实例的variant.description为可选string，无单位；由已定位原生说明模板与preserve原料的中文显示名格式化，真实空说明保持空。facet选中实例使用已有variant.name/description作展示元数据，不改item ID或品质身份。泛型名称使用已证中文物类名，未选择口味时模板说明明确提示选择，不能显示Dried、Smoked或{0}，也不暗选第一种原料。

获取行的来源名称自身承担主来源导航：已有reference优先，machine行使用明确类型的processing-device关联作为主入口，附加关联按kind/native ID去重；不同原生设备即使中文同名仍分别保留，兑换材料仍在费用单元格。不能再把同一个设备名同时写成纯文字与重复按钮。

## 原生内容归属与内部对象（2026-11-01）

公共 facet 要求每个ready.item必须携带非空稳定contentPack:string（无单位；原版为V，Mod为当前内容包code），包括物品和已登记关联实体。sourceLabel仅供显示，不承担身份或冲突裁决；同一native reference的多个ready provider必须声明完全相同的contentPack，否则组合明确失败，不能按provider顺序选择归属。来源鱼、花源、动物、种苗或设备的归属不能冒充成品本体归属。

料理事实的原生归属适配优先复用公共assets manifest.itemPacks的明确native ID映射，其余使用当前已声明Data/Objects作者Entries；已核CR basicingredients的Priority=Early备用定义不覆盖当前AM本体归属，Salt、WheatNoodles、CornFlour、SeaSalt在现役公共对象及作者定义中均为AM；共享Cornucopia前缀不再推定MC。该映射是已证实体的归属声明，不是全游戏ID全集；缺映射且无作者证据的对象明确未知，不按名称、标签或修改者猜创建者。原清单及作者证据继续保留，不升级游戏快照。料理目录与机器InputStates消费同一归属结果。

料理资料的 `internalItems` 记录包含 `id`、`contentPack`、`kind` 字符串和 `sourceRefs` 字符串数组，均无单位且不可为 null。`id` 为 qualified 原生物品 ID，当前唯一的 `kind` 为 `technical-placeholder`。EMC Holder 以原生 ID `(O)selph.ExtraMachineConfig.Holder` 登记，`contentPack` 为 `EMC`，证据为框架 manifest、原生 Holder 说明和运行时对象。内部记录与 `ingredientItems`、`items`、`detailItems` 互斥，排除于玩家名称目录、公共物品分类及合法机器 `InputStates`。覆盖维护清单单独登记内部对象及其原生技术规则证据。

料理Contract.validate的物品／变体／学习来源索引限定在单次调用内，每次仍完整验证可变输入；不按对象身份缓存验证通过。runtime解码后由Content.resolve在使用items之前验证，application创建的显式重验保持。只退出紧邻Content.resolve的同一数据冗余验证，不裁剪详情资料或放宽契约；Model已有索引生命周期未变。

战斗当前捕获适配同样显式消费contentOwnershipSource声明的native-content-ownership:assets:itemPacks，进入规则组合前按同一原生声明修正本体pack及由本体owner形成的获取依赖；来源本身的pack、原生条件、费用与原sourceRefs保持，修正本体只追加该声明的#nativeId证据。Priority=Early的备用Data/Objects Entries不能覆盖已证有效AM本体；冲突校验继续严格。验收逐项调用181个已修正ID的全部五个公开provider，不以战斗已有交集代替跨域覆盖。

## 正文材料名称与费用内联引用

公共详情按当前结构读取资料。轻量`DetailCell`为现有primitive（string／number／boolean／null），或`{type:'inline',tokens:[string|{type:'link',label:string,reference:Reference}]}`。Reference严格复用现役物品／关联实体引用；链接label只展示，不作为身份。tokens非空且不嵌套，不接受HTML；原生品质／风味／variant身份由生产者明确提供，数量、单位和条件仍由拥有规则的领域生成。

`section.rows.values`的单元格、`facts[].value`、`paragraphs[]`均消费DetailCell。`acquisitions`的三个正文单元格直接改为`cost/quantity/condition:DetailCell`，退出`costText/quantityText/conditionText`，无旧字段fallback；主来源label／reference、独立关联与原生offer身份保持。公共层仅校验及渲染结构，不从原说明、costText、中文、列位置或格式化价格寻找ID。

材料名称在原料／材料／费用自身的位置点击；兑换费用的数量与材料名称在同一cell，配方／投入保留本表明确数量列。该材料已经内联时，producer不再给section或acquisition附加同名材料按钮。真正不同的来源、类别要求、候选池及品质条件保持；料理按显式ingredientConditions.type／values与变体真实指定原料ID识别精确原料，不解析predicateId、不比较中文标签，也不因类别仅剩一候选删除类别规则。整张配方都是指定物品时采用四列“成品品质／原料／数量／原料品质与说明”；混合规则保留要求／候选区别，指定物品行候选格标“同左”，类别和多候选规则逐个内联。不得仅按label消重，同名异ID是不同实体，精确变体不同也不得合并。

视图所有链接沿同一单modal load/history处理，保持原生reference与data-item-link-kind/id/reference标记，并增加`data-item-link-location`作为本次结构中的明确位置标识（section／行／单元格／token）。返回按section、reference及该位置恢复，避免同ID多材料位置焦点误落到首个按钮。取消、失活、迟到结果与外部来源返回约定不变。

同域模型公开`cell(value)`严格校验及`cellText(value,format?)`纯文本提取，供当前视图与维护检查复用；它们不计算领域值。关闭控件由领域所有者提供，需要动态显示“返回”等动作时，同步更新`.guide-dialog-close-caption`文字和按钮的`aria-label`。

## 综合图鉴查询与详情

前置批次建立只读describe；2026-11-06的[综合图鉴](comprehensive-catalogue.md)再通过各领域entries实际复用它，详情仍由原公共服务提供。轻量身份／分类／归属／简述／获取方法与资料状态遵守[轻量实体描述合同](entity-descriptor.md)，现役详情复用其item。BC生产设备通过权威detailReference解析到raw processing-device ID；原生身份和返回origin保持，不读qualified related别名，不抹掉显式非零品质／非null口味／variant。

公共 facet 的 section 提供可选acquisitionSummaryKind:'purchase'，无单位、提供时非null且必须acquisitionStatus:'known'，仅标识种苗等本体购买概览。组合时若另一owner对同物品已有真实acquisitions.kind='shop'，抑制这一概览；没有商店或只有制作记录时仍保留。生长、产物、混合获取方法等资料不因此退出，不按章节标题或中文内容去重。

料理事实当前13，保留普通原料的nativeType／nativeCategory，新增sceneObject及detailEventRules；世界场景出现与库存物品获取分开，不将场景对象误排除为内部技术对象，旧结构不读。作物views当前5，明确seedItem、nativeSeedId／harvestRuleId及三个生长肥料的item元数据；顶层crop-page-model5、植物catalogue5、加工catalogue6，各入口严格拒旧，全部偏好独立保持。种苗详情复用既有完整植物事实及全部产物，不恢复已退出的旧植物专属弹框；书籍／饼干作用复用现役全局事件事实，显示不随当前开关裁剪；未采集钓具／品质肥料公式不猜数值。
## 只读宿主准备与获取身份

独立报告的物品 client 通过只读根手册宿主复用公共详情，prepare 和 query 分别有 20 秒有界等待。准备会话唯一持有 load/error/timeout 与 listener；失败清除宿主与 Promise，取消、失活、释放撤销 pending 准备。迟到旧事件不能清除或接管新宿主；成功 ready 宿主按当前用途缓存，错误复用既有重试呈现。

公共 facet 只以 acquisitions[].identities 的原生 item/shop/offer 身份做跨 owner 商店去重。section 不接受 acquisitionIdentity 或 acquisitionIdentities，不读旧镜像字段。acquisitionSummaryKind 只表达购买概览，不能充当商品身份。每页的停用和释放唯一管理自身公共 client，子视图只释放自身资源，完整边界见[详情内容](entity-detail-completeness.md)。


商店兑换条件从原生触发条件述明。DesertTrade 的虚空幽灵吊坠 `(O)808` 显示与科罗布斯 10 心、农舍至少升级一次、未订婚或结婚及未持有本物品的限制。按当前同一原生 offer 合并时保留料理和战斗事实的完整适用条件，兑换材料及数量仍按原生记录读取。
