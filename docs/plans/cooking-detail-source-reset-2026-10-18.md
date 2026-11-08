# 料理详情直接展示、商店来源辨别与搭配重置

> 类型：历史计划；适用：PC 与当时共同窄屏呈现；状态：按原批次保留；执行结果见正文。

保留用途：料理详情直接展示、商店来源辨别与搭配重置的当次需求、实施边界及执行限制。文中的版本、数量、“当前”和命令只对应所述批次；项目现在的状态见[项目状态](../status.md)，现役规则从[架构入口](../architecture/README.md)查询。

本页列出的 `outputs/checks/current/` 路径是当时输出位置；同名文件可能已被后续批次覆盖，不能据其现在的内容追认本批检查。

2026-10-18。状态：本批实现、受影响功能与视觉验收、正式本地交付、current-strict、文档和统一清理／删除后独立读回均已完成。R0至R7保持既有完成身份；无Git提交、推送或远端发布。

## 后续：配方学习条件呈现（已完成）

2026-10-23，用户指出炮塔鱼寿司详情把“Recipe Book Accessibility = True”当作内容启用条件，要求同时核查其他料理。原生配方为Cornucopia_NigiriSushi，炮塔鱼是原生风味投入变体；关联和修复以recipe/action/item ID定位。

审计已证实食谱书无障碍配置只切换界面。同一原生教学action的普通无When分支和无障碍替代分支都执行真实MarkCookingRecipeKnown；两者是可替代证据，不能把后者When拼为共同学习前置。全目录另有安装内容档位及跨Mod依赖，需要保留真实限制并提供来源可核实的中文，不能统一删掉条件或按采集者当前配置裁剪学习方式。

本次保持既有data／render归属：学习条件适配接收明确native condition、patch事实及本地化目录，输出展示label／conditionLabel；render把同一结果交给详情和原料来源消费者。真实OnItemUsed、唯一正向ITEM_ID Input及当前配方MarkCookingRecipeKnown共同关联原生物品，统一表述“使用「本地化物品名」学习”，不按名称或ID前缀猜书籍类型。仅略去已经表达的相同Input，保留其他真实GSQ；瓶装食谱的每次使用保护规则保持。raw condition、来源引用、实体身份、配方成员、数值、schema5和偏好均保持，不增兼容、通用解释框架或新模块。

实现、全目录功能检查、21正式本地输出、current-strict及唯一schema3物理清理均已完成。全目录发现267条裸条件（Mod／苏珊各相同267个原生配方）：245条食谱书无障碍替代、1条皇家蜂蜜吐司SVE表情替代、21条真实扩展课程；前246条不再误列前置，21条改为明确中文。另88条原先笼统的物品教学标题也经真实动作验证后改善，共355条学习记录展示变化、333个标题明确使用物品。普通与金星／风味共享同一原生学习来源，炮塔鱼握寿司显示“使用「食谱书：山峦秘语」学习”。原料来源35条派生学习文字同步；45条瓶装食谱保护说明和reset引用保持。

同一native origin的authored补丁全部合并后才生成条件摘要，避免扫描顺序影响OR含义；任一无When来源免除其他替代界面gate，但native GSQ仍保留。当前唯一真实only-conditional为CR/WorldTraveler_Extended:true，说明开启环球美食家、更多作物的扩展作物／扩展树／草药包以及更多花卉／工匠设备；三枚配置派生标志不冒充需收取的剧情信件。新出现且未适配的真实条件明确拒绝生成，不泄漏技术键或静默当作无条件。

一次fresh构建83.805秒，正式index40,796,379字节。独立有限比较12.175秒：51份模型原字节相同，3份料理模型仅允许上述学习label／conditionLabel及真实引用传播；其他12内页、18完整报告及全部非展示字段相同，87业务JSON和114内嵌完整表核对。必要25例由首轮24通过及修正测试book origin后单例续跑组成（26.036秒＋含setup续跑7.508秒），不重复已过24例。原错误把Mountain写Archipelago属于测试断言；纯catalogue比较层次差与有限检查器漏work/pylibs的json5搜索路径均仅改检查，不改产品或重建。

