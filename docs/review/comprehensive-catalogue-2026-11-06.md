# 综合图鉴实现与同批资料修复

> 类型：验收记录；适用：PC 与当时共同窄屏呈现；状态：按原批次保留；执行结果见正文。

<!-- docs-evidence: {"../../outputs/checks/current/comprehensive-catalogue-delivery.json":{"batch":"comprehensive-catalogue-2026-11-06","buildRoot":"work/.build/comprehensive-catalogue/build-accepted","candidate":"work/.build/comprehensive-catalogue/candidate3/index.html","status":"passed"},"../../outputs/checks/current/comprehensive-catalogue-item-data.json":{"batch":"comprehensive-catalogue-2026-11-06","buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\comprehensive-catalogue\\build3","status":"passed"},"../../outputs/checks/current/comprehensive-catalogue-directory.json":{"/artifact/path":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\comprehensive-catalogue\\candidate3\\index.html","/artifact/bytes":28965105},"../../outputs/checks/current/comprehensive-catalogue-kind-details.json":{"buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\comprehensive-catalogue\\build3","/artifact/path":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\comprehensive-catalogue\\candidate3\\index.html","/artifact/bytes":28965105},"../../outputs/checks/current/comprehensive-catalogue-browser.json":{"batch":"entity-details","startedAt":"2026-11-05T19:00:17.181Z","buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\comprehensive-catalogue\\build3","/artifact/path":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\comprehensive-catalogue\\candidate3\\index.html","/artifact/bytes":28965105},"../../outputs/checks/current/comprehensive-catalogue-home-browser.json":{"batch":"module-home","startedAt":"2026-11-05T19:05:04.664Z","buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\comprehensive-catalogue\\build3","/artifact/path":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\comprehensive-catalogue\\candidate3\\index.html","/artifact/bytes":28965105,"status":"passed"},"../../outputs/checks/current/comprehensive-catalogue-checks.json":{"buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\comprehensive-catalogue\\build3","/artifact/path":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\comprehensive-catalogue\\candidate3\\index.html","/artifact/bytes":28965105,"status":"passed"},"../../outputs/checks/current/comprehensive-catalogue-comparison.json":{"batch":"comprehensive-catalogue-2026-11-06","buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\comprehensive-catalogue\\build3","candidate":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\comprehensive-catalogue\\candidate3\\index.html","status":"passed"},"../../outputs/checks/current/comprehensive-catalogue-performance-after.json":{"batch":"entity-details-item-reference","startedAt":"2026-11-05T19:09:50.695Z","buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\comprehensive-catalogue\\build3","/artifact/path":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\comprehensive-catalogue\\candidate3\\index.html","/artifact/bytes":28965105,"status":"passed"},"../../outputs/checks/current/comprehensive-catalogue-catalogue-performance.json":{"batch":"comprehensive-catalogue-2026-11-06","startedAt":"2026-11-05T19:10:49.432Z","buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\comprehensive-catalogue\\build3","/artifact/path":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\comprehensive-catalogue\\candidate3\\index.html","/artifact/bytes":28965105,"status":"passed"}} -->

保留用途：综合图鉴实现与同批资料修复的当次需求、实施边界及执行限制。文中的版本、数量、“当前”和命令只对应所述批次；项目现在的状态见[项目状态](../status.md)，现役规则从[架构入口](../architecture/README.md)查询。

可点击机器结果已核对其批次或构建归属；同名结果被后续覆盖时，应退出相应历史证据链接并保留原执行数字。普通代码路径只记录当时输出位置，不用后来同名结果追认本批检查。

2026-11-06。用户授权开始综合图鉴，并同批处理开工分析中的问题；实现后必须复查重复、旧数据兼容、数据和交互。范围为当前已收录内容，20类新增全集仍后续建设。边界先登记于[架构合同](../architecture/comprehensive-catalogue.md)和[实施计划](../plans/comprehensive-catalogue-2026-11-06.md)，保留用户现有Git工作，不提交、推送或部署。

本批最终C3已正式本地交付，根目录`index.html`为**28,965,105字节**，[交付回执](../../outputs/checks/current/comprehensive-catalogue-delivery.json)已通过完整15正式输出／4基准读回，index最后替换。当前接受输入为`work/.build/comprehensive-catalogue/build-accepted`的52文件／40JSON／181,644,224字节。先后C1、菜单修正C2、价格通道收口C3均按冻结源码从空目录统一构建，每次两环境24阶段、289生产输入／环境；失败及适用复核范围保持各自身份，不以构建成功冒称全部验收。

## 实现与复用

新增`#/catalogue/all`一级入口和一张五列表：名称、类型、来源、获取／出现、简要说明。来源只表示V或具体Mod归属，按原生contentPack的完整注册目录统一显示名；获取／出现由正向methodIds生成短摘要，空方法保留明确未知／不适用语义。来源、主类型与五字段搜索组合筛选，完整结果先排序再按共同40行分页；名称固定首位，其余列沿共享显隐／顺序设置。手机使用同一完整表和筛选草稿面板。

