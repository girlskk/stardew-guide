# 详情条件与结果原位展示

> 类型：验收记录；适用：PC 与当时共同窄屏呈现；状态：按原批次保留；执行结果见正文。

<!-- docs-evidence: {"../../outputs/checks/current/detail-condition-placement-delivery.json":{"batch":"detail-condition-placement-2026-11-05","buildRoot":"work/.build/detail-condition-placement/build-accepted","candidate":"work/.build/detail-condition-placement/candidate/index.html","status":"passed"},"../../outputs/checks/current/detail-condition-placement-comparison.json":{"batch":"detail-condition-placement-2026-11-05","buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\detail-condition-placement\\build","candidate":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\detail-condition-placement\\candidate\\index.html","status":"passed"},"../../outputs/checks/current/detail-condition-placement-browser.json":{"batch":"entity-details","startedAt":"2026-11-05T16:01:33.898Z","buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\detail-condition-placement\\build","/artifact/path":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\detail-condition-placement\\candidate\\index.html","/artifact/bytes":28864762},"../../outputs/checks/current/detail-condition-placement-performance-after.json":{"batch":"entity-details-item-reference","startedAt":"2026-11-05T16:04:58.626Z","buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\detail-condition-placement\\build","/artifact/path":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\detail-condition-placement\\candidate\\index.html","/artifact/bytes":28864762,"status":"passed"}} -->

保留用途：详情条件与结果原位展示的当次需求、实施边界及执行限制。文中的版本、数量、“当前”和命令只对应所述批次；项目现在的状态见[项目状态](../status.md)，现役规则从[架构入口](../architecture/README.md)查询。

可点击机器结果已核对其批次或构建归属；同名结果被后续覆盖时，应退出相应历史证据链接并保留原执行数字。普通代码路径只记录当时输出位置，不用后来同名结果追认本批检查。

本轮按用户截图处理控件和结果分离、成熟时间重复及多余试算说明，实施范围见本批记录与[条件合同](../architecture/conditional-detail-controls.md)。已本地交付正式index **28,864,762字节**，[交付回执](../../outputs/checks/current/detail-condition-placement-delivery.json)通过；上次接受输入为index28,865,912字节与catalogue-preparation-repairs/build-accepted的52文件，有限对照保留该真实before身份。综合图鉴和20类新增内容仍后续建设，无提交、推送或发布。

## 实现边界

公共facet8只接受section.controls，退出顶层controls及control.description，不保留旧位置回退。开关直接在对应种植资料、食用／售价或制作配方中展示。删除试算fieldset／legend、解释段、hover提示及“当前试算”状态重述；领域产生明确归属，items不从显示文字或DOM推断影响区域。多真实种植来源的同ID控件按section加control ID保存焦点；自然设备详情按recipeId加previewKey恢复。局部preview、历史、口味、刷新和关闭复位合同不变，条件与偏好存储不变。

作物原种植资料中的时间统一为一个“成熟（天）”，有适用生长计算时随肥料／农业学家变化，复收间隔保持；固定木本时间仍按真实资料显示。删除追加的独立当前生长效果章节，未删纯模型中的基础时间或改变公式。料理事件只归已选变体的真实食用／售价章节，未收录变体不生成孤儿控件；非食用仍只展示售价。

## 苏珊原生范围

核对现役捕获与已安装SVE的Susan、Craftables、SpecialOrder、Powers、content五份关键文件，语义相等；原生制作事件1000083的Susan Changes18／19只修改Data/CraftingRecipes的材料field0，目标为Keg／Cask／Preserves Jar，即(BC)12小桶、163酿酒桶、15罐头瓶。实际HasSeenEvent为当前玩家，没有anyPlayer；Powers中Any仅能力显示，不能扩大制作范围。没有机器产量、耗时或学习条件修改，不能向其它设备添加无效苏珊开关。

BalancedCrafting是独立机制，Craftables共46配方与现役设备交集19；实际Include顺序为Craftables78→Susan79，Susan内部通用18→平衡19。保留现有19设备／44材料分支；仅三种各有苏珊四组合，其余16只有平衡两态。避雷针属于后者，提供平衡开关。代码本轮只调整控件归属与呈现，设备数据schema3与原生材料不改。

审计另发现独立发酵方法事件5407917的果酒348 Edibility20→60尚未进入现役纯价格事件适配；当前酒价奖励仅投影303淡啤酒、346啤酒、459蜂蜜酒的价格。此项是独立事件规则缺口，未混作制作技巧或本批呈现修复，也未冒称已修；应在后续事件资料维护中处理。已安装Mod文本扫描没有找到额外1000083业务补丁，DLL字面扫描仅作补充，不能代替完整反编译证明。

## 执行身份

开发定点：五项现役模型／DOM检查通过，包括facet8严格形状、同section唯一与跨section一致、PC／手机原位控件、第二来源／第二配方焦点、口味／返回／刷新／关闭及全局不变。作物和料理另外用同一接受事实做32生长查询、32完整facet有限对照；这些是development source检查，不冒称新候选接受。首次料理探针的跨VM私有WeakSet context误用只在探针修正，没有产品修改。

八资源冻结后从空目录一次统一构建，两环境24阶段／282生产输入通过。唯一候选即最终接受产物，没有测试源码覆盖或产品重建。旧批次结果各保留原身份，不重复其全产品专项。

[有限对照与实际应用QA](../../outputs/checks/current/detail-condition-placement-comparison.json)完整核对38原始模型逐字节相同、12嵌入页／12独立报告只许可八声明资源正文变化，literal、全部JSON／markup／text输入、资源身份顺序及其它资源完整保护；旧／新完整外壳分别真实重组，均等实际index。564执行副本逐字节绑定；7当前入口在QA首末保留原字节并通过完整组装核对，不冒称存在入口执行副本。18项破坏负例全部拒绝。

实际frozen应用另外核对Mod设备19／44原生材料分支、苏珊仅12／15／163、平衡19、公共和自然投影一致；种苗／收获／蜂蜜覆盖四肥料×三农业学家状态，原版1320／Mod6636次facet8查询通过，成熟字段原位唯一。料理原版4／Mod58合法局部组合、五物品provider实际合并共62次通过，无顶层controls或旧description、无输入／全局／默认值改写。第一次应用QA错误构造Current=true却遗漏Any=true，产品正确拒绝非法状态；只修临时QA合法输入并续跑应用阶段，已过完整bounded没有重跑，前次失败保留在previousAttempts。

统一实际检查（当时输出：`outputs/checks/current/detail-condition-placement-checks.json`）6项通过、132项明确不在请求范围；包含input-set、料理模型、实际料理29项、完整载荷／页面／外壳。开发已通过的模型／DOM没有再次全跑。[Chrome](../../outputs/checks/current/detail-condition-placement-browser.json)为Windows156.0.8078.80、Playwright1.62.1、Node24.22.1，file/HTTP×原版/Mod×PC1366×900与390×844触摸八身份，32组一次全部通过，运行错误0。覆盖原位生长8组合、正常／早收第二来源焦点、三种苏珊设备／仅平衡熔炉／不适用蘑菇树桩、自然设备四态与材料返回、食用与非食用价表、独立报告preview传输及全局不变。

六图由root逐张实际接受，PC／手机各生长、设备、局部价格事件；截图真实定位对应原章节，开关与结果同区，成熟只有一处，试算框和额外文案退出。原始图片在本批验收结束后清理。

[性能](../../outputs/checks/current/detail-condition-placement-performance-after.json)在其它Chrome和重型I/O结束后独占测shared-item-first-cached-v1的40样本，PC1366×768及原八组median/max预算不变，全部通过。file原版首次／缓存median452.7／183.1ms、Mod1232.0／399.7ms；HTTP原版451.4／183.4ms、Mod1232.5／400.0ms。before复用上次接受的真实40样本，不虚构本批修改前测量，不声称普遍提速。

15正式输出、4功能基准逐字节读回，index最后写入，两gzip实际解压等完整bundle；正式strict（当时输出：`outputs/checks/current/architecture-semantics-validation.json`）另核38模型、12页、12报告、26负例与当前完整组装通过。保留新接受树detail-condition-placement/build-accepted的52文件／40JSON／181,582,104字节，供下次相关比较整组替换。[台账schema4](../plans/comprehensive-catalogue-coverage.md)已以新交付身份生成，独立checker通过；1594／3756实体、公共详情1539／3479、inventory1290／3110及world95／105、设备known40／53均与上批相同。原生出现未知及20类目标全集边界仍据实保留。

## 清理闭环

唯一schema3清单（当时输出：`outputs/checks/current/cleanup-disposition.json`）、独立原进程复核（当时输出：`outputs/checks/current/cleanup-independent-review.json`）、root最终读回（当时输出：`outputs/checks/current/cleanup-independent-audit.json`）及执行汇总（当时输出：`outputs/checks/current/cleanup-verification.json`）均通过。固定原生Windows PowerShell5.1.26100.9711 Desktop，一次Plan、一次独立完整before、一次Apply、同一PTY进程after；root另作最终读回，不冒称第二份before快照。实际默认Restricted、五scope Undefined，仅入口进程参数及native模块路径，未改系统策略／ACL，无拒绝或删除重试。

实际11缓存目标（4目录／7普通文件）、814文件／587,521,579字节／83目录退出，空0／单7／多4；保留52、保护68、内置7、excluded0，缓存外删除0。所有绝对范围、祖先后代、reparse、文件长度、目录、保护与Plan集合均先核对；删除后残留／缺失／错误0。.build精确52／40JSON／181,582,104字节与8祖先目录。独立reader内存预载的360原字节及其余9635文件／目录元数据保持，index等基准、两gzip真解压、12页／12报告绑定保持。旧候选、图片、Chrome临时目录、执行副本、比较脚本、清理工具临时封装及上一接受树均用途结束后退出；不虚读已删除的564冻结副本。结束后仅补文档与精简机器状态，未重建或重复已过测试。