三场景实际学习目录审计通过，保护全部原始When、query和native teaching事实；3项注册产物／渲染检查2.418秒通过。Chrome155.0.8059.85，Mod×file／HTTP×PC1366×768／手机390×844触摸模拟共4身份10.567秒全部通过，每身份仅打开炮塔鱼握寿司、真实扩展课程与皇家蜂蜜吐司三处实际详情；page／console／request错误0。不是真机，没有本轮餐搭／列设置广覆盖或性能采样。

21正式输出逐字节读回，当前功能基准index及3gzip实际解压同步。正式current-strict一次76.854秒通过，含完整正向源绑定及559负控。唯一原生PowerShell5.1.26100.9711 schema3工具完成Plan→独立全部before→一次Apply→预加载代码独立after：161缓存目标／841文件／378,630,295字节退出，75保留／292保护／excluded0／内置6完整，残留、错误及缺失0；空1／单154／多6目标的范围、祖先后代、reparse、类型长度目录和Plan集合核对完整。删除前实读21候选及648冻结副本，删除后.build精确75文件／57JSON、18报告、2回执、3gzip、正式index与基准和223生产／入口完整。宿主effective Restricted、五scope Undefined，固定入口成功，无拒绝、重试、策略／ACL修改或待人工删除项。

当前75比较输入为work/.build/cooking-learning/build，下一接受批次整组替换／删除。Git HEAD保持a684747，未提交、推送或更新线上。精简结果见当前总账（当时输出已退出：`outputs/checks/current/cooking-learning-validation.json`）、严格检查（当时输出：`outputs/checks/current/architecture-semantics-validation.json`）、清理复核（当时输出：`outputs/checks/current/cleanup-verification.json`）及[审查](../review/cooking-learning-2026-10-23.md)。以下为前置批次执行记录，历史数字不回改。

## 范围与原因

1. 料理详情的制作原料直接展示，去掉外层配方与内层“可用食材与前置制作”的展开／收起。直接创建真实候选列表，保留必要列表滚动、来源入口及前置配方；不引入虚拟列表或解锁框架。详情历史只保存仍有效的原生选择、变体与滚动，退出无消费者的展开快照、toggle监听及key。
2. 全量核查原料来源重复商店标题。初审在Mod的1084条shop来源中发现143条泛称、27个不同原生商店；174种原料有同标题，87条显示事实相同却有不同原生offer。恐龙蛋包括真实不同商店、独立随机槽；不能按中文标题合并或直接删掉。不仅处理用户举例。
3. 外部“重置搭配条件”退出，目标属性与权重弹层footer增加“重置”。它恢复现役pairing默认范围：清空目标、权重回1，应用时恢复整种料理及具体变体排除。普通修改目标仍保留排除。重置仅改临时草稿，应用才一次提交／计算；取消、外点、Escape、离页与释放丢草稿，不改变已应用偏好、存储和结果。重置后无目标直接应用保留原有排序；重新选择目标后应用沿现役weightedScore降序。普通筛选、全局条件、列及原料选择均保持。

## 所有权、输入输出及边界

| 层与生产者 | 输入与输出 | 真实消费者与约束 |
| --- | --- | --- |
| data／render来源适配 | 真实Data/Shops、offer、调用及语言配置与同批模型→明确原料来源事实 | cooking_ingredient_sources、应用与详情；原生shop／offer身份关联，不以中文去重，不猜译；随机供货与确定供货区分，保留实际条件、报价、品质、库存和来源依赖 |
| cooking view／template／CSS | 现役公开recipe／ingredientSources／pairing与临时草稿→直接原料列表、同页来源、内部重置 | PC与手机共用，原生ID按钮／历史／scroll及停用释放保持；删除无消费者折叠及外部reset链 |
| state／application | 原生目标与权重／排除→当前偏好和查询 | 不新增偏好字段或版本；clearExclusions仅存在弹层临时草稿，不能写入存储；不改变匹配集、加权和真实Buff规则 |
| build／验收 | 唯一显式生产输入→同批index和18报告 | 新目录统一构建；先有限业务接受再本地21输出和3gzip推进，最后current-strict；不覆盖源码冒充实际产物 |

