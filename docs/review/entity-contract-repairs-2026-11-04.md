# 当前实体契约与加工规则修复验收

> 类型：验收记录；适用：PC 与当时共同窄屏呈现；状态：按原批次保留；执行结果见正文。

<!-- docs-evidence: {"../../outputs/checks/current/entity-contract-repairs-delivery.json":{"batch":"entity-contract-repairs-2026-11-04","buildRoot":"work/.build/entity-contract-repairs/build-accepted","candidate":"work/.build/entity-contract-repairs/candidate-mobile/index.html","status":"passed"},"../../outputs/checks/current/entity-contract-repairs-bounded.json":{"batch":"entity-contract-repairs-2026-11-04","buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\entity-contract-repairs\\build-mobile","candidate":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\entity-contract-repairs\\candidate-mobile\\index.html","status":"passed"},"../../outputs/checks/current/entity-contract-repairs-checks.json":{"batch":"entity-contract-repairs-2026-11-04","buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\entity-contract-repairs\\build-mobile","candidate":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\entity-contract-repairs\\candidate-mobile\\index.html","status":"passed"},"../../outputs/checks/current/entity-contract-repairs-check-reuse.json":{"batch":"entity-contract-repairs-2026-11-04","status":"complete","/from/candidate":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\entity-contract-repairs\\candidate\\index.html","/to/candidate":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\entity-contract-repairs\\candidate-final\\index.html"},"../../outputs/checks/current/entity-contract-repairs-browser.json":{"batch":"entity-contract-repairs-2026-11-04","startedAt":"2026-11-04T17:08:15.618Z","buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\entity-contract-repairs\\build-mobile","/artifact/path":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\entity-contract-repairs\\candidate-mobile\\index.html","/artifact/bytes":28779331,"status":"passed"},"../../outputs/checks/current/entity-contract-repairs-reuse-binding.json":{"batch":"entity-contract-repairs-2026-11-04","status":"passed","/from/artifact/path":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\entity-contract-repairs\\candidate-final\\index.html","/to/artifact/path":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\entity-contract-repairs\\candidate-mobile\\index.html"},"../../outputs/checks/current/entity-contract-repairs-performance-after.json":{"batch":"entity-contract-repairs-2026-11-04","startedAt":"2026-11-04T17:12:32.366Z","buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\entity-contract-repairs\\build-mobile","/artifact/path":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\entity-contract-repairs\\candidate-mobile\\index.html","/artifact/bytes":28779331,"status":"passed"}} -->

保留用途：当前实体契约与加工规则修复验收的当次需求、实施边界及执行限制。文中的版本、数量、“当前”和命令只对应所述批次；项目现在的状态见[项目状态](../status.md)，现役规则从[架构入口](../architecture/README.md)查询。

可点击机器结果已核对其批次或构建归属；同名结果被后续覆盖时，应退出相应历史证据链接并保留原执行数字。普通代码路径只记录当时输出位置，不用后来同名结果追认本批检查。

