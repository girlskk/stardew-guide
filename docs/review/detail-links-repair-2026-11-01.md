# 钓点弹窗与详情材料名称内联

> 类型：验收记录；适用：PC 与当时共同窄屏呈现；状态：按原批次保留；执行结果见正文。

<!-- docs-evidence: {"../../outputs/checks/current/detail-links-repair-bounded.json":{"buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\detail-links-repair\\build","candidate":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\detail-links-repair\\candidate\\index.html","status":"passed"},"../../outputs/checks/current/detail-links-repair-browser.json":{"batch":"detail-links-repair-2026-11-01","startedAt":"2026-11-01T13:31:13.911Z","buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\detail-links-repair\\build","/artifact/path":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\detail-links-repair\\candidate\\index.html","/artifact/bytes":27919130},"../../outputs/checks/current/detail-links-repair-performance-after.json":{"batch":"entity-details-item-reference","startedAt":"2026-11-01T13:35:28.689Z","buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\detail-links-repair\\build","/artifact/path":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\detail-links-repair\\candidate\\index.html","/artifact/bytes":27919130,"status":"passed"},"../../outputs/checks/current/detail-links-repair-delivery.json":{"batch":"detail-links-repair-2026-11-01","buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\detail-links-repair\\build","candidate":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\detail-links-repair\\candidate\\index.html","status":"passed"}} -->

保留用途：钓点弹窗与详情材料名称内联的当次需求、实施边界及执行限制。文中的版本、数量、“当前”和命令只对应所述批次；项目现在的状态见[项目状态](../status.md)，现役规则从[架构入口](../architecture/README.md)查询。

可点击机器结果已核对其批次或构建归属；同名结果被后续覆盖时，应退出相应历史证据链接并保留原执行数字。普通代码路径只记录当时输出位置，不用后来同名结果追认本批检查。

用户要求恢复“查看钓点／获取方式”的弹窗，并消除金蛋的齐钻、料理配方原料及阿比盖尔的占卜写板所需卡利科三花蛋的重复名称。执行边界见[本批计划](../plans/detail-links-repair-2026-11-01.md)，公共结构见[facet5](../architecture/entity-details.md)。产品已完成本地接受，清理收尾在下方独立登记。

## 实现与审计

鱼类弹窗仍查找旧的`form[method=dialog] button`；现役共同弹窗外框已经移出关闭按钮并移除空form，导致入口在showModal之前抛错。改为访问鱼类自身拥有的关闭控件ID，只更新caption与aria-label，保留“×”外框；停用／释放后的公开入口在读取application之前返回。原活动可见性检查、捕获资料与鱼塘返回接口保持。

公共物品直接采用单一facet5结构：正文单元格允许primitive或带显式原生引用的inline tokens；获取行改为cost／quantity／condition，不读取旧Text字段。视图只绘制结构，数量、规则、品质、风味和归属仍由领域所有者提供。兑换费用的材料名称直接链接，数量保留；全部指定物品的配方合为“成品品质／原料／数量／原料品质与说明”四列。类别、标签及混合要求继续保留要求和候选的区别，不按显示名称或候选数量猜原料身份。

同类修复覆盖料理学习与制作、加工设备材料、动物建造／购买、装备兑换／制作／裁缝和战斗工艺投入。已内联的材料不再生成表尾重复按钮；独立技能、地点、目标实体等关联继续保留。无法从现役事实取得真实投入ID的旧机器摘要保持纯文字，不解析source ID、说明或名称补造链接。旧重复按钮容器的专属样式退出。

详情返回同时匹配完整引用和本次section／行／cell／token位置。同一个材料在不同条件行出现时，两处仍独立可点，返回定位到实际发起处。该位置只是呈现地址，不参与业务身份、实体去重或用户设置。

## 构建与数据保护

修改前正式产物27,911,828字节，比较输入为entity-coverage-repairs/build-accepted。源码冻结后用`work/build_unified.py --build-root work/.build/detail-links-repair/build --candidate-root work/.build/detail-links-repair/candidate`一次fresh成功，候选27,919,130字节。游戏数据、来源快照、偏好结构与protocolVersion1保持。

[完整有限比较](../../outputs/checks/current/detail-links-repair-bounded.json)通过38模型原字节、12页／12报告、558冻结源和12个页面越界负例；页面输入与字面内容不变，唯一变化为声明的10份JS／CSS资源。实际载荷／页面／料理／战斗／metadata检查（当时输出：`outputs/checks/current/detail-links-repair-checks.json`）最终8项通过。初轮combat-model仍期待旧Text字段的fixture失败，更新为独立原生材料引用后仅复核该前置与实际战斗产物，保留首失败身份，未重复全部通过项。