来源数据直接升schema5，SourceFact仅增加必填`shopId:string|null`：kind=shop时为真实Data/Shops原生ID，其他kind必须null，无单位，来源为对应原生shop记录。其余六字段保持；不增偏好版本。当前Python生产者、JS契约、Model/Application和当前Python/Node readers、实际检查及夹具一次切换5，退出4读法，不留双读。shop事实label为实际配置店名本身，供应方式、随机／固定、购买／兑换／领取作为明确details；两处现役shop_display_name消费者同批核对。shopId由视图直接消费以分组，不反解复合ID、标题、details。每条offer先按明确内容依赖过滤，再按原生shop分组，不能把可选offer的内容依赖合并成全部必需。不同原生随机槽或条件记录保持独立，可用展示序号辨别供货条目，不能把序号当身份；只有真实重复原生记录才按其ID去重。

语言审计发现部分SVE店主不在Data/Characters且当前汉化只提供商店台词，个别ES地点DisplayName本身为缺翻译占位。不能自译人名／颜色或把占位当中文。现役localization helper只在实际配置NPC、店名、地点或台词引用有明确原生关系时取文字；未提供店名时如实标明，以已知台词／地点／所属来源辅助，仍无法区分时仅辅助列原生商店编号。编号不冒充店名，不裁剪已知供货，不用当前存档判断。helper实际调用与必要返回形式按真实消费者同批更新，不另造通用翻译框架。

独立核查现役PerItemCondition六类均由逐候选purchase_matches处理，未发现静态类别限制遗漏，不改shared query或原料候选成员。普通蛋176并不在古物池；恐龙蛋107确在同一古物商店Group1和Group7两个原生随机槽，AvoidRepeat与库存3分别保留。标题重复不等同重复记录，本次不删这两个合法机会，也不依据个人进度判定出现与否。

## 验收与退出

### 同批追加：作物生长与获取合列

用户追加要求该页“初熟天／复收”与种植规划合成相同一列。保留语义列ID`growth`、number／day，标题统一“初熟/复收天”，数值排序继续用初熟天原值；退出该角色的`production`列定义，木本视图自己的production列继续保留。普通作物显示`初熟天/复收间隔`，单收为`初熟天/单收`；灌木斜杠后保留其真实“每月…日”产出日，不能为合列丢掉已知资料。Python report生成、column_options及JS应用的growthText、语义列目录同批切换，独立／内嵌HTML和收益分析MD一致，raw周期／产量／价格／身份均不改。

作物列目录改变，偏好直接schema6与唯一crops-v6键，不迁移v5；当前合法v6选择照常保存。页面模型schema2和views1无结构变化，不升其版本。必要生产者为report.py、render/crop_inputs.py、crops/columns.js、application.js、planting-state.js及storage.js；相应独立列契约／状态和真实控件检查更新。有限门禁对3个planting完整页及6个实际变化报告（全表HTML／收益分析MD）精确接受growth合列，其他9非料理非作物页、12报告及所有51非料理raw仍保护；新增作物prefs6是明确合同变化，无历史兼容。

源码冻结后统一构建；独立来源夹具覆盖用户例子及全量泛称／重复标题分类，原生不同shop、不同offer、随机槽、条件报价、内容包依赖与中文配置。真实浏览器覆盖三场景file／HTTP、PC与手机触摸模拟：原料无折叠、全部真实按钮可用、同页来源返回／滚动、内部重置与继续选择、应用／取消／外点／停用、排除恢复及不相关偏好保持；必要截图逐张查看。只执行受影响登记与实际检查，不重跑全历史或新性能样本。

有限比较完整保护51非料理raw、12非料理完整页及18报告；料理除明确来源事实／数据合同增量外所有原生实体、价格、恢复、Buff、配方、变体、条件和关系保持。新增来源改变须按原生记录列明，不整段忽略ingredientSources。严格门禁读推进后的同批正式产物，覆盖实际完整数据、资源及破坏性负例。

