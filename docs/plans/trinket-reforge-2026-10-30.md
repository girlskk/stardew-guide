# 按具体饰品查询重铸

> 类型：历史计划；适用：PC 与当时共同窄屏呈现；状态：按原批次保留；执行结果见正文。

保留用途：按具体饰品查询重铸的当次需求、实施边界及执行限制。文中的版本、数量、“当前”和命令只对应所述批次；项目现在的状态见[项目状态](../status.md)，现役规则从[架构入口](../architecture/README.md)查询。

2026-10-30用户要求按具体饰品看能否重铸、改变什么及随机结果，同时修复不适用品入口与名称搜索。本批前置24,740,659字节，比较根work/.build/workshop-clarity/build的52文件。保留用户工作，不提交、推送或部署。

## 实施前合同

数据适配拥有铁砧适用与随机生成证据；领域验证显式事实；纯Model统一itemReforge查询，相关操作入口、逐饰品行和详情共用；View仍用现役语义表、单一弹框历史和原装备资料。当前人物进度不裁剪资料，不新增收入规划参数或执行游戏操作。原版8件、Mod实际10件饰品各一行，不适用者明确原因。行身份由原生operationId＋itemId组成，不以名称关联。

事实直接9、内部规则8、偏好直接9，不读旧结构或迁移。所有operation新增reforge:null|{targets:Target[]}。仅原生OutputAnvil拥有targets，targetIds精确包含已证可重铸对象；Target={itemId,status,reasonText,conditionText,changesText,outcomes,sourceRefs}。status为eligible／conditional／ineligible／unknown；conditional表示具有额外明确条件，unknown表示证据不足，二者不能当作当前人物判断。六种原生随机饰品有已证规则，鹦鹉蛋为conditional，另2原生不允许及2普通物品钥饰ineligible。未知Mod效果类不能只凭CanBeReforged:true判成功。

Outcome={id,name,probability,resultText,conditionText,noteText,sourceRefs}，id以operationId、原生itemId、原生分支／变体组成；probability为本行明示条件下的0–1数值或null（未知，不当作0），文本均为玩家说明，不复制装备完整effects。原生属性、数值、消耗、时间、设施、效果及来源保持，原装备效果详情继续复用。原生规则概率仅在适配层按已证顺序分支整理，不在页面解析中文或猜分布。6类共34个完整已证成功候选：青蛙8、箭筒4、仙女5、鹦鹉9、寒冰2、马刺6。

鹦鹉蛋总收入低于75万时，原生随机生成返回失败，铁砧不接受且不耗材；不能声称仍耗3铱锭。成功收入档分别75–<150万、150–<225万、≥225万，候选1..2／1..3／1..4且各档均匀。所有收入档公开展示。其他条件概率及随机区间须保留真实取整、步长、上下界和相同结果可能性，不把颜色／等级假作等概率。

不耗材沿现役game.object稳定证据的PlaceInMachine／OutputMachine真实失败链核实，通过现役semantic读取接口消费并登记manifest消费者；不新增证据快照或改写C#。未启用4伴随TR仍由collect_combat_equipment的明确equipmentUnavailableText状态存在性及prepare共同判定排除，不解析其中文内容或另列ID黑名单；领域再与实际装备目录精确核对。

Anvil原stageText中“范围见完整属性资料”按本次逐饰品结果表改为明确10分钟与重新随机规则的说明，仅此展示叶变化，真实材料3铱锭、10分钟及保留规则原值不变。新拒绝不耗材证据放新Target.sourceRefs，原有来源数组不作无关更改。

Content只按当前环境原生item/equipment闭包裁选reforge.targets；不按存档或当前收入剪候选。Model.itemReforge为唯一判断，只有eligible／conditional的入口显示；不可用和未知仍在重铸列表查询并说明。相关操作其余分类保持现役语义，不能因缩紧重铸而缩紧所有通用操作。逐行名称、结果及条件纳入现役literal搜索与效果筛选，效果候选／State合法值／Application统一来源。新语义列采用偏好9明确默认，合法当前选择仍保存恢复。

View按行消费原生reforgeItemId，打开现役item实体的私有item-reforge详情section；沿已有kind／id／section历史保存目标，无新增公开路由或专属历史字段。展示本物品状态、变化、34候选中本物品的结果表及已适用公共材料／时间／保留规则。不适用品不得展示仿佛可执行的消耗说明。物品完整详情复用原入口；返回保留正确目标及滚动，无额外携参区域。

## 验收

先源回归后统一构建，有限差异仅接受新增reforge事实／精确targetIds／版本及实际资源白名单，保护36非战斗模型、10非战斗页、12报告和所有原有业务字段。实际原版／Mod、file／HTTP、PC／390触摸，覆盖搜索、8／10行与错误入口、全部6类34结果及鹦鹉条件、筛选／环境／激活停用释放。性能仅受影响饰品重铸入口，原预算不变。正式15输出、完整index／2gzip基准、当前strict及唯一schema3清理按真实执行登记。

当前：实现、验收、本地交付及唯一清理完成。正式24,755,883字节，最终fresh build2实际61.704秒／263输入，facts9／rules8／prefs9；32不同功能身份／37完成执行＋1中断、16最终图／4原预算性能组、有限差异及正式strict通过。15本地输出／完整基准与2gzip、唯一Plan／独立before／一次Apply／预载after完整，114目标／1361文件退出，52当前比较输入保留，无残留错误缺失。未提交、推送或部署，详见[验收](../review/trinket-reforge-2026-10-30.md)。
