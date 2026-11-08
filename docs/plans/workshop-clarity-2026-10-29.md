# 专用工坊选择与结果对应

> 类型：历史计划；适用：PC 与当时共同窄屏呈现；状态：按原批次保留；执行结果见正文。

保留用途：专用工坊选择与结果对应的当次需求、实施边界及执行限制。文中的版本、数量、“当前”和命令只对应所述批次；项目现在的状态见[项目状态](../status.md)，现役规则从[架构入口](../architecture/README.md)查询。

2026-10-29用户授权地下熔炉两工艺共同说明＋选项表，并指出逐级生命说明泄漏方法名。本批前置正式24,729,016字节，比较集work/.build/forging-player-text/build的52文件；保留既有工作，不自动提交、推送或部署。

## 实施前合同

仍为data适配→纯Model→Application现役筛选→View统一表格／详情。两工艺使用共同展示构件，按明确workshopKind选择布局，不从中文、DOM或列位置识别工艺。外壳及其他锻造分类不改。主页面每工艺呈现共同说明及选项表，详情复用同一渲染器；盾牌名复用既有原生item详情，材料名复用物品详情。来源、文字、效果、适用对象现役筛选确定可见工艺，工艺内保留完整候选及条件，不能按当前人物等级裁剪。

事实直接schema8，不读取旧事实；偏好结构8保持。所有操作新增workshopKind:string|null，仅两项分别为weapon-modification／shield-conversion。工坊inputGroup明确selectionRole:material|destination、unlockRequirement:{skillId:string,level:integer>=0}|null、effectStatus:{kind:inactive,text:string}|null；各choice同样提供unlockRequirement和effectStatus，只有已证未生效者才声明inactive。这些字段为原生规则的显式适配，skillId使用真实原生ID，level无单位、非负整数；无要求或无特殊状态用null。来源沿现役sourceRefs，不重复规则证据。其他操作无新增选择元数据。

盾牌：交付物来自原生targetIds，数量由原生inputs声明为1；目标来自destination组choices与resultIds，等级取明确unlockRequirement，列标题为“所需圣骑士等级”；不得把目标quantity当投入数量。共同说明完整呈现不选同款、免费、原盾被全新盾替换且不继承附魔等规则。表中目标链接现有装备详情，不复制属性效果。

武器：按原生组及明确等级排序展示合金2／宝石4／涂层6级。每槽保留optional、所有候选、明确数量、原生效果和限制，每槽一种或留空且三槽可同次处理。Model仅将现有group／choice／result建立明确ID对应，不计算游戏规则。合金共同inactive状态、海蓝宝石单项inactive状态直接显示，实际消耗规则保留；三个结果摘要不得笼统声称所有原说明效果都生效。逐级文本只移除方法名，保留每级＋3／＋5生命，包括5／10级。

## 验收与交付

先完成生产者／消费者及必要source回归，再统一构建。完整有限差异保护36非战斗模型、10非战斗页及12报告；combat只允许明确schema字段／两操作展示数据／两技能逐级文本，数值、IDs、关系、材料／概率／来源保持。只替换真实变化的资源，所有冻结输入与当前源码绑定。实际验收原版合法不适用、Mod两工艺全部候选（计数以真实ID闭包为准）、PC／390触摸、file／HTTP，筛选、装备与材料详情返回、环境切换及激活停用释放。性能仅测workshop与skills入口，原预算保持。正式15输出、完整基准、当前严格及唯一schema3清理按实际结果登记。

当前：实现、验收、本地交付和清理全部完成。单次构建24,740,659字节／64.775秒，schema8／内部规则7／偏好8，263输入／环境；32不同功能身份／34实际完成／18图、4原预算性能组、有限差异及正式strict通过。15本地输出／完整基准／唯一Plan、独立before、一次Apply、预载after通过；113目标／724文件退出，52当前比较输入保留，无残留错误缺失。未提交、推送或部署，见[验收记录](../review/workshop-clarity-2026-10-29.md)。
