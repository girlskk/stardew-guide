# 搜索命中与奖励详情呈现统一

> 类型：历史计划；适用：PC 与当时共同窄屏呈现；状态：按原批次保留；执行结果见正文。

保留用途：搜索命中与奖励详情呈现统一的当次需求、实施边界及执行限制。文中的版本、数量、“当前”和命令只对应所述批次；项目现在的状态见[项目状态](../status.md)，现役规则从[架构入口](../architecture/README.md)查询。

2026-10-27。前置正式index24,624,836字节，前置52完整比较输入为combat-relation-queries/build2。本批属于现役边界内维护，保留用户工作，不提交、推送或部署；实现、构建、验收、本地交付及唯一清理分别登记。

## 原因、职责与合同

- 自由文字按当前trim及不区分大小写的整段literal includes匹配，不新增分词、模糊评分或不同模块搜索语义。shared/search-text.js与css只拥有纯文本匹配、稳定优先和安全Text／mark渲染；领域以显式原生记录提供并列显示副本，视图只突出实际文字，不从DOM、名称或格式化列反推业务值。两技术资源接显式构建输入、各内页和独立报告的真实消费者，保证model前加载且每页一份。
- 原生已选ID优先，其次自由文字命中的并列预览，其余保持原序；用户行排序、计算、配方步骤、季节、品质、食物＋饮品及Buff执行顺序不变。完整字段不为置首而按中文标点拆解。高亮不得innerHTML拼接、破坏图标／链接／数值排序或隐藏命中的尾部实体。
- View私有详情继续携原生地点／怪物／奖励与自由搜索文字、展开、页码、焦点和滚动。删除额外查询参数说明区及其独有样式／检查；合法条件直接显示在详情搜索控件中，文字用于命中呈现，不增加业务身份或公共路由。无当前存档进度裁剪。
- locations主表默认呈现明确的“进入条件”，消费entryText／entrySourceRefs；刷新背景单列为spawnContextText，不能用原accessText的刷新文字冒充入口门槛。没有证据写未收录，不臆定无门槛。当前合法列设置继续按约定保存；只有实际结构变化才升级偏好，不恢复旧结构。
- Model.monsterDetailQuery(data,monsterId,{locationId,rewardItemId,sourceKind})复用现役relations，与locationId及明确范围共同提供刷新地点行、实际奖励行及局部完整候选。怪物刷新地点详情具地点／奖励双单选实时搜索；怪物奖励详情具地点／奖励搜索与实际掉落地点列。候选与奖励关联按真实drop范围，未知地点不扩为全地点。所有临时查询不持久化。
- Model.rewardTablePresentation(data,row,{kind,monsterId,locationId})唯一提供dropMonsters／dropLocations、区域独立及未知标识、数量／概率／条件摘要、共同段落、caseGroups、probabilityRows及variantGroups；不得重新相加互斥情况、拿刷新全集冒充奖励地点或按中文分号切规则。probabilityRows按原生case及真实怪物提供明确概率，区域独立怪物为空；variantGroups保留全部native成员和rule IDs。概率仅消费现役typed机制／已证百分比，条件概率和固定配置不得冒充击杀概率。共同文字只显示一次，完整原生case／rule／variant成员仍可查，展示去重不改变原生规则和数量。
- 地点奖励表新增“掉落怪物”，常见分情况直接按怪物展示已证概率；怪物奖励表新增“掉落地点”。两者不再提供嵌套“查看掉落来源”目录，相关怪物／地点本身可点击。装备获取详情继续保留逐怪物／地点来源表，不混淆固定物品来源与奖励查询。
- 技能主表展示有限实际5→10职业名称及前置摘要；完整树仍在已有详情中。等级解锁沿已存在native recipe／operation／item关联提供明确结构化引用，点击复用现役实体详情。作者说明不能按中文名称反查物品；配方占位ID和缺失关联先核对证据，无法证实的保持文字，不伪造链接。若数据合同扩展，直接采用新schema，无双格式恢复。

