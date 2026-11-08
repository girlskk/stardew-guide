# 锻造玩家文案与技能条件职责

> 类型：历史计划；适用：PC 与当时共同窄屏呈现；状态：按原批次保留；执行结果见正文。

保留用途：锻造玩家文案与技能条件职责的当次需求、实施边界及执行限制。文中的版本、数量、“当前”和命令只对应所述批次；项目现在的状态见[项目状态](../status.md)，现役规则从[架构入口](../architecture/README.md)查询。

2026-10-28同批处理用户连续反馈：锻造列表／详情暴露代码，职业技能解锁与适用条件重复。前置正式24,728,631字节，比较根combat-player-information/build2的52文件。本批本地修复与验收，不自动提交、推送或部署，保留已有工作；不重启R0至R7。

## 实施前合同

schema7／combat-v8和现役结构不变。锻造17原版／20完整Mod操作五分类共同审计，适配对现有name、description、conditionText、stageText、retentionText及递归inputs／results／effects／groups／choices／facilities／variantRules的现役展示文字负责。原生身份、引用、概率、数量、stat、value、unit、targetKinds、requires、sourceRefs及真实适用规则全部保护，不能把代码标识当最终文案，也不能在DOM中删除代码或用通用替换器猜规则。物品中文名以原生qualified ID从真实itemFacts／语言资料取；版本缺陷描述为玩家可理解的实际影响，程序取证保留于现役证据。

所有公式保留精确适用对象、触发方式、随机区间、取整、最低值和上限；内部附魔历史、外观、随机属性等术语改为玩家语义，不改变费用、继承、随机候选及限制。对原生tools分类，Definitions提供唯一中文label“工具”，Model适用对象及Application筛选共用该目录，ID及装备分类不变。

消费者闭包补充：锻造详情的`Model.resultProjection`还消费产出装备的完整效果，因此只改操作文字不能覆盖全部实际可见说明。本批同时精确修正奇械师盾牌`projectiles.text`、术士盾牌`throw-shockwave.text`与岭神戒`companion.text/conditionText`共四个展示叶，由现役`data/combat_equipment`的唯一适配入口负责；不修改其摘要、原生身份、属性、数值、结构化条件或其他装备事实。有限差异仅允许这些明确原生物品／效果ID的四叶，并绑定完整真实生产结果；不放宽为任意装备文字替换。

技能已核实五项unlockText与conditionText由同一生产语句赋相同值，Model列表join、generic详情各自又消费两个字段。职责明确为unlockText拥有解锁事件／配置路径，conditionText只放解锁之后真正额外适用限制；本期五项无额外skill-wide限制，因此后者为空字符串。保留Model组合与View真实消费，验证不同解锁／适用条件均各展示一次，不在视图按相同中文去重，不删未来真正不同的条件。

## 验收与交付

先完成全量审计、生产者／消费者及必要源回归，再统一构建。实际候选验五锻造分类和技能条件，原版／Mod、PC／390px触摸、file／HTTP；没有原版专用工坊和独立技能时验合法不适用回退。所有操作详情、筛选标签、名称、材料／效果／费用／设施／继承／条件共同覆盖。性能仅测这些入口，原预算保持。完整有限差异保护38业务模型中的36非战斗、10非战斗页面与12报告，战斗仅精确display字段白名单，完整源码／资源／外壳绑定，禁止source overlay冒充交付。

接受后现役adapter更新15本地输出与完整index／2gzip基准，当前严格读同批正式。临时探针／截图／比较脚本／旧比较集按唯一schema3原生Plan、独立before、一次Apply、预载after清理，保留下一批真实52文件。

当前：2026-10-29收尾完成。单次统一构建24,729,016字节／62.773秒，实际48唯一功能身份／14图、20组原预算性能、完整有限差异及正式strict通过。15本地输出及完整基准已推进，唯一Plan／独立before／一次Apply／预载after通过，113目标／723文件退出，52当前比较集保留。事实7／偏好8不变，没有提交、推送或线上部署。完整执行与检查消费者修正见[验收记录](../review/forging-player-text-2026-10-28.md)。
