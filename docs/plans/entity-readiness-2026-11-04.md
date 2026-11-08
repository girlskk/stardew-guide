# 综合图鉴资料准备收口

> 类型：历史计划；适用：PC 与当时共同窄屏呈现；状态：按原批次保留；执行结果见正文。

保留用途：综合图鉴资料准备收口的当次需求、实施边界及执行限制。文中的版本、数量、“当前”和命令只对应所述批次；项目现在的状态见[项目状态](../status.md)，现役规则从[架构入口](../architecture/README.md)查询。

2026-11-04。用户授权先修复本轮全部前置问题，完成准备与验收后再进入综合图鉴实现；已明确工具、NPC、任务等20类新增完整内容随后建设。本批完成现有实体准备，不增加综合图鉴页面、总表、搜索、筛选或第七导航。

## 现状、范围与所有权

before为2026-11-02发布的index28,042,650字节及catalogue-prerequisites/build-accepted52输入，不新增备份或hash。当前106个声明脚本与接受bundle一致。原版48／Mod20个怪物已有monsterIds生成关系但describe只查choices，误标出现未知；Shadow Guy实际无生成关系必须保留未知。SpecificBait说明仍含{0}；动物／工艺／钓点主候选62／124个空说明，五技能399—904字符正文不适合总表。仅other的方法摘要缺少具体含义；三通用成品和8个Mod果苗名称依赖owner顺序。31／83钓点、30／30职业缺公共资料接线，9设备仍有学习／报价证据缺口。

本批按现役分层补全：证据适配解释设备学习与原生报价、物品模板和DisplayName；各领域纯application提供摘要；items组合处理明确引用与权威元数据；shell及现役独立报告调用同一公共服务。职业新增web/domains/professions/model.js属于前端领域资料模型，输入为显式skills、professionEffects及来源标签，输出describe／entityFacet，只复用当前职业分支、等级与效果事实，不拥有选择状态，不读取DOM／存储／文件。contracts/global-conditions补明确nativeSkillId，原有职业选择由外壳继续唯一维护。职业自然入口在现役职业条件面板旁，查询不改变选择；钓点复用siteDetail与当前捕获入口。

## 单一当前契约

实体descriptor直接2，不读取旧1；ready新增brief:string及acquisition.summary:string，非空、无业务单位；详情description保留原文。简述由owner显式已有事实生成，不截取DOM或整页，不猜数值。获取摘要按acquire／appear／enter／learn语义，已知路径与未录状态分开；不能把已有生成关系标未知。未知事项如Shadow Guy保持明确未录。

items公开metadataOwnerOrder／preferredItem，消费显式owner与Reference。普通O由cooking原生DisplayName事实优先，生产BC由processing优先，其余物品combat优先；相关实体由明确owner负责，不按名称或返回时序选身份。通用名与实际选中口味仍由原owner提供。六域describe和维护台账使用相同规则；所属contentPack冲突继续失败。

facet6新增严格fishing-site／profession相关引用，现役结构和protocol1保持；不接受物品品质／口味字段混入相关实体。钓点由fish.entityFacet复用siteDetail；职业由纯领域模型提供完整合法分支与效果。全局条件只影响实际数值及说明，不裁剪职业查询范围。新资源同批接入RESOURCE_FILES、page_assets、shell及维护桥真实消费者，不增加空模块。

设备结构2、料理10、作物page-model3／views4与全部偏好保持；本批只补已证字段值和原生显示资料。证据新增或扩展须按稳定证据ID、版本与真实消费者登记；l 2／null不靠文字猜学习。核心basic/domain仍不视为逐字段完整认证，不添加重复效果、生产关系、掉落、料理反查或弹药表。

设备获取registry内部新增recipeUnlocks，以原生recipeID为键、值为现有unlock形状kind／label／sourceRefs，native保留资产原值；由已验证事件、订单邮件、房屋升级、精通及岛屿奖励事实生产，仅供processing_equipment适配，不新增最终schema2字段、不从summary反解。brief最多160、acquisition.summary最多500个UTF16单位，完整description不截断。新增spawn／incubation／level方法分别表示区域刷新、孵化及技能等级选择；unknown仍保留。metadataOwnerOrder与preferredItem接显式nativeReference及[{owner,item}]，显示排序不参与身份。

## 验收与退出条件

先定点验证producer／纯模型／引用合同；所有相关源码冻结后从新目录统一fresh。逐模型有限差异保护既有规则、价格、ID、来源，仅明确登记设备已证补齐和文字元数据变化。新72功能组计划为6新场景×8身份＋history／typed-source／same-flavor3必要旧回归×8；实际file／HTTP、V／Mod、PC／390触摸，独立报告复用同批候选，6图实看。未执行不记通过；错误修正保留真实attempt，不以源码覆盖候选冒充接受。性能只测本批受影响入口，原有预算保持，新增入口另列首次／缓存结果，不借用鲟鱼详情证明新入口性能。

接受后15本地输出、完整基准、正式strict、schema3维护清单及独立checker更新，当前同用途结果覆盖。全部消费者结束后按唯一schema3清理一次明确目标，两独立before／同进程after，保留新52，由下批相关接受整组替换。无自动暂存、提交、推送或部署。20类新增内容保留范围与责任，不虚构全集或完成率。

状态：本批完成。本地接受28108786字节、14注册检查、38模型／12页／12报告／562源、正式strict26负例、72有效功能（C3新16＋不变C2绑定56）／6实看和原预算40UI性能通过；另80新入口API观察独立计数，无历史before或阈值。15正式输出与4完整基准全字节读回，schema3覆盖及独立checker通过，现有身份1594／3756全ready、主行／公共详情1539／3479、设备known40／53。唯一schema3一次Plan／两before／一次Apply／两原进程after通过，139目标2273文件退出、52保留与359原字节保持，详见review；没有图鉴UI、暂存提交推送或部署。

视觉收口确认设备详情重复：已知状态占位无玩家决策意义，known不再单列；crafting频道只有在conditions逐项等于当前原生recipe IDs、全部学习方式已解释时才由配方区承担，construction频道已有明确建筑资料且无额外条件时同理。真实额外频道继续保留；购买配方的实际商店报价已展示时不再重复学习label。此为页面资料投影调整，所有原生材料、报价、规则及完整数据保持；不能按中文文案比较去重。
