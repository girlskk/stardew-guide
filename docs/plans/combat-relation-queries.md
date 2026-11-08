# 战斗关系查询、来源行与比较差异

> 类型：历史计划；适用：PC 与当时共同窄屏呈现；状态：按原批次保留；执行结果见正文。

保留用途：战斗关系查询、来源行与比较差异的当次需求、实施边界及执行限制。文中的版本、数量、“当前”和命令只对应所述批次；项目现在的状态见[项目状态](../status.md)，现役规则从[架构入口](../architecture/README.md)查询。

2026-10-27，依据本批需求沿现役适配、领域投影、应用状态及统一视图维护。前置正式index24,598,881字节，前置52比较输入为combat-query-comparison-skills/build3；保留已有工作，不提交、推送或部署。R0至R7保持完成。

## 合同与职责

- 数据与规则证据保持当前schema4。现有melee.weaponType是原生整数0／1／2／3；按已证MeleeWeapon.ReloadData的0→运行时3规则，筛选ID采用'3'剑（raw0／3）、'1'匕首、'2'锤／棍棒，raw值不改。当前全部原版回退记录的类型与其Mod顶层值相同，不为未来快照预加双读或别名。
- 偏好直接schema5／combat-v5，只有equipment:melee新增weaponTypeId，默认all，不恢复旧配置。比较highlightDifferences属现有每类临时篮，新增highlight动作和布尔enabled；清空／环境重建／释放清除，inactive不突出。Model按raw stat／unit、原生动作、结构化效果和明确机制值判断differingColumnIds，不从DOM或格式化文案反推，不把身份／来源／获取列作为属性差异。现有部分effects的概率／持续时间只在作者原文中，故raw effect.text也统一参与显示差异，不解析文案或用作实体身份；仅译文不同也可能突出，后续应由结构化机制字段解决，本批不扩事实契约。
- Application.query在locations支持临时monsterId与rewardItemId，均为空串或原生ID，单选、不保存；两者同时指定按实际monster/location/reward交集匹配。候选来自当前完整环境相应关系全集，区域独立奖励不能冒充任意怪物奖励。主表和详情的匹配项在并列概览最前，只调整展示顺序，不改行排序、概率或事实数组。
- Model.promoteEntityPreview按明确selected IDs提供怪物奖励／地点及地点怪物／奖励概览；通用奖励命中不能误称怪物直接奖励。其他模块只有料理原料反查存在同类正向实体单选：按已有native匹配slot优先显示，原料Facts／配方槽顺序、数量／类别原文不改；间接依赖也沿已证slot关联。排除料理、食物＋饮品、食用／Buff顺序、自由文本搜索和多选设备不重排。
- Model.monsterLocationRewardSummary(data,monsterId,locationId)成为两方向“本地点奖励”的统一轻量投影。怪物刷新地点表与地点怪物表都调用同一入口，点击均打开同一monster-drops私有详情并携原生locationId及当前奖励；它们表示同一pair的真实奖励范围，不是全怪物奖励或全地点奖励。
- Model.monsterSlayerRows按slayerRewards.monsterIds建立相关讨伐目标，提供目标、所需击杀、奖励和领取条件；不拿当前存档进度裁剪，不把随机掉落当讨伐奖励。View显示结构化表并允许查看实际目标／奖励。
- Model.itemDropSourceRows(data,itemId)按实际monster/location pair一行，同怪物多个地点分别列；原生复合ID包含item／monster／location与明确来源kind。字段monsterId／locationId可空，空值明确区分区域独立与未收录关联，不当作全怪物／全地点。每行完整数量／概率／case沿唯一奖励查询提供，多个情况不相加，复杂内容按需展开；不能为每一行提前重新计算全局来源。装备名称和获取入口复用同表，不再在固定物品详情重复物品作为唯一行。来源表沿现有atlas交互按40行分页，仅当前页读取惰性displayCases；多情况明细按展开创建，翻页释放本页监听／测宽，私有history.itemSourcePage与折叠、焦点及滚动一并恢复。总来源与原生case不因分页裁剪。
- Model.locationDetailRelations(data,locationId,monsterId='',rewardItemId='')给明确范围的monsterRows／rewardRows与候选。View私有history增加monsterId，与既有rewardItemId／locationId、展开形态、焦点和滚动一起传递恢复；名称详情、怪物／奖励两子入口和下钻均不丢原查询。搜索复用当前search-choice单选交互，不增加公共路由、持久化或第二套关联实现。

## 呈现与验收

当前为合同与实现记录，已完成同批构建、验收、本地交付与清理；定点模型检查不替代正式产物、浏览器、性能、严格及清理验收。前置正式文件与比较输入尚不作为本批已交付结果。

近战类型与现有普通筛选并排，PC即时／手机草稿应用取消。比较仅active时提供“突出不同属性”选项，按语义列ID加标记，排序、隐藏／移动列和退出比较后状态正确。新控件放现有分组或div region，避免主section归零样式吞掉留白。

先完成审计、生产消费与定点用例，再统一构建。覆盖两环境、file／HTTP、PC／手机模拟，验证选中项优先、实际交集、相关讨伐、两方向pair等价、黑暗剑多地点／通用饰品／区域与未知来源、全部原生类型／复选草稿、typed差异／null／排序／列设置、地点两搜索与多级返回。只测本批受影响详情入口性能，原预算不放宽。

完整原生数据、数值与规则应保持；非战斗只允许料理查询显示投影的明确资源变化。最终正式文件、完整基准、当前严格、唯一schema3清理及独立读回分别记录；接受后整组替换52比较输入，退出候选、冻结副本和临时操作附件，不为文档或验收修正重跑全套。

## 完成记录

最终候选2正式24,624,836字节。七个不同核心登记通过（候选1七、因view修改候选2相关五），料理模型与两个新registry合同定点通过；104不同浏览器身份最终接受，实际150执行按128通过／22检查适配与诊断失败保留记录。16组受影响性能沿原预算全过；38模型／12报告不变、完整资源白名单及当前严格26负控接受。15本地输出、完整基准／两gzip、唯一schema3清理及独立after分别完成，当前52比较输入为combat-relation-queries/build2。详情与原生宿主策略after观测时点见[review](../review/combat-relation-queries-2026-10-27.md)。未提交、推送或部署。
