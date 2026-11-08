# 综合图鉴前置收口与详情局部试算

> 类型：验收记录；适用：PC 与当时共同窄屏呈现；状态：按原批次保留；执行结果见正文。

<!-- docs-evidence: {"../../outputs/checks/current/catalogue-preparation-repairs-delivery.json":{"batch":"catalogue-preparation-repairs-2026-11-05","buildRoot":"work/.build/catalogue-preparation-repairs/build-accepted","candidate":"work/.build/catalogue-preparation-repairs/candidate-final/index.html","status":"passed"},"../../outputs/checks/current/catalogue-preparation-repairs-bounded.json":{"batch":"catalogue-preparation-repairs-2026-11-05","startedAt":"2026-11-05T14:38:50.654464+00:00","buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\catalogue-preparation-repairs\\build-final","candidate":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\catalogue-preparation-repairs\\candidate-final\\index.html","status":"passed"},"../../outputs/checks/current/catalogue-preparation-data-contracts.json":{"buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\catalogue-preparation-repairs\\build-final","candidate":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\catalogue-preparation-repairs\\candidate-final\\index.html","status":"passed"},"../../outputs/checks/current/catalogue-preparation-browser.json":{"batch":"entity-details","startedAt":"2026-11-05T14:44:09.994Z","buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\catalogue-preparation-repairs\\build-final","/artifact/path":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\catalogue-preparation-repairs\\candidate-final\\index.html","/artifact/bytes":28865912},"../../outputs/checks/current/catalogue-preparation-performance-after.json":{"batch":"entity-details-item-reference","startedAt":"2026-11-05T14:45:48.468Z","buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\catalogue-preparation-repairs\\build-final","/artifact/path":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\catalogue-preparation-repairs\\candidate-final\\index.html","/artifact/bytes":28865912,"status":"passed"}} -->

保留用途：综合图鉴前置收口与详情局部试算的当次需求、实施边界及执行限制。文中的版本、数量、“当前”和命令只对应所述批次；项目现在的状态见[项目状态](../status.md)，现役规则从[架构入口](../architecture/README.md)查询。

可点击机器结果已核对其批次或构建归属；同名结果被后续覆盖时，应退出相应历史证据链接并保留原执行数字。普通代码路径只记录当时输出位置，不用后来同名结果追认本批检查。

本批对应[实施计划](../plans/catalogue-preparation-repairs-2026-11-05.md)与[当前效果合同](../architecture/conditional-detail-controls.md)。六项审计修复与详情独立试算已完成本地交付，正式index **28,865,912字节**；[交付回执](../../outputs/checks/current/catalogue-preparation-repairs-delivery.json)记录15正式输出与4功能基准逐字节读回及正式同批strict通过。综合图鉴入口、全目录查询及20类新增内容后续建设。本批无Git提交、推送或部署，线上仍为5f7ecb3。

## 当前实现

- 现有对象按原生规则区分inventory/world角色，修正古物点、种子点、金币罐、岩盐矿点。料理11强制sceneObject，descriptor2采用appear，未知出现仍诚实保留；维护台账4分别记录raw/public/inventory/world/internal。
- 独立报告只保留当前查询与queryRevision；旧timeout不再拆新宿主。外壳提供页超时沿errors/resetFrame真重试，同frame其余等待者结束，迟到旧ready无效。
- 退出无消费者的net0/netCurrent、nowBest/ownedBest、known/available/owned及专属参数/补丁/测试；保留真实职业与事件重价、路线和辅料／副产物规则。
- 战斗百分比文案最多一位小数，小正值显示<0.1%，原始规则和概率不变。crop-semantic-columns统一入口自动执行原版和Mod，任一失败均拒绝。
- 公共facet7提供严格controls和五字段preview。事件、机制、农业学家与肥料仅用于详情试算，不写全局、存储或规划表；历史／口味／刷新保留，关闭重开清除。隐藏宿主必须明确收到完整preview，旧形状拒绝。
- 设备3保留当前19设备的44个原生材料分支，按Other/Craftables基础平衡→Susan通用→Susan平衡实际次序选择唯一当前配方。三个Susan设备各四组合，其余16仅两个平衡态；共享公共与自然专题的同一纯投影。
- 当前证据已包含的摩根／玛妮局部效果覆盖21物品、48个相关合法组合。当前玩家／任意玩家分开，Current蕴含Any；两奶酪最终由后置玛妮覆盖。非食用品仅售价表，权威完整品质价格覆盖时精确退出动物重复价。

## 新导出与来源边界

用户本批在游戏中执行导出，49份资产均存在并可解析，时间2026-11-05 21:15:41—21:15:55。普通对象2442、机器53、制作配方221，ID集合不变，后两完整数据与当前证据一致；对象26条字段不同。多数价格由已捕获的摩根5978939、玛妮1000026原生分支解释。三本SNS书籍是解锁进度分类，药水仅随机颜色，遗失页为已取得标签；花束458报价变化尚未核实来源。没有把采集者个人状态替换为通用默认，未覆盖现役原始快照。已证的两组事件作为详情试算接入，来源版本升级另行处理。

## 验收执行身份

源码定点由实际执行者分别记录，不能代替统一候选验收。开发期记录：facet7旧期望、成熟夹具名称／regrow、阶段性料理获取资料等夹具问题均按真实层次修正；控件额外字段、缺preview消息与独立平衡基础材料遗漏在首统一构建前修复。未将首次受限四组合定点冒称完整原生机制通过。

