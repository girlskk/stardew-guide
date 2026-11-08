# 地点查询入口与奖励情况呈现

> 类型：验收记录；适用：PC 与当时共同窄屏呈现；状态：按原批次保留；执行结果见正文。

<!-- docs-evidence: {"../../outputs/checks/current/combat-location-reward-presentation-browser.json":{"batch":"combat-unified-rewards","startedAt":"2026-10-26T12:46:38.523Z","buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-location-reward-presentation\\build","candidate":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-location-reward-presentation\\candidate\\index.html","status":"passed"},"../../outputs/checks/current/combat-location-reward-presentation-equipment-consumers.json":{"batch":"combat-equipment-query","startedAt":"2026-10-26T12:47:33.869Z","buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-location-reward-presentation\\build","candidate":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-location-reward-presentation\\candidate\\index.html","status":"passed"},"../../outputs/checks/current/combat-location-reward-presentation-monster-consumers.json":{"batch":"combat-filter-monster-details","startedAt":"2026-10-26T12:47:33.910Z","buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-location-reward-presentation\\build","candidate":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-location-reward-presentation\\candidate\\index.html","status":"passed"},"../../outputs/checks/current/combat-location-reward-presentation-player-consumers.json":{"batch":"combat-player-summaries","startedAt":"2026-10-26T12:47:33.878Z","buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-location-reward-presentation\\build","candidate":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-location-reward-presentation\\candidate\\index.html","status":"passed"},"../../outputs/checks/current/combat-location-reward-presentation-readability-consumers.json":{"batch":"combat-readability","startedAt":"2026-10-26T12:47:33.812Z","buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-location-reward-presentation\\build","candidate":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-location-reward-presentation\\candidate\\index.html","status":"passed"},"../../outputs/checks/current/combat-location-reward-presentation-performance-after.json":{"startedAt":"2026-10-26T12:44:32.001Z","/candidate/path":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-location-reward-presentation\\candidate\\index.html","/candidate/bytes":24578194},"../../outputs/checks/current/combat-location-reward-presentation-delta.json":{"batch":"combat-location-reward-presentation","startedAt":"2026-10-26T12:45:16.495375+00:00","buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-location-reward-presentation\\build","candidate":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-location-reward-presentation\\candidate\\index.html","status":"passed"}} -->

保留用途：地点查询入口与奖励情况呈现的当次需求、实施边界及执行限制。文中的版本、数量、“当前”和命令只对应所述批次；项目现在的状态见[项目状态](../status.md)，现役规则从[架构入口](../architecture/README.md)查询。

可点击机器结果已核对其批次或构建归属；同名结果被后续覆盖时，应退出相应历史证据链接并保留原执行数字。普通代码路径只记录当时输出位置，不用后来同名结果追认本批检查。

2026-10-26，按[本批方案](../plans/combat-location-reward-presentation.md)在现役战斗呈现边界完成实现、实际验收、本地交付及唯一清理。前置正式文件24,575,461字节，本批正式[index.html](../../index.html)24,578,194字节，一次构建60.822秒。未提交、推送、部署或重新核验线上。

## 问题与结果

地点主表原先只有名称能打开完整详情，出现怪物和掉落奖励仍为纯文字。现在两列分别打开 location-monsters／location-drops 私有子详情，复用名称详情原有的六列怪物表和四列奖励表。怪物名称、刷新规则及本地点奖励仍能继续查询；名称详情保留地点基本信息及两部分完整资料。公开实体、路由、偏好和数据 schema 不变。

奖励行过高来自同物品的多种真实情况全部铺开，不等同于重复记录。实际前置数据中原版12地点821奖励行有159行多情况，Mod37地点2669奖励行有626行多情况，最多13情况。浅层矿井的矮人卷轴IV有9个怪物各自的0.1%规则；Mod秘密树林史莱姆泥有6情况，混合普通、替换及区域配置，数量与概率不同，不能相加或按文案删除。

共享 renderer 现在单情况直接显示数量／概率；多情况主行显示“分情况（N种）／分情况计算”，用“查看N种掉落情况”展开各原生 case 的规则、适用怪物预览、数量、概率、完整条件及来源／变体。适用怪物预览按原生ID显示最多3种，其余有明确计数，完整来源仍可查看。只改变信息层次，不合并概率或裁剪事实；装备、怪物与地点采用同一行为。

情况卡片首次展开创建并复用，现有通用区和来源同样按需创建。返回依次恢复通用区、情况、来源／变体、焦点及内外滚动；关闭、搜索重绘、停用和释放退出监听和排队回调。不创建新业务状态、持久化键或通用框架；不从文案推导业务值。

## 实际验收

检查记录（当时输出：`outputs/checks/current/combat-location-reward-presentation-checks.json`）的combat-model、input-set、actual-combat、actual-payload通过；combat-runtime在首次定向调用通过，combat-view由协作代理执行真实共享DOM检查通过，包含空地点、两入口、多情况惰性复用、父子返回和释放。首次调用reports-root误传至candidate/outputs，input-set正确拒绝缺失报告；修正为candidate/outputs/reports后只执行必要未完成检查，没有改产品guard。

[本批浏览器矩阵](../../outputs/checks/current/combat-location-reward-presentation-browser.json)56个不同身份；[四份装备](../../outputs/checks/current/combat-location-reward-presentation-equipment-consumers.json)、[怪物](../../outputs/checks/current/combat-location-reward-presentation-monster-consumers.json)、[玩家说明](../../outputs/checks/current/combat-location-reward-presentation-player-consumers.json)、[地点可读性](../../outputs/checks/current/combat-location-reward-presentation-readability-consumers.json)消费者48个不同身份，合计104个不同身份／112次实际case执行，最终全部通过。Windows Chrome155.0.8059.85，file／HTTP×原版／Mod×PC1366／手机390触摸模拟；页面、控制台和请求错误0。没有重跑全部装备属性或其他领域交互，没有真机或iOS新承诺。

首轮4个手机装备来源断言在展开后的中间帧读取固定列：单上下文实测稳定110px，首RAF暂118px，第二RAF修正110px，其后保持。测试在卡片可见后等待双帧，110±2断言不变。另4个Mod历史断言把主要地点链接与变体里的重复链接一起匹配，选择器明确排除变体内部链接；范围、焦点、滚动及折叠断言不变。仅复测对应8身份，均通过；产品与候选没有因此修改或重构建。

实际查看6张本批截图：Mod PC／手机的奖励默认与展开、原版PC／手机的地点怪物。默认多情况不再铺成长行；展开可比较各情况，手机保留完整表格及水平滚动。其余自动图片不声称逐张人工检查；临时图片随本批清理退出。

[性能后测](../../outputs/checks/current/combat-location-reward-presentation-performance-after.json)沿用同脚本、同前置顺序和预算，4入口×file／HTTP×两环境＝16组，前后各80个计时，错误0，原预算全部通过。Mod地点详情median由file102.2ms／HTTP101.8ms变为74.8ms／76.3ms；原版41.6–45.9ms。仅测受影响来源／地点／怪物奖励，不测无关导航。测试消费者修正没有触发重复性能测量。

## 差异、交付与清理

[有限比较](../../outputs/checks/current/combat-location-reward-presentation-delta.json)完整保护38业务模型、12报告、两完整bundle及12页，仅允许战斗view.js、columns.js、report.css三个完整资源替换；518冻结生产输入、552片段绑定及6个反例通过。Model、规则、身份、数量、概率、来源和其他领域完整保持。

本地交付（当时输出：`outputs/checks/current/combat-location-reward-presentation-publication.json`）15输出index最后替换，完整基准及两gzip真解压与当前完整bundle相等。当前严格（当时输出：`outputs/checks/current/architecture-semantics-validation.json`）实读正式index、38模型、12页／12报告、26负控及518冻结源绑定通过。文档和清理不重复已通过构建或功能检查。

唯一schema3清理使用原生PowerShell5.1.26100.9711 Desktop：实读effective Restricted，五scope为Undefined；固定入口Plan、独立全部before、一次Apply及预加载stdin after均exit0，无拒绝、重试或安全设置变更。128缓存目标／752文件／333,186,905字节退出，无缓存外删除；52保留／68保护／内置7／excluded0，残留、错误和缺失0。独立核实92目录、空11／单106／多11目标及全部范围、reparse、交叠与Plan清单。

删除后独立读回（当时输出：`outputs/checks/current/cleanup-verification.json`）确认.build精确52文件／40JSON，15正式输出、完整基准、两gzip、12页、料理和combat各两实际载荷、259当前生产输入及413证据与238原生引用闭合。候选和518冻结副本只继承真实删除前实读结论，不声称删除后重读。当前比较输入为combat-location-reward-presentation/build，下次明确接受批次整组替换。前批原生范围和概率审计仍按[既有规则记录](combat-unified-rewards-2026-10-26.md)维护，前批呈现、字节与比较路径属于其原执行身份。
