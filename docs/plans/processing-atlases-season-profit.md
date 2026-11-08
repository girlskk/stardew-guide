# 加工图鉴、跨季利润与职业说明

> 类型：历史计划；适用：PC 与当时共同窄屏呈现；状态：按原批次保留；执行结果见正文。

保留用途：加工图鉴、跨季利润与职业说明的当次需求、实施边界及执行限制。文中的版本、数量、“当前”和命令只对应所述批次；项目现在的状态见[项目状态](../status.md)，现役规则从[架构入口](../architecture/README.md)查询。

当前室外日历合同已由后续[每季新种与跨季复收估算](crop-planting-modes.md)替代：不再延续本批精确生长相位，单收作物每季新种。下文原验收数字与当时行为保持历史身份；设备图鉴、领域边界、来源和职业等其他规则继续有效。

2026-10-24。用户授权实现四项功能并验收；本批属于当前统一架构内的维护，不重启 R0 至 R7，不自动提交、推送或部署。保留已有未提交工作。前批正式 index 为20,839,315字节，功能比较输入为 `work/.build/unified-effective-pages/build3` 的50份。

## 原因、职责及影响

1. 加工模块增加设备图鉴，覆盖当前支持的作物、动物、鱼类加工步骤实际使用的设备与建筑。数据适配从原生制作配方、建筑、商店及现役获取证据输出结构化配方、材料、解锁与获取信息；视图不得拆解格式化说明恢复材料。无制作配方、仅购买、建筑及条件差异明确呈现，不按当前个人设备或存档裁剪目录。
2. 室外季节作物从“每季重新播种”改为按适生季的连续区间建立日程。领域拥有首次成熟、复收、必要重播及分季收获／投入分配；单季显示该季利润，全部显示全部适生季总利润除以适生季数量。不适生季打断日程，不把春秋直接连接；连续跨年季节及四季情况必须有明确有限口径。温室／姜岛长期种植和木本日历沿其真实规则，不混入室外新算法。Python 静态结果和 JS 应用必须同批消费等价日历，价格／加工公式仍由原领域拥有。
3. 全局职业目录以原生职业 ID 提供效果说明；职业选择框同时显示候选效果和当前选择效果，PC、手机及独立报告共用现役控件。说明只帮助理解，不新增职业计算、订阅、偏好或用户配置版本。
4. 动物产物加工的现役功能移至动物模块；加工模块新增动物产物与鱼类加工图鉴，参照作物图鉴提供原料、设备／路线、产物、用量、辅料、时间及适用价格／增值查询。各图鉴仍消费相应领域公开接口，外壳只映射公开路由，不读取领域私有 DOM、拼接另一套公式或复制整页。

原版和 Mod 继续使用同模块唯一公共 definition 与明确环境 inputs。新增内容须进入真实有效输入、应用、状态、视图、独立报告和显式 RESOURCE_FILES 构建链；只有需要的真实共同行为才共享。新字段登记 ID、类型、单位、null 语义、来源和适用场景。结构变化直接采用当前新版本与默认值，不兼容旧设置或数据。

## 分工与边界

### 审计后明确的口径

连续日历以28天为一季，按原生适生季切环形连续区间，冬→春属于相邻季；每区间首季采用当前播种日，后续相邻季承接生长和复收。首次成熟为播种日加调整后的成熟天数，收获按实际季分配；种子成本归实际播种季，复收后季不再次扣同一粒种子。首次播种即使整个区间无法成熟仍计一粒种苗；一次性作物收获当天，仅在下一批能于区间结束前成熟时补种，间断季清空植株。四季作物固定春季锚定的有限首年，不假定已有成熟植株。全部季节展示所有适生季总利润／适生季数，同时保留总量和分季明细；单季展示该季实际结果，日均按该季实际经营天数，全部日均按总经营天数。未知种价只影响实际需要购买种子的季，不能使后续无播种季利润无条件变空。温室／姜岛长期模型保持。

动物现役products继续使用动物领域原结果，入口变为 animals/products；加工图鉴通过各领域独立公开视图进入，保留原动物加工功能。鱼类新图鉴须覆盖当前证据真实支持的原鱼机器路线（含熏制、鱼饵及Mod明确腌制／鱼油等规则）、带原生preserve鱼身份的鱼卵；其他鱼塘副产物仅复用本手册现役公开加工设备范围内的合法路线，不扩展矿业、回收、制种等整套解释器；不把只是否定tag的SeedMaker规则误判成鱼类可加工。规则由明确鱼类适配和领域模型负责，不把作物有限解释器硬扩展成任意机器引擎。