技能审计确认两项现役采集错误与本需求直接相关：弓配方的占位产物0不能链接为(O)0杂草；奇械师与圣骑士等级说明被采集器混入对方作者key。适配按各自原生GetExtraLevelUpInfo和作者资源恢复正确说明，不改冻结capture或职业规则。事实直接schema5，levels[].unlockRefs为required非null数组；单项id/kind/itemId/recipeId/operationId/sourceRefs，kind仅recipe-output或equipment-option，itemId为已证现役qualified ID，另两个ID按kind分别为原生键或null。稳定复合id由skill／level／kind／recipe或operation／item组成，sourceRefs非空。初审覆盖28可靠配方输出与4盾牌；无证据的弓产物保持null并说明，不能猜原生武器关联。content-model随当前内容依赖投影引用，缺详情的法术等不造第二套详情。初始偏好结构未变；用户追加组合行与平级怪物列后直接采用偏好6，事实格式无旧schema读取。

## 验收

先汇总所有生产者、消费者与必要定点回归，再统一构建。验证6模块自由搜索的大小写／中文／literal特殊字符和安全高亮、尾部匹配置首、原始顺序与数值保持；实际原版／Mod、file／HTTP、桌面／390px触摸模拟覆盖新搜索、空结果、下钻／返回、释放／恢复、条件列、分支摘要和既有装备详情复用。奖励覆盖不同怪物／地点、通用条件、固定配置、未知来源及重复变体，保留完整原生规则和不相加口径。

性能仅测本批受影响入口，沿原预算。最终比较保护非业务变更，数据改动按具体原生字段白名单核查；当前严格读取同批正式产物。完成后完整基准与52比较输入整组推进，临时候选／冻结副本／截图／诊断由唯一schema3工具清理，配置宿主策略在执行前读取并保留实际时点；不创建备份或hash。

当前状态：实现、实际产物验收、本地交付与唯一清理均已完成。

## 同批追加：主表按地点与怪物组合逐行

用户最新明确地点中10种怪物应为10行、怪物在10处地点应为10行。locations主表以['location-pair',locationId,sourceKind,monsterId]为稳定行身份，monsters以['monster-pair',monsterId,sourceKind,locationId]为稳定行身份；主实体entityId仍为真实地点／怪物ID，不能因重复主实体而丢行、错误打开第一条或跨地点取奖励。筛选、行排序、分页和概览均基于组合；locations新增平级monster语义列，旧复数monsters列退出，偏好直接6／combat-v6，事实仍5，不恢复旧列配置。

sourceKind显式区分monster（已知pair）、unlocated（怪物明确但地点待补充）、regional（区域独立）、empty（地点缺怪物资料）；通用详情或用户明确清范围才使用range。monsterDetailQuery和locationDetailRelations消费明确范围，已知pair无奖励仍保留，未知与区域行不能回退全怪物／全地点奖励。主表名称、怪物／地点与奖励入口都传该行的原生pair和sourceKind，私有history恢复；控件主动改范围时才变range。区域独立奖励及尚未关联资料明确单列，不为每只怪物复制。

进入条件审计另发现旧locations.accessText多数实际承载刷新机制（如秘密树林每日格子尝试、农场夜间生成），不能直接改列标题当进入条件。本批适配将真实刷新背景保留为spawnContextText，入口条件沿当前来源单独核实为entryText及明确来源；无证据即明确未收录，不臆定无门槛或从当前玩家进度推断。该字段变更及具体已证实体随后按原生ID登记白名单，旧字段不双读。

入口字段最终覆盖：原版12／Mod37地点，当前冻结证据均不足以证明完整进入门槛。每个location required entryText明确“进入条件未收录”，entrySourceRefs为空数组，spawnContextText保留原accessText原文、旧键退出；不得无依据写“无限制”。刷新／怪物／掉落／工艺／职业数值本身保持。需要真实入口条件时另批采集证据，不把本批结构迁移当快照升级。

## 完成记录

2026-10-28正式24,679,923字节，本批四候选按实际问题收口：C2鱼类文字读取／C3料理摘录／C4鱼类可见列显示签名；业务变更边界与版本复用均有精确全量范围报告。104不同功能身份最终接受，登记实际150次（120pass／30首次或复测失败），另一个可见性探针及视觉观察单列；40组受影响性能原预算全过。36非战斗模型不变、两战斗原生白名单、六MD与六HTML严格资源规则、当前严格26负控通过。15本地输出／完整基准／两gzip、唯一schema3 Plan及双before／一次Apply／独立after分别完成，清2854文件／1,331,214,581字节（含7退休browser），52比较文件精确保留build4，残留错误缺失0。完整事实与入口缺口、检查适配及实际source版本见[review](../review/combat-search-details-2026-10-28.md)。没有提交、推送或部署。