交付后经唯一官方schema3工具Plan、独立全部绝对范围／祖先后代／reparse／保护／Plan快照before、Apply及预加载after清理前置75和本批无后续消费者缓存。仅保留当前75／57JSON及current精简结果；删除前实际读21候选与冻结输入，删除后读正式产物、保留bundle／gzip和现役输入，明确继承已删除副本证据。未执行项不记通过，失败区分产品、夹具与工具，文档与清理不触发产品重建。


### 同批追加：按使用者本地列配置设定全部默认

用户明确要求所有表格默认列顺序及显隐以当前本地手动调整为准。已只读实际Chrome Default的file://来源，按CURRENT指向的live manifest、SST与WAL、原生key和最大sequence取当前五域配置，校验CRC32C并确认读取期间manifest／WAL稳定；只提取列字段，不把筛选、职业、事件、设备开关或料理排除写入默认。实际当前正式入口采用crops-v5、processing-v4、fish-v4、animals-v4、cooking-v5的modded列选择，明确一次性制作新静态产品默认，不成为旧键读取／迁移路径。记录覆盖22类语义表；同一角色的四季表共用其原生角色默认，三场景按实际列目录投影。生长与获取合列剔除production，growth保留用户原位置。没有本地记录的新列保留现役默认可见并追加到已知默认列之后。

领域各自持有静态原生列ID的order与hidden；shared/semantic-columns增加小型纯applyDefaults(definitions,{order,hidden})及defaultVisible(definitions)接口，前者输出每列明确defaultOrder与boolean defaultVisible，固定身份列始终可见，后者只读取显式定义。五域定义生产者、State缺值默认和共同表格设置内恢复默认共同消费该合同；shared不读具体领域／DOM／存储。合法当前选择仍保存恢复；仅默认值变化不升偏好版本，作物本批目录合列仍采用已声明6，其余现役版本保持。表格设置恢复只改列序／显隐，不重置排序或业务条件。没有新增目录、构建输入或第二份默认实现。

候选2的既有通过按真实执行身份保留为前置证据，不冒充追加默认后的最终产物通过。源码完整冻结后新鲜构建，新增有限门禁逐列比较采集的22类默认及三场景目录投影，并保护同批候选2的全部54模型、业务与来源事实、18报告的非列语义和显示内容；最终实际产物覆盖首次默认、当前合法选择恢复、恢复默认、显示隐藏列和既有功能交互。清理与正式交付均待追加完成后进行。


## 最终执行与本地交付（已完成）

当前[料理详情、原生商店来源与默认列设置](../plans/cooking-detail-source-reset-2026-10-18.md)已完成实现、受影响功能验收、正式本地交付、current-strict、文档及统一清理／删除后独立读回。正式index为**40,309,060字节**，最终构建81.564秒；比较root为`work/.build/cooking-detail-source-reset/build3`的75份（54模型、3完整bundle、18报告）。料理数据schema5／偏好schema5，作物偏好schema6／crops-v6，其他模块偏好4，页面模型2／views1保持；每场景215项生产输入，不兼容旧数据或设置。22类表的默认列序／显隐按用户授权采集的真实本地列字段静态固化，当前合法选择继续保存恢复，共同恢复默认使用领域定义的defaultOrder/defaultVisible。

17个不同受影响功能登记、料理实际产物41子项通过；54个不同浏览器身份（PC30／手机视口与触摸24），全部54个实际执行最终candidate3，未把较早候选重标为最终，视觉6张最终帧已逐张查看。所有结果保留真实候选身份，页面／控制台／请求错误0，无源码覆盖、真机／HTTPS或新性能采样声明。

推进前业务接受分两段实际执行：前置料理来源／初熟复收合列门禁35.138秒／19负控；本地默认列追加门禁37.884秒／9负控，分段共28次实际负控拒绝。追加保护54raw和9份Markdown原字节、15页及9份HTML除8个完整源模块外每字节一致；前置允许的料理显示、来源和合列增量仍保持其单独实际身份。645冻结输入在删除前比较，21正式输出index最后替换并逐项读回，基准index与3gzip实际解压已推进。正式current-strict实际63.800秒通过，553个负例拒绝；15完整页／210有序表／132业务JSON。