设备集合取上述真实步骤的并集，结构化包含原生设备／建筑ID、适用领域、配方ID与产出数量、原生材料ID与数量、解锁原文和说明、建造成本／天数及来源引用。未声明学习条件为unknown，不当作默认解锁；无配方及仅购买／建筑明确区分。审计发现Mod最终Data/Machines仍有已被Cornucopia兼容补丁删除实体的SVE黄油机孤儿规则；本批动物适配器要求实际BigCraftables实体存在，退出该不可获取路线，不编造设备配方。

该孤儿设备退出同时影响料理真实获取消费者：只退出原生 `FlashShifter.StardewValleyExpandedCP_Butter` 由该机产生的24项来源（六种奶×四品质），仍保留物品及配方需求，其余料理事实和数值不变。有限比较逐项核实这24来源与原设备路线的完整身份，不整份放行料理数据。设备获取旧文案仅Dehydrator两字段对齐现役说明：summary用“皮埃尔杂货店”完整店名；detail用“购买对应制作配方”，尚未学习才能购买的真实条件由设备结构化offer及详情明确保留。金币、材料及来源引用不变；延期行源正文只允许该完整summary精确替换，并重建UTF16范围。

SVE事件1000083及BalancedCrafting条件对小桶／木桶／罐头瓶的材料修改，与现役酒价事件5407917不同。设备图鉴采用明确的条件配方变体供查询，区分当前快照配方与有真实作者证据的奖励变体，不复用susan酒价开关代替制作事件，也不据此重放任意Mod补丁顺序。职业30项效果按原生ID登记，参考当前Wiki说明并与现役领域规则对齐；候选及已选说明在触摸界面可读。

设备条件证据与料理来源现有两个真实消费者共同需要只读JSON／JSONC解析（包括Newtonsoft数字字段键）。实施前明确将现役reader原样移至数据适配层`data/source_json.py`，两适配器直接消费这一公开函数；退出料理文件内同名实现且不保留兼容再导出。仅提取已存在的读取解析职责，不加载另一领域事实、不扩大证据清单、不添加任意格式框架；本批定点核对料理真实来源读取与原解析语义。