开发定点覆盖公共cell与引用契约、客户端单modal和取消、来源主链接去重、同section同引用第二位置返回、鱼类实际dialog-chrome四组件上下文、料理／设备／动物／战斗应用。只读真实料理公开facet逐物品冒烟：原版807、Mod2441均ready并通过facet5 cell校验；两环境37个战斗工艺facet也均通过。它们是结构检查，不冒充全量业务浏览器验收。

## 实际浏览器与视觉

[同批浏览器回执](../../outputs/checks/current/detail-links-repair-browser.json)为56独立接受组全通过：24新边界＋32必要旧回归，file／HTTP×原版／Mod×PC1366／手机390触摸模拟，Chrome156.0.8078.74、Playwright1.62.1、Node24.22.1。正常页面／console／request错误0；钓点新case内另含实际独立鱼类报告的全部8身份，不只是组件模拟。

金蛋100齐钻、阿比盖尔占卜写板70卡利科三花蛋、其它饰品兑换及Akara原料数量／唯一链接均核对原生事实。指定物品四列、类别／any-of／无候选规则、设备材料及动物非材料关联同时覆盖。Mod芙蓉蛋两个独立槽同为豆芽时，点击第二处→子详情→返回，焦点和滚动准确回到第二处；同ID不同风味及原生变体引用也保持。原版没有天然重复槽，仅4身份这一局部分支不适用，整组case不算不适用，独立DOM夹具另覆盖。

首轮原生CalicoEgg未qualified的测试预期错误，仅调整测试按Object字段归一并在同候选复核一个case；57次实际尝试对应56接受组，保留首次失败与修正，不计作产品失败。6张实际HTTP-Mod截图由root逐张实看通过：PC金蛋费用／手机占卜写板费用、PC与手机Akara四列配方、PC与手机冬季钓点弹窗；验收图片用途结束后不保留。

## 性能与本地交付

before（当时输出：`outputs/checks/current/detail-links-repair-performance-before.json`）复用上一正式产物已测结果，明确原证据身份；[after](../../outputs/checks/current/detail-links-repair-performance-after.json)在功能浏览器全部退出后独占执行。8组40样本全通过原固定median／max预算，没有重新放宽。首次详情中位数：file原版420.2ms／Mod1218.6ms，HTTP原版435.9ms／Mod1201.2ms；缓存打开分别166.4／399.5／166.8／399.6ms。该测量针对受影响共同物品详情，不为原本失效的钓点按钮编造before延迟。

[本地交付回执](../../outputs/checks/current/detail-links-repair-delivery.json)确认15输出（index＋12报告＋2回执）逐字节读回，index最后替换；完整baseline4及两gzip真解压等于新完整bundle。正式strict（当时输出：`outputs/checks/current/architecture-semantics-validation.json`）通过38模型、12页／12报告、558源和26负例。没有暂存、提交、推送或部署。当前精简比较输入为本批build的52文件，由下一接受批次整组替换。

## 维护与清理

覆盖清单已按新正式接受身份原位刷新，独立台账验证（当时输出：`outputs/checks/current/entity-coverage-validation.json`）及12维护fixture通过。原版／Mod实体1594／3756、玩家物品1385／3215、内部对象0／1、设备known31／44与partial9／9保持；48个有效本地引用完整，20类未知全集仍为null，综合图鉴页面未实现。台账维护通过不代替本批浏览器验收。

唯一schema3清理已完成：清单（当时输出：`outputs/checks/current/cleanup-disposition.json`）、root独立复核（当时输出：`outputs/checks/current/cleanup-independent-audit.json`）及第二读者复核（当时输出：`outputs/checks/current/cleanup-independent-review.json`）均通过。固定原生PS5.1.26100.9711实读Desktop、Restricted及五scope Undefined，未修改策略／ACL；一次Plan、两个独立全范围before、唯一一次Apply及两个同进程内存after，没有拒绝、绕过或重试。

114个缓存目标、753文件、392,747,274字节、72目录退出；空2／单106／多6，65显式＋7内置保护、excluded／缓存外废弃／reparse／overlap／残留／缺失／错误均0。本批候选、执行副本、截图、Chrome缓存、临时比较和审计脚本及旧52输入均结束用途，不归档。当前.build精确52文件／40JSON／177,290,304字节；357预载文件（279现源＋7入口＋52保留＋15正式＋4基准）字节保持，保护元数据保持，正式index／基准、两gzip完整bundle和12报告读回相同。第二读者另核当前覆盖台账与新接受回执绑定正确。

产品检查已经通过，文档和清理收尾没有重复构建、浏览器或性能全套测试。当前资料与剩余限制按原执行身份维护；没有新增综合图鉴页面，也未暂存、提交、推送或部署。