六application公开轻量entries并复用describe，纯directory按kind＋native ID组合owner声明，植物linked-fact不再单列、同名不同ID／kind不合并、品质口味不增加主行。实际主表为原版1539／Mod3479行，不相加，也不是全游戏完成率。现役六iframe、六公共definition、两环境及12页／12报告保持；新增7个真实资源均接入RESOURCE与外壳明确加载清单。构建和current-shell检查共同消费公开脚本／样式清单，未复制业务规则或引入维护工具产品依赖。

名称直接打开既有公共详情，复用关联历史、口味与临时preview，关闭恢复原名称按钮；没有新写第二份实体详情。新catalogue偏好schema1只读取自己的当前键，按profile隔离，来源／类型合法全集不随部分Mod隐藏项缩减；I/O失败保留会话选择。页码和详情preview不持久化，切环境先取消旧目录与详情，修订令牌拦截迟到结果，停用和释放沿已有组件。

## 同批问题与独立数据核对

原味果酒的苏珊消费状态原先在两态都用150／67。现料理12唯一itemEventRules明确事件5407917、SVE、任意玩家完成，消费覆盖只作用原味348的Edibility20→60；普通为50／22→150／67，四品质按现役Python规则生成明确两态整数。原始捕获不改，非空preserve果酒不套泛型覆盖，价格原有三项保留。旧料理11字段不读取、不迁移、不双格式消费。

原版布料428用现有动物加工输出和价格规则补齐普通470g、牧场主564g、工匠658g，不虚造银／金／铱布料。Mod已有料理权威价表则精确退出动物重复表，不恢复加工关系大表。种植资料继续保持上一批按原生planting ID合并的结果；咖啡豆实际只一份章节／一套控件，不恢复多处成熟天数。

[独立数据复核](../../outputs/checks/current/comprehensive-catalogue-item-data.json)通过。两料理模型按明确原生变换作完整逻辑及精确序列化对照：原版4,367,556→4,367,555字节，Mod38,690,127→38,694,132字节，仅C12字段、Mod原味348四变体与对应来源引用变化。108／404风味变体全部原值和metadata保持；实际冻结provider的全局／局部事件／四品质、所有风味两态、布料职业及Mod唯一价表均过。两次QA输入和子bundle越界探针修正已在结果保留，未修改产品迎合或重复已通过raw阶段。

C2有限比较另捕获真实数据边界问题：guide_context.price_events将完整item规则中的playerScope／consumption带进只负责售价的results与鱼加工槽。没有改变原计算值，但两字段无消费者；没有扩大许可。C3仅将此API明确投影eventId／contentPack／prices／sourceRefs四字段并深复制，料理完整from_sources保持。新投影3项必要回归通过，最终36份其它raw模型恢复原字节，两个C12模型精确保护；C1／C3两料理文件完整相同的raw原生证明保持原身份，C3实际六域provider因鱼加工数据变化而重新核对通过。

## 完整目录与视觉

[独立实际目录核对](../../outputs/checks/current/comprehensive-catalogue-directory.json)13组通过：原版、完整Mod、9个单独Mod选择，以及MC＋SVE＋CR的2572行和SVE＋RSV＋SNS的2127行。维护桥独立枚举明确原始JSON槽并调用describe，实际Chrome则读取正式候选的产品目录；每条native key、目标、名称、分类、归属、brief、规范类型／来源标签及获取短摘要完整相等。每上下文恰六种提供页，保留合法完整环境缓存不被误报为额外业务页。早期测试将缓存页总数及pack数组顺序误作合同，已只修测试并补未过组合，未重建产品。

root首先实看C1原版／Mod桌面和手机表格四图、咖啡豆手机详情两图，后又逐张接受最终C3五图：PC和手机总表、PC筛选、手机果酒事件与PC布料价表。五列完整横向表、40行结果栏、搜索与共同表格设置可用；C3实际咖啡仍仅一份种植资料，搜索与关闭焦点恢复通过。两次早期视觉探针误用body ID导致超时属于临时QA修正。[最终八类关联入口](../../outputs/checks/current/comprehensive-catalogue-kind-details.json)也真实点击通过动物、磨坊、钓点、怪物、战斗区域、工艺、技能及职业名称并关闭回原位。图片完成用途后按唯一清单退出，不留原图或Chrome临时文件。

## 事后复审

独立只读复审确认并修正一项新增问题：读取存储失败后，即使用户随后成功保存，readFailed仍会让提示声称“当前使用默认选择”。成功写入现在同时清除readFailed／unsaved，失败时仍保留当前会话值，已加正负回归。共享Descriptor的native key和详情目标比较也按明确字段规范化，合法对象字段插入顺序不构成不同实体，真实品质／口味目标冲突仍拒绝。

C1实际目录验收46／48，正常运行错误0；file／HTTP的两组桌面Mod切换失败是真实新交互问题。独立1366宽窗口确认AM复选框中心被catalogue固定名称TD命中：header是z2，而共享固定列为z4／表头12，新本地表格脱离原iframe隔离。C2只在catalogue workspace增加isolation:isolate，保留内部共享层级并让header菜单位于本地内容之上；不force click或换到首页规避。C3最终48目录及48首页全部重新实际执行通过，三类全局条件菜单中心命中与Mod勾选均正常。最终目录13也因价格通道数据变化重新实际验收，交付没有C1目录或浏览器继承放行分支。