职业目录新增 `professionEffects:{[nativeProfessionId]:string}`，无单位、不可空，覆盖原生0–29。它只属于显示事实，来源为[当前英文技能说明](https://stardewvalleywiki.com/Skills)、[中文技能说明](https://zh.stardewvalleywiki.com/技能)及现役领域的加成适用规则，不参与公式或状态序列化，条件schema1及合法5/10级分支不变。选择框候选文字包含效果，下方说明在未选时展示可选分支、已选时展示当前效果，`aria-describedby`关联；手机不依赖title悬停。

| 所属层 | 本批输入及输出 | 直接依赖 |
| --- | --- | --- |
| 数据适配 | 原生设备／配方／材料／建筑／商店与加工来源 → 明确设备图鉴事实；真实适生季与生长数据 → 日历输入 | 现役来源入口、原生身份和翻译适配 |
| 领域计算 | 日历输入和当前生长条件 → 连续区间、分季收获与播种成本；原料及加工事实和全局条件 → 图鉴结果 | 同领域纯日历、售价、加工规则与公开契约 |
| 状态与应用 | 有效输入、筛选／排序和全局条件 → 图鉴查询、详情和依赖明确的缓存 | 统一 effective input、同领域规则与规范状态 |
| 页面与视图 | 结构化图鉴和分季结果 → 同源 PC／手机表格、详情及解释 | 当前表格／弹框／生命周期，不拥有业务公式 |
| 外壳 | 模块和功能身份 → 当前领域公开视图 | 当前 page context、页面启动与路由协议 |

## 设备图鉴当前字段合同

加工目录直接采用schema4，新增`equipmentSources:[{id,label}]`，原生包身份与完整当前环境目录决定合法来源偏好，部分包选择不删除已保存的合法选择。加工偏好直接schema6、唯一`stardew-guide-processing-v6:<profile>`；`equipment`含`sources:string[]`、`search:string`、`sort:{key,direction}`、`order:string[]`和`visibleColumns:string[]`，默认全部来源、空搜索、名称升序及全部列；名称列固定。筛选重置只恢复sources/search，不改排序、列、作物加工设备或全局条件。PC与手机同一份已提交状态，手机筛选草稿由同一生命周期管理。

传输输入`processing-equipment-data`唯一schema1：`profile`为当前环境，`devices`为现役加工步骤的明确并集。作物页面对同一适配边界显式提供`equipment:null`，表示该模块无设备图鉴职责；加工应用拒绝null，适配器拒绝缺少equipment字段，不形成旧结构兼容。

| 字段 | 类型、单位与空值 | 来源与使用场景 |
| --- | --- | --- |
| device.id/kind/contentPack/domains | 原生BC bare ID或建筑ID；machine/building；原生包ID；crops/animals/fish数组，均必填 | 真实步骤ID与当前BigCraftables/Buildings实体；设备关联、过滤、详情和引用 |
| device.name/description | 展示字符串，不作身份 | 当前原生语言字段；Mill沿既有原生ID展示映射，建筑说明为明确规则概述，不伪造未采集的Strings/Buildings翻译 |
| recipes[].id/label/snapshot | 原生CraftingRecipes键／展示名／true，均必填 | 当前有效CraftingRecipes完整制作配方，多个配方不合并 |
| recipes[].output/materials | output为{itemId,count}；materials为{itemId,count,label,contentPack}数组；ID带原生限定符，count正整数份/次 | 配方原始输出及材料；普通物品与设备材料明确区分 |
| recipes[].unlock | kind/native/label/sourceRefs必填；技能分支另有skillId/level（等级整数） | 原生unlock及已核实商店、任务、剧情；未声明或null原文为unknown，不解释成初始 |
| recipes[].contentPacks | 原生包ID数组，可空 | 输出及材料真实归属；当前部分选择投影合法配方 |
| recipeVariants[] | 独立稳定复合规则ID、recipeId、snapshot:false、materials、conditionLabel/contentPacks/sourceRefs | 作者明确声明的条件材料，供查询，不改当前快照或计算事件状态 |
| recipeVariants[].condition | eventId/contentPack必填，balancedCrafting/capturedBalancedCrafting/configurationApplicable为布尔值 | SVE事件1000083及已捕获配置；当前不适用配置分支也明确列出，不称已能制作 |
| construction | 机器为null；建筑含buildingId/priceG/days/materials/builderId/builderLabel/condition/sourceRefs | 原生Buildings；金币、游戏日、材料份数，condition为null表示原资产未声明额外建造条件 |
| offers[] | 原生offer和shopId；recipe布尔；priceG为可解释固定金币价或null；nativePriceG保留原条目；stock保留原值（-1无限）；condition字符串或null | 原生Shops及既有售价算法；无法解释固定报价时不以原值冒充实际价 |
| acquisition/sourceRefs | summary/detail及来源字符串数组 | 现役已核实获取说明；文字只展示，配方/材料/数值始终消费结构化字段 |

设备公开应用接口为`equipment(preferences)`与`equipmentDetail(nativeId)`，查询只依赖设备有效事实和设备偏好，不随无关售价事件重建配方。列表列ID为name/source/domains/description/recipes/materials/acquisition；详情及条件变体保持原生身份。外壳`processing/devices`只映射到加工公共页`processing-devices`宿主。

### 最终产物呈现门禁追加修复

第二候选完整strict725及定向图鉴8场景通过后，按影响追加的actual-pages检查发现4份processing内页／独立报告仍有设备图鉴h2。现役架构要求导航已表达当前位置时不重复生成页面标题；本批新模板遗漏该呈现合同，属于产品缺陷，不能豁免原检查。先登记后物理移除h2，section改用稳定ID和aria-label；数据、公式、状态、交互及资源集合不变。第三次统一构建生成全部相关报告；最终actual-pages、strict及设备／图鉴实际交互按影响复核，已通过纯规则和其他领域检查用实际完整差异证明复用，不冒称重跑。

## 实施与验收

### 鱼类加工明确事实去重（schema2，无旧读取）

第四候选3个首进组一次定点复测仍超限；原失败保留。完整实际载荷审计确认4,107次步骤中的12,321个显示标签和4,107份timing均与已经由原生ID定位的物品／设备事实逐值相同，属于真实重复。采用固定关系索引：新增必需`machines:{[nativeMachineId]:{id,name,contentPack,timing}}`，每台设备仅一份名字、归属和时间条件；它替代`machinePacks`及每步machineLabel/timing。每步inputLabel/outputLabel退出传输，领域从必需objects[inputId/outputId].name取得相同显示。全部步骤规则ID、输入／输出ID、数量、品质、时间、sourceRef及路线金额保持，不构造通用补丁或步骤索引，不按显示相同合并不同品质／规则。

新鱼加工事实直接schema2，必需machines，旧schema1及machinePacks没有回退／别名。`route.id`是派生身份，退出传输后由鱼类领域唯一生成，Python仅按同一原生元组做构建唯一性守卫；`route.fuels`没有前端消费者，退出重复汇总，fuelDetails仍保留原生item、quantity（份／原料、有限正数）、quality及原序，不聚合或改变成本。领域输出仍提供相同完整结构化步骤与稳定record.id。身份合同为父input.id、步骤原生machineId/ruleId/outputId/quality及明确fuelDetails；燃料数量的整数浮点身份编码固定保留`.0`，其余原生数值按无损数值拼写，不消费任何显示文字。该单一编码规则不读取或恢复旧用户数据／旧载荷；实际3,997条候选路线ID已独立JavaScript重建为逐字节相同且唯一，1,609燃料项可精确重建原汇总。

只读估算先实际重现wire序列化，原版592,099→387,446字节，Mod3,256,206→2,058,033字节，载荷合计减少1,402,826字节；当时不将估算记作产物或性能通过。所有生产者、领域消费者及必要source/model/strict合同同批维护，统一第五候选实际23,518,234字节、61.066秒，比第四候选少1,401,352字节；设备图鉴真实equipment_ids消费者保持。实际最终鱼schema2完整展开为第四候选全部事实相等；最终领域recipeIdentity生成全部3,997旧ID逐字节相同且唯一，1,609燃料条目可按原序还原。两个明确全局条件组合共10,284条完整领域记录相等，不声称穷举全部条件。

第四候选两侧同20组（每侧100样本／140准备／240trace）中17组通过，仍有file Susan／HTTP Mod／HTTP Susan三个鱼类首进median448.2／448.1／446.8ms超预算；事实与生命周期功能已通过，失败保留。按原策略只对这3组复测一次15样本，median448.2／448.1／438.1ms仍3组超限，未改标通过。比较维护层允许从已验证完整的20组测量投影到明确3组：baseline先按自身20组校验所有真实样本、准备和顺序，再核对目标是已测子集；candidate必须精确3组，方法除明确目标选择外（包括frameAccess）保持相同。不把baseline未选行删除后冒称完整，也不降低原计时和预算。

修正观察方式后的两侧同8组对比：缓存4组约147ms均通过，首进4组331→419–432ms仍略超25%原预算，证明真实首次载入也有增量，不能只归工具。本批改为共享图鉴在所属视图首次激活时才创建筛选／设备控件、表设置和详情DOM，之后沿现役生命周期缓存并释放；隐藏图鉴不创建交互DOM、不查询收益、停用／释放尚未创建的视图为幂等空操作，已创建后释放同时移除真实拥有的范围说明p。动物与鱼类两个真实消费者共用这一职责，不复制一套处理，也不改事实、公式、偏好或状态。原有结构化输入仍在原适配入口绑定，不增加异步来源协议或隐藏载体。单一shared/processing-atlas-view.js修改后第四候选24,919,586字节、60.241秒，图鉴实际8项验证首次无DOM、单次创建、缓存恢复和真实释放；性能只复核受影响动物／鱼类导航，前两次原方法和修正方法失败独立保留。

第三候选24,919,193字节、61.072秒，独立后测48组／240样本无错误，40组原预算通过，只有file／HTTP的modded／modded_susan鱼类首进与缓存返回8组median超限（首进597.8–613.4ms／缓存299.4–306.4ms，前约414／210ms）。失败保留，不能把总体功能通过当性能通过。按原budget.onExceed仅对这8组复测一次40样本，仍8组超限（首进598.3–615.2ms／缓存294.3–309.7ms）。维护层增加明确目标group清单，仍使用原四领域顺序和前置导航准备、相同5次／环境／视口，不把未计时准备算样本，不改变或放宽原预算。只读检查和后续诊断未发现普通鱼类入口急切计算3351条新加工路线。

实际旧／新文件单次CDP诊断排除了隐藏图鉴查询：缓存返回产品ScriptDuration13.686→13.920ms、Layout13.486→14.505ms、Recalc12.253→13.579ms，次数4／12相同；DevToolsCommand58.205→116.337ms。调用栈定位Playwright1.62.1的iframe ElementHandle.previewNode，把包含多MB srcdoc的全部attributes拼接，trimString截断前先展开全部Unicode字符。首次诊断辅助代码误把FrameLocator当Frame调用evaluate，TypeError属于准备失败，不计产品失败或性能样本。新数据放大测试观察成本，不能伪称领域性能回归或通过修改产品隐藏载体规避。原8组40样本与120准备复测原样完成，原失败／复测结果独立保留。维护层随后移除iframe ElementHandle预览：用page.frames中Frame.evaluate只读frameElement.id定位、直接Frame.evaluate执行原两RAF，缓存节点标记／核验改顶层page.evaluate按ID读取纯值。原两个UI点击、ready谓词、经营条件、导航准备和计时起止不变；方法明确登记frameAccess且比较强制相同。只对旧基准和新候选的相同8组分别按修正方法采5样本，原预算公式与真实完整准备守卫不变，不将原方法失败重标通过。该修复只属测试观察，不修改产品或重建。

最终第五候选功能／事实验收已完成：strict725全部拒绝，126.987秒；浏览器定向新跑24项、20项精确差异复用，共44唯一功能身份，跨候选100次成功执行；第五候选6帧由root实际逐张查看接受。首次部分Mod手机场景误点桌面隐藏Apply的准备失败仍保留，后来按手机真实footer Apply续验，不改产品或减断言。第五候选旧50份有限保护19.129秒；31模型字节相等，47旧载体／96旧表／16正文、40季节表40,668独立日历单元格及32 Markdown表受保护，10种有限变异均拒绝。

首候选→第五候选5.516秒完整证明510文件字节相等、32精确变更，543真实载体／20执行页绑定完整bundle；第四→第五候选3.141秒证明526文件字节相等、16精确鱼类源／派生变更。两环境动物、种植、加工、料理8份完整页和assembly、所有其余冻结源码及外壳／全局条件／reader／导航字节相等；旧比较工具只有本批有限验收用途，验收后按统一清单退出，不进入产品兼容路径。current保留第三／第四候选的实际历史执行身份。

第五候选最终只重新采改变的鱼类12组，旧基准和第五候选各60样本全部通过原预算，普通错误0。最终接受48唯一组／240后测样本，由原种植／加工24组、第四候选动物12组及第五候选鱼12组组成；12动物组的复用依据为上述完整页面／源码字节相等，不冒称第五候选全48组新测。所有原方法失败与复测、修正观察后的失败及共享图鉴修复后的3组失败均保留，预算公式未降低。本地15输出及基准已推进，正式input-set／functional-content两项通过，唯一schema3清理与独立after已完成。

- [x] P0.1 核对现役正式产物、前批完整输入与功能结果，并完成受影响四页面的实际导航前测。
- [x] 合批完成证据、生产者、契约、消费者及必要回归审计；先登记边界，再改源码。
- [x] 设备图鉴完整事实与全部支持设备、制作／建筑／无配方情况接入。
- [x] 连续／不连续、跨年／四季、复收／重播、肥料／农业学家和零收获边界的分季利润接入。
- [x] 全部30职业说明在候选和已选状态可读，手机不依赖悬停。
- [x] 动物原功能入口归位，三个加工图鉴具备一致可用的筛选、表格、详情及生命周期。
- [x] 冻结源码后统一构建，检查读取实际第五候选与同批输入；按影响维护有效注册检查，未运行不记通过。
- [x] 实际 Windows Chrome file／HTTP、原版／Mod／事件及手机视口功能验收；44唯一身份及第五候选6帧视觉通过。
- [x] 受影响性能按原口径比较，48唯一导航组原预算通过，分次实际执行和复用依据分别记录。
- [x] 本地15输出正式交付、当前基准与review索引更新，全部读回及两注册交付检查通过。
- [x] 唯一schema3清理及独立before／after核对完成，真实删除与保留统计见最终review和current两份清理记录。

## 执行记录

初始只读审计当时确认：跨季静态说明按各季新播，前端日历未接收当前季节；动物加工由壳映射到 animals/products，规则未归外壳；设备获取已有原生制作材料证据但设备集合主要来自作物路线。该阶段详细契约和覆盖审计尚在进行，正式产物未修改，受影响四页面 P0 导航前测启动。首次 Node 命令路径缺少 bin、进程未启动；随后改用实际 Get-Command 返回的当前运行时路径开始测量，不记为产品或性能失败。

P0 已完成：正式 index20,839,315字节等当前功能基准，完整50比较输入实读、38JSON可解析、两基准gzip实际解压等完整bundle。前批接受构建与功能沿原执行身份继承，不冒称本批重跑。受影响 planting／processing／fish／animals 实际 Windows Chrome file／HTTP、三合法条件场景、每组5次前测完成48组／240样本，普通错误0；精简结果归 `outputs/checks/current/processing-atlases-season-profit-{baseline,performance-before}.json`。四项来源／契约审计及共享职责已登记后开始实施；正式产物尚未更新。

本批将动物已有有限原生机器触发、数量和工时遍历提取为 domain/shared/machine_routes.py，由动物现役 wrapper 与鱼类新规则共同消费。shared 只收明确对象、机器、输入状态及鱼类提供的 flavored 输出回调，不读取文件、环境、中文名、全局条件或领域模块；鱼类 flavored 和售价仍归 fish。共享加工图鉴状态与视图只处理实际共通的筛选、排序、矩阵、明细、表设置与详情，不复制领域金额公式。

统一检查发现现役维护工具 `work/tools/sources/compare_runtime.py` 仍要求来源身份含旧 `susanBonus`，无法读取当前两基础环境模型。本批先登记维护层契约修复：运行时来源比较只接受当前 `sourceId/profile/gameVersion/capturedAt` 身份，原版／Mod 两模型保持；苏珊属于显式事件条件，不再作为场景来源。工具明确拒绝旧 `susanBonus` 字段，不增加迁移或双格式读取。该工具不属于238项产品构建输入，修复及定点工具回归不触发产品重建。

## 本批加工图鉴当前输入与状态合同（第五候选验收通过）

- `data/fish_processing.py` 为新的包内数据适配；只读当前对象、机器、鱼塘及语言证据，输出 `fish-processing-data` schema2，完整事实同源进入独立鱼类报告及嵌入页。没有新增顶层适配 wrapper 或工作 JSON 副本。`equipment_ids()` 供设备图鉴真实消费，`build()` 供鱼类报告真实消费。
- 新事实顶层 `profile:string` 为 vanilla/modded、`inputs:array` 为明确原料状态、`devices:array` 为实际设备组合、`objects:object` 为真实引用物品、`equipmentIds:string[]`/`machines:object` 为真实设备ID及按ID保存的名称、来源与时间条件、`priceEvents:object` 为现役明确事件事实、`scope:string` 为当前范围说明。版本为2；身份和引用非空且必需，拒绝初版schema1，不读取旧无此输入的页面。
- 输入 `id:string` 基于原生物品／鱼身份、品质及明确来源规则构成；`item:string` 原生物品ID、`quality:0|1|2|4` 原生品质、`price:number` 基础g/份、`preserve:string|null` 为原生鱼或原料ID，null表示无保存原料；`kind:fish|roe|pond-product` 区分计算场景；`fishId:string`或`fishIds:string[]`明确鱼塘来源；`routes:array`保留有限解释器的全部合法加工路径。中文label仅展示与搜索。
- 配方身份由输入、各步原生机器／规则／产物／品质及明确辅料ID／数量／品质构成；实际酸奶规则的不同辅料不能合并。金额未在数据适配重复计算：终端基础 `price:g/产物`、`amount:产物/初始原料`、`work:设备天/初始原料`、`fuelDetails:{item,quantity,quality}[]` 分别提供给领域。各步明确 inputId/outputId、投入/产量、随机产量下上限及期望、minutes（游戏分钟）或calendarDays（日历天），不适用的时间字段为null；step sourceRef指向Data/Machines原生rule。
- 共享有限机器遍历只负责原生触发、数量和工时，鱼类明确处理flavored输出；原版特殊鱼饵创建基础价为max(1,float32(原料基础价×0.1)截整)，5–10份与7.5期望分别保留。熏鱼和鱼卵售价由现役Smoking与Pond公开纯规则唯一计算。其他flavored创建基础价由已有作物与新鱼类真实共用的 `domain/shared/flavored_prices.py` 提供，售价职业留原领域。
- AnimalState直接7／animals-v7、FishState直接6／fish-v6；新增独立atlas偏好，filters含原生来源、quality、kind、search、criterion及bestOnly，设备组合、view、排序、列序与显隐另存。原动物products和饲养设备／参数不被图鉴查询修改；所有当前合法选择在完整目录上规范化，部分内容显示不恢复旧键、不迁移配置。
- 新公开出口为AnimalApplication.processing/processingCatalogue与FishApplication.processing/processingCatalogue，结果完整保留allRows、matrixRows、routes及结构化步骤与数值。共享图鉴只挂当前视图当前40行，完整查询仍归应用。仅列设置变动不重建表或关闭设置；同iframe离开图鉴主动关闭详情、设置和手机草稿，已应用偏好保留。
- 外壳公开processing/animals映射animals/catalogue、processing/fish映射fish/processing、processing/devices映射processing/devices；现动物原功能改为animals/products，原生product详情也沿该公开入口定位。外壳不读领域DOM、不计算价格。

定位阶段已通过新Python5例、原动物路由12例、新JS图鉴独立金额与状态检查及新JS语法；这是源码定点记录，不表示正式产物或浏览器验收已完成。实际适配只读检查目前原版356输入/646路线/7设备，Mod789输入/3351路线/19设备。首次JS手写fixture有跨品质重复配方ID，按原生输入复合身份修正；实际适配审计另发现12组辅料变体同ID，产品已加入辅料原生身份并由唯一性守卫拒绝重复，数量不变。

### 候选构建前独立审查追加修复：时间条件与多类别

实际遍历新鱼图鉴原版7／Mod19设备，原版所有设备及Mod除晾晒架外的ReadyTimeModifiers／PreventTimePass均为空，OnlyCompleteOvernight=false、ClearContentsOvernightCondition=null。Mod原生Cornucopia_DryingRack明确Indoors条件×2、室外Rain暂停；鱼塘的古代阿祖尔曼陀罗、古代野生仙女玫瑰、古代甜茶叶有真实消费者。此前新鱼图鉴未透传这些条件，把基准工时／效率当作无条件结果，统一构建前修复，不能放宽效率验收。

初版数据适配为每步增加必需 `timing:{basis:string,indoorMultiplier:number,pausedDuring:string[],sourceRefs:string[]}`，最终schema2将同形同值事实集中到必需machines[machineId].timing，领域按原生ID组装完整步骤，不恢复旧步骤字段：basis为unconditional或outdoors-dry；indoorMultiplier无单位、有限正数，普通设备1、当前晾晒架2；pausedDuring为明确原生天气条件映射，当前只有rain；来源指向当前Data/Machines字段。适配遍历所有实际使用设备，未覆盖的可达时间条件明确失败，不静默忽略。领域按真实每份原料的逐步批次数、minutes／calendarDays及倍数计算 `indoorWork:number`（设备天／原料）、逐步室内耗时与完整基准说明；现 `work/efficiency`保持室外无雨基准，不把室内倍数乘法放到视图，也不新增室内规划开关。矩阵、明细与详情均消费领域完整说明，室外雨天暂停不被伪造成固定日历等待。动物／作物已有事实与数值保持。

原生羊毛440同时由Rabbit（Coop）和Sheep（Barn）产出，首个owner.House不能代表全部来源。图鉴领域结果改为必需 `kindIds:string[]`，为原生来源类别ID的非空去重集合；动物取全部实际owner.House，鱼类取单元素场景集合。共享筛选按所选类别与集合any匹配，同一物品／品质／配方ID不复制行；不读取或恢复旧单值kind。新增回归独立验证440在两类均可查询且行ID相同。

追加修复定位结果：时间适配与领域结果再次实际读取原版7设备（646路线、0条件路线）／Mod19设备（3351路线、仅晾晒架4条件路线），不改变原work/efficiency金额。领域逐步增加baseDays／indoorDays（设备天／批）、indoorMinutes（游戏分钟／批，非分钟制时null）及indoorCalendarDays（日历天／批，非日历制时null）；durationText使用原始时间单位，6分钟／室内12分钟不会都只显示小于0.1天。新Python定点6例和JS图鉴回归覆盖显式暂停／未知条件失败、室内按中间产量缩放及羊毛多类同ID。

最终收口：本地index23,518,234字节及15输出／功能基准已推进，两正式交付检查通过；唯一schema3退出196目标／3,280文件／1,640,720,910字节，残留／错误／缺失0，保留build5精确50文件／38JSON。完整保留／保护、实际before与after及退出用途见最新review和current清理记录。本批实现、验收、本地交付、文档和清理均完成，没有Git提交、推送或线上部署。