唯一schema3清理221目标（217缓存＋4精确旧query-controls结果）、1,985文件／764,538,783字节删除；保留75／保护109／排除0／内置6，残留／错误／保留保护缺失均0，删除后物理.build精确75份／57JSON。删除后重新读取正式index、18报告、2回执、3gzip、215当前源及588料理／22语义证据；已删除候选21输出与冻结副本比较仅继承before证据。未提交、推送或远端发布。

当前料理数据唯一schema5，偏好schema5／cooking-v5；三表四子入口，真实配方、恢复、售价、品质和Buff规则保持。catalogue.ingredientItems与exclusionItems均为显式{id,label,description,sourceLabel,disambiguationId}目录；description与名称均取实际多语言配置，来源／描述仍同名时才辅助显示原生编号。搜索展开完整合法目录、输入只属临时呈现，提交始终为原生ID；原料用法直述配方直接需要此原料或需先做成其他原料。制作原料直接展示，无外层配方或内层候选折叠；来源复用同一详情dialog及原生选择／变体／滚动返回，不跳页或改筛选。SourceFact必填7字段id/kind/shopId/contentPacks/label/details/sourceRefs；shop记录的shopId为真实Data/ShopsID，非shop记录的shopId为null。先逐offer依赖过滤，再按原生shopId分组；不同店同名不并，同店独立随机槽不删。店名取实际配置，缺名时明确标识并用实际台词及辅助编号辨别，随机供货不保证出现，抽取数量与库存分开。目标弹层内部重置只改草稿，应用时一并恢复目标／权重及整菜／变体排除；取消／外点／Escape／离页不变，普通筛选和其他规划保持。搭配详情仅用‘暂不使用此料理’排除实际变体，普通／金星互不影响；主页面整菜排除仍覆盖全部品质。全部目标最终正值匹配、默认1的正安全整数权重、原始值加权排序及40行DOM分页不变；8项高级默认折叠，不改变已选权重和计算范围。共同表格设置为单个即时小弹层，列显隐／移动／内部默认恢复即提交，外点／Escape／离页关闭；普通重置仅恢复当前局部筛选，保留其他规划，手机使用现有草稿。目标弹层外即时重置、原料折叠历史及无消费者entityLinks导航退出。

22类表格的默认列序和显隐按2026-10-18T13:04:40.343254+00:00对当前正式Chrome的5个modded现役偏好键只读采集固化，其中作物当时为v5；此次用户明确授权的一次性采集只取列字段，不含筛选或其他规划。领域静态目录仅保存原生列ID的order/hidden，shared的纯applyDefaults(definitions,{order,hidden})与defaultVisible(definitions)使定义显式提供defaultOrder/defaultVisible；State缺值与表格内恢复默认消费同一合同。defaultOrder为整数、无单位且非null，defaultVisible为布尔值、无单位且非null；来源为本次22类静态原生ID目录，适用于全部三场景，偏好与数据字段形状不变，不新增模块。物理定义数组顺序不变，固定列始终可见，未知新列按原默认序追加且默认可见；当前版本合法列选择仍保存恢复，不读取采集文件或旧键。料理偏好5、作物偏好6，其余模块偏好4；不为默认值另升版本。

当前证据见总账（当时输出已退出：`outputs/checks/current/cooking-detail-validation.json`）、功能登记（当时输出已退出：`outputs/checks/current/cooking-detail-checks.json`）、浏览器（当时输出已退出：`outputs/checks/current/cooking-detail-browser-validation.json`）、有限业务接受（当时输出已退出：`outputs/checks/current/cooking-detail-business-comparison.json`）、strict（当时输出：`outputs/checks/current/architecture-semantics-validation.json`）、交付（当时输出：`outputs/checks/current/deployment-validation.json`）及清理读回（当时输出：`outputs/checks/current/cleanup-verification.json`）。