在本批复用链范围内，独立复审未再发现未处理的确定产品缺陷：没有重复主行、按名称合并、维护数据反向依赖、旧键恢复／结构别名或旧协议回退。现役六领域隐藏页缓存、共同原生参考映射与验收时旧产物有限比较分别有真实消费者，属于当前职责，不是旧用户数据兼容。来源／类型全集与部分内容、全局条件与局部preview、页码／列状态以及mobile草稿／取消的边界均按当前合同维护；纯DOM另证迟到结果、失活、释放及旧草稿取消，不冒称真实BFCache导航实测。

仍有明确资料边界：场景对象只有已证的2／3项出现资料，其余93／102保持not-assessed；未建目标全集的20类保留null，不把未知解释为不存在或宣称全游戏完整覆盖。此次新增入口不要求先补齐这些全集，也不把个人导出状态作为通用产品前提。

## 接受与清理状态

[最终C3新图鉴48](../../outputs/checks/current/comprehensive-catalogue-browser.json)[与首页48](../../outputs/checks/current/comprehensive-catalogue-home-browser.json)有效用例全过，Windows Chrome156.0.8078.80、file／HTTP×原版／Mod×PC及390×844触摸模拟，正常page／console／request错误均0。[七项实际注册检查](../../outputs/checks/current/comprehensive-catalogue-checks.json)全部通过；首轮5通过／2旧C12验收预期失败，最小修测试后只续失败项与其前置，共11实际执行，没有改产品迎合或重跑原过5项。开发pure／真实DOM／source导航／Python15等另保留原执行身份。

[有限比较](../../outputs/checks/current/comprehensive-catalogue-comparison.json)完整38模型／12页／12报告／578冻结输入／7入口／10负例通过，其中36raw原字节及两个严格C12原生变换。C1真实菜单问题、C2真实载荷范围问题与比较器reader／CRLF／负例字段修正分别记账。曾为C1结果继承准备的辅助重组在用途取消后退出，不搬证据、不反复重跑已经完成的主正负对照；正式交付全部功能及provider均直接绑定C3。正式strict（当时输出：`outputs/checks/current/architecture-semantics-validation.json`）另核当前源码完整组装、38模型／12页／12报告和26负例通过。

[公共详情40性能](../../outputs/checks/current/comprehensive-catalogue-performance-after.json)按改动前8组固定预算逐值评判全部通过；[新目录40性能](../../outputs/checks/current/comprehensive-catalogue-catalogue-performance.json)按测前预算通过。原版first中位269.4／275.5ms，完整Mod593.1／593ms；缓存中位102.5—103.6ms，均为file／HTTP两入口。first计时前六提供页已就绪但目录未建，计时自实际首页按钮到完整行数／五列／首40行和两帧，cached实际回首页再进；不将此值当整份HTML冷启动时间。首次预算中位2000／最大4000ms，缓存300／750ms。80样本错误0，Chrome与HTTP均正常关闭。

覆盖schema4已按新正式回执生成并通过独立checker（当时输出：`outputs/checks/current/entity-coverage-validation.json`），原生集合、分类、归属、获取分轴、公共目标及65文档链接一致，20类未知全集仍null。当前README、架构、计划及覆盖审查均已同步；没有因文档或清理重建产品或重跑已通过验收。

唯一清理清单（当时输出：`outputs/checks/current/cleanup-disposition.json`）、独立同进程前后核对（当时输出：`outputs/checks/current/cleanup-independent-review.json`）、root最终读回（当时输出：`outputs/checks/current/cleanup-independent-audit.json`）及汇总（当时输出：`outputs/checks/current/cleanup-verification.json`）全部通过。固定原生PowerShell5.1.26100.9711执行一次Plan、一次Apply；独立PTY先before、Apply后原进程after，root另作正式文件读回，不冒称第二before。36目标为18目录／18文件，清除2544文件／1,414,200,257字节及297目标目录，空7／单18／多11；显式保护68、内置7、excluded0，无拒绝重试、文件系统错误或缓存外删除。

生成清单曾拒绝未知第三缓存树；只读定位为已完成test_shell_tables.py:176留下的空父目录后，生成器和独立reader仅新增该精确空目录守卫，非空／文件／reparse仍拒绝，之后才执行唯一native Plan。实际默认策略Restricted、五scope Undefined，未改变系统策略或ACL。全部绝对范围、reparse、每个文件长度／目录及Plan集合先独立核，原367字节输入和9771保护元数据前后一致；删除后缺失／残留／错误均0。缓存精确52文件／40JSON／181,644,224字节及8祖先目录，旧接受树、C1／C2／C3执行副本、图片、Chrome临时文件和诊断helper全部退出。正式index等于功能基准，两gzip真解压等于完整bundle，12页／12报告／15正式输出／4基准保持；不虚读已删578冻结副本。结束后只补本节与回执，不再跑产品检查。