最终接受C2：从空目录按282生产输入／7入口、两环境24阶段统一构建。C1实际数据检查发现(O)107恐龙蛋generic品质label与动物／鱼类不一致，导致公共组合拒绝；最小修正仅料理通用变体label使用共同品质／口味标签，原生ID、变体ID、数值、口味、非通用料理显示保持。C2实际组合重验通过；严格C1→C2对照证明38模型、12独立报告字节不变，562冻结源字节不变，仅两环境料理application各一份资源的唯一行变更。

[有限比较](../../outputs/checks/current/catalogue-preparation-repairs-bounded.json)完整核对38模型、12嵌入页、12报告、564冻结副本、7入口和19负例，6份Markdown原字节不变。正式严格读回（当时输出：`outputs/checks/current/architecture-semantics-validation.json`）另核当前完整组装、38模型、12页、12报告和26负例。有限比较器的CRLF表达规则及岩盐矿点精确常量两次修正按测试层保留，未放宽业务变化边界。

[实际数据专项](../../outputs/checks/current/catalogue-preparation-data-contracts.json)核对公共O集合807／2441、descriptor1594／3756、世界对象95／105及已证出现2／3。21事件物品的48相关合法条件、162次Mod品质组合查询按原生补丁独立重算，原版另有21基础对象69查询；19台设备的原版19、Mod44分支由两个公开接口核对。187／699完整原料来源及输入／全局／默认料理表不变。原版布料既有公共详情缺价格owner独立记baselineThinPrice=1，本批不冒称已经补齐；Mod事件涉及非食用对象则必须唯一完整价格表。实际料理29／29通过，C1古物点旧语言oracle的失败与27项续跑分别记录，C2是真正完整29执行。

[Chrome功能](../../outputs/checks/current/catalogue-preparation-browser.json)覆盖file/HTTP×原版/Mod×PC1366×900与390×844触摸八身份，32有效组全部通过、运行错误0。C2先28通过、4原版羊毛价格断言失败；确认价格由动物owner负责后只修改测试预期，保持四品质原生价格、唯一章节、非食用和全局不变断言，续跑4组通过，共36执行。C1的8次价格工具stdout缓冲失败另列，不冒称产品失败或有效功能通过。生长8组合、设备独立平衡与事件4组合、种苗关联返回、独立报告显式preview运输、关闭复位、价格事件作用域及重开复位均实际覆盖。未受唯一标签修正影响的9项现役检查按完整字节证明保留C1真实执行身份，C2重新执行input/payload/pages/shell与29项料理实际检查，详见编排回执（当时输出：`outputs/checks/current/catalogue-preparation-checks.json`）。

6张C2最终图片由root逐张实看接受：PC／手机各生长、设备、摩根／玛妮事件详情；肥料和农业学家当前成熟值、设备唯一当前配方、临时勾选与手机换行／滚动均可见。图片仅本批验收使用，结束后清理。

Chrome156.0.8078.80、Playwright1.62.1、Node24.22.1。[性能](../../outputs/checks/current/catalogue-preparation-performance-after.json)由root在其它Chrome及重型I/O结束后独占40样本，shared-item-first-cached-v1方法、PC1366×768及8组原median/max预算保持，全部通过。file原版首次／缓存median452.8／182.9ms，Mod1232.7／399.8ms；HTTP原版451.6／183.0ms，Mod1232.5／399.7ms。before复用上一已接受批次真实40测量，不虚构修改前采样或普遍提速结论。

正式输出15份、功能基准4份完整读回，两个gzip实际解压等同批完整bundle；新接受树52文件／40JSON／181,590,882字节供下一相关批次比较后整组替换。[schema4覆盖清单](../plans/comprehensive-catalogue-coverage.md)已原位刷新，独立检查（当时输出：`outputs/checks/current/entity-coverage-validation.json`）通过：1594／3756实体全部describe ready；公共详情1539／3479、植物linked-fact55／277，物品命名空间1385／3215中inventory1290／3110、world95／105。空brief、归属与跨owner名称分歧均0；设备known40／53。世界对象只已证出现2／3，其余93／102仍not-assessed。完整资料覆盖和20类未知全集仍据实留缺口，不将ready冒称全游戏资料完整。

## 保留与退出

正式接受后仅保留下一批实际比较所需的52输入及精简current结果。候选、冻结执行副本、图片、Chrome临时目录、原始诊断、临时比较与清理读者脚本及上一接受树已按唯一schema3退出。不建立恢复点、备份或新hash机制；用户游戏导出目录在工作区之外，不属于清理范围。

精确清单（当时输出：`outputs/checks/current/cleanup-disposition.json`）、root独立审计（当时输出：`outputs/checks/current/cleanup-independent-audit.json`）、第二独立读者（当时输出：`outputs/checks/current/cleanup-independent-review.json`）与唯一执行及复核（当时输出：`outputs/checks/current/cleanup-verification.json`）均通过。固定原生Windows PowerShell5.1.26100.9711 Desktop，一次Plan、两独立before、一次Apply、两个原PTY进程after；实际默认Restricted、五scope Undefined，仅固定入口进程参数及原生模块搜索路径，不改系统策略／ACL，拒绝与删除重试0。

15缓存目标（6目录／9普通文件）、1570文件、993,969,893字节、156目录退出；空0／单9／多6、保护68／内置7／保留52／excluded0，缓存外删除0。所有绝对范围、祖先后代、reparse、文件长度、目录、空单多统计和Plan集合独立核对，删除后残留／缺失／错误0。.build精确52文件／40JSON／181,590,882字节及8祖先目录；两读者分别保留360原字节，root另复核8519文件metadata，第二读者含目录9509项，均保持。正式index＝基准、两gzip实际解压、12页／12报告绑定仍通过。候选和564冻结副本仅保留真实before结论，不虚读已删除文件。闭环后只补文档与精简机器状态，未重建或重复已通过功能／性能。