批次`entity-contract-repairs-2026-11-04`，起始11月4日，实际执行至2026-11-05。已完成本地交付：正式index **28,779,331字节**，15正式输出与4份功能基准逐字节读回；[交付回执](../../outputs/checks/current/entity-contract-repairs-delivery.json)通过。范围见[计划](../plans/entity-contract-repairs-2026-11-04.md)、[加工合同](../architecture/processing-route-contract.md)及[实体合同补充](../architecture/entity-details.md#只读宿主准备与获取身份)。本批不实现综合图鉴，不建设20类延期内容；没有暂存、提交、推送或部署，线上仍为5f7ecb3。

## 修复结果与单一当前结构

- 植物brief直接消费类型和原生种苗名称，缺必需字段失败；原版55／Mod277条按原始事实逐项核对。上一批结构检查通过的历史身份保持，本批明确纠正其漏检的undefined语义错误。
- 真实商品ID贯通计算、加工记录、陈酿、路线身份和公开引用，flavorKind／preserve分开表达。Wine等原生类型不再兼任虚拟物品，旧注入与下游补桥退出。
- 条件解释区分静态真／假、明确玩家条件和未支持谓词，保留原生顺序及前置否定；未知不当False跳过。Mod1933条旧路线保护，仅新增桃→桃蜂蜜及其蜂蜜酒两条条件链，当前共1935；原版120保持。全量图鉴可查询，所有自动最佳／默认收益仅采用unconditional。西格·熊来信标题来自当前原始证据，不猜个人存档。
- 桃蜂蜜原生单机来源拥有真实3—6区间及邮件条件；4.5均值不再触发一条未核实镜像。完整保留四个原料品质的原生来源及两个独立商店来源，不新增多步加工关系。种子生产器25的已知脚本输出由种苗获取负责，不伪造固定成品利润。
- 独立报告prepare和query各有20秒时限；取消、关闭、失活、pagehide、释放与旧事件隔离完成。已ready宿主继续缓存。公共获取只用acquisitions[].identities；旧section单／多身份和不可达生产／镜像过滤退出。
- 战斗coverage统一要求当前结构和必要字段，旧字符串、缺组默认空对象及猜填说明退出。合法未收录状态由生产者明确表达。
- 普通对象创建归属共用数据适配与纯resolver，完整原始O为807／2442；553个CR对象与原始创建定义ID集合相等，Holder仅内部EMC。玩家普通O807／2441及公开物品集合保持；不再按显示前缀推断物品创建者。
- 提前收获由nativeSeedId／harvestRuleId表达，退出通用后缀解析；普通原生ID恰有同后缀不会被误认。page4／植物catalogue5／views5／processing catalogue6为唯一输入，入口与公开API均拒旧；偏好结构独立保持。
- 条件设备列由应用显式声明手机mobileType:long，数值kind／unit／排序与收益不变。共享长文本预算和横向滚动复用，实际手机列宽128px，不以子节点CSS撑破数字列。

新生产资源仅data/object_ownership_sources.py，已接入显式构建输入和真实消费者；生产输入282、入口7。22份语义证据及当前游戏／Mod快照保持，仅七个既有料理证据条目的真实消费者声明扩充，不升级来源版本。

## 实际产物与功能验收

[有限比较](../../outputs/checks/current/entity-contract-repairs-bounded.json)通过：38完整模型（32保持原字节，六份仅接受明确原生身份／双身份／版本／归属及两条件链转换）、12完整页面、12报告（六MD原字节）、564冻结源及60负例。它在清理前真实读取源副本；正式strict（当时输出：`outputs/checks/current/architecture-semantics-validation.json`）另读正式index、当前52输入和12页／12报告，26负例通过，未冒称删除后重读源副本。

[适用注册检查](../../outputs/checks/current/entity-contract-repairs-checks.json)12项通过：C3新5，C2新3，C1四项按明确闭包／完整页／模型字节证据复用，125项未选不记通过。[来源及检查复用边界](../../outputs/checks/current/entity-contract-repairs-check-reuse.json)分别登记。作物语义检查独立覆盖Mod及Vanilla，未以默认单环境执行冒充双环境。

[最终功能报告](../../outputs/checks/current/entity-contract-repairs-browser.json)32资格：**C3新8＋C2精确复用24**；file／HTTP、原版／Mod、PC1366×900／手机390×844触摸均覆盖。原生商品与口味内链、条件路线可查却不误荐、同offer去重与精确返回、全植物语义均通过，正常page／console／request错误0。[复用证明](../../outputs/checks/current/entity-contract-repairs-reuse-binding.json)确认C2→C3全部38模型原字节、12页raw inputs同，564源仅两环境App各一处呈现声明，其他10领域页全字节同。

真实HTTP／PC宿主准备超时与重试2／2于C2执行，实际等待20,068ms；撤旧宿主后的精确受控abort单列，正常错误0，重试与焦点返回通过。客户端、传输、报告正文及相关引用在C3范围相同，明确绑定复用，未记为C3重跑。

最终6图由root实际接受：C2原生商品及商店内链PC／手机四图，C3条件矩阵PC／手机两图；root实际看8图，C2手机矩阵拒绝、C2 PC矩阵被新图替代。原始图仅用于本批人工验收，结束后清理，不作为长期附件。

## 性能

Windows Chrome156.0.8078.80、Playwright1.62.1、Node24.22.1；原PC1366×768、shared-item-first-cached-v1方法及计时终点保持。Chrome及重型I/O全部结束后由root独占运行40样本，八组原median／max预算不变，[结果](../../outputs/checks/current/entity-contract-repairs-performance-after.json)全部通过。file原版首次／缓存median436.8／182.8ms、Mod1184.9／383.2ms；HTTP原版435.6／183.0ms、Mod1214.8／383.5ms。before复用上一已接受28108786产物的真实40样本，原Chrome补丁版156.0.8078.74与本次实际版本分别保留，不宣称同机普遍提速或新造修改前数据。

## 首败与定点续验

完整构建三次。C1构建成功28779304，但未接受：加工控制器旧guard阻止启动，公开作物API缺cat5直接guard；crop语义oracle仍旧views／catalogue／路线身份。10注册过、2失败及独立负例失败分别保留。浏览器首个启动失败后主动停止，后续browser-closed为中断而非独立产品缺陷；未执行不记通过。

C1同时暴露区间与均值核对造成重复来源，先修native scope覆盖，不将未知镜像加入宽泛许可。C2新构建28779141，数据契约、32浏览器、真实HTTP2、有限比较通过；首轮浏览器的错误测试路由与原版无该蘑菇干样例只改fixture，不改产品。语义helper进一步按当前双身份和路线身份完善，定点续验通过。

C2手机条件说明受数字列预算挤成短竖行，被root视觉拒绝。C3仅修改App中条件设备的呈现声明，再从新空目录完整构建28779331；全模型字节相同，仅新8条件组与两图复验，其余按严格证明复用。所有首败、测试修正、源修正、实际执行和复用分开，不把三构建都称为接受。

## 覆盖清单与剩余内容边界

正式覆盖台账（当时输出：`outputs/checks/current/entity-coverage-inventory.json`）与独立checker（当时输出：`outputs/checks/current/entity-coverage-validation.json`）通过，绑定本批接受回执、正式index及功能基准。实体1594／3756，main／公共1539／3479，植物linked55／277，所有ready；物品1385／3215，技术对象不计玩家。获取未收录、钓点进入未收录、仅基础事实与20类未知目标全集按真实状态保留，未编造渠道或声称全游戏完成。

## 清理与完成状态

正式产品、基准、覆盖、文档及清理均已收口。唯一schema3清单（当时输出：`outputs/checks/current/cleanup-disposition.json`）、root审计（当时输出：`outputs/checks/current/cleanup-independent-audit.json`）、第二读者（当时输出：`outputs/checks/current/cleanup-independent-review.json`）和清理读回（当时输出：`outputs/checks/current/cleanup-verification.json`）通过。

固定原生PS5.1.26100.9711 Desktop执行两次Plan、一次Apply。首Plan后，独立临时reader的页面包层级／当前回执结构错误被修正，因helper长度变化使旧Plan作废；修正后的绑定先实际验证，再Plan2。root最初非交互stdin在before后EOF，转PTY重读后由原进程完成after，没有第三Plan或删除重试。两独立before均重算Plan2全部路径／kind／文件长度／目录／保护／空单多统计，两个原进程各自预载360原字节后，才执行唯一Apply。

实际10目标（9目录＋1普通缓存文件）、2905文件、1,417,456,269字节、289目录退出，空0／单1／多9；缓存外废弃、excluded、reparse、交叠、残留、缺失和错误均0。删除后.build精确52／40JSON／182,133,735字节及8必要祖先目录；282源＋7入口＋52保留＋15正式＋4基准共360原字节全保持。root保护元数据8326文件，第二读者另含979目录共9305项，计数口径分别保留，均原进程after通过；index28779331＝基准，两完整gzip、12页／12报告绑定全部保持。

默认原生宿主实际Restricted、五scope Undefined。初始只读策略查询继承Core专用Security模块而加载失败，已先核两模块edition，再仅限定原生子进程的系统Modules目录，保持固定-NoProfile -ExecutionPolicy Bypass -File入口；没有策略／ACL更改或权限／启动前策略拒绝。加载故障、reader契约修正、计划与Apply分开记账，不称首次全过。

C1／C2／C3执行副本、候选、DEV、原始操作／截图／性能材料、临时比较器和reader、旧52用途结束后均退出，不转archive。下一相关接受批次整组替换当前build-accepted52；本批完成，不实现综合图鉴或20类新增，不暂存提交推送部署。
