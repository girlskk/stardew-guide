# 装备属性、效果与获取查询验收

> 类型：验收记录；适用：PC 与当时共同窄屏呈现；状态：按原批次保留；执行结果见正文。

<!-- docs-evidence: {"../../outputs/checks/current/combat-equipment-checks.json":{"batch":"combat-equipment-query-2026-10-25","status":"passed","/checks/7/candidate":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-equipment-query\\candidate2\\index.html","/checks/7/buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-equipment-query\\build2"},"../../outputs/checks/current/combat-equipment-browser.json":{"batch":"combat-equipment-query","startedAt":"2026-10-25T10:32:50.218Z","buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-equipment-query\\build2","candidate":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-equipment-query\\candidate2\\index.html","status":"passed"},"../../outputs/checks/current/combat-equipment-performance-after.json":{"startedAt":"2026-10-25T10:31:44.594Z","/candidate/path":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-equipment-query\\candidate2\\index.html","/candidate/bytes":24461450},"../../outputs/checks/current/combat-equipment-delta.json":{"batch":"combat-equipment-query","buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-equipment-query\\build2","candidate":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-equipment-query\\candidate2\\index.html","status":"passed"},"../../outputs/checks/current/combat-equipment-publication.json":{"batch":"combat-equipment-query-2026-10-25","buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-equipment-query\\build2","candidate":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-equipment-query\\candidate2\\index.html"}} -->

保留用途：装备属性、效果与获取查询验收的当次需求、实施边界及执行限制。文中的版本、数量、“当前”和命令只对应所述批次；项目现在的状态见[项目状态](../status.md)，现役规则从[架构入口](../architecture/README.md)查询。

可点击机器结果已核对其批次或构建归属；同名结果被后续覆盖时，应退出相应历史证据链接并保留原执行数字。普通代码路径只记录当时输出位置，不用后来同名结果追认本批检查。

2026-10-25，按用户反馈完成装备全部九个平级分类的审计与修正。正式本地index **24,461,450字节**，最终C2 build2构建62.163秒；C1为24,460,097字节／64.161秒。未提交、推送或部署，线上仍为e9f90ab。

## 产品结果与责任

近战、远程、盾牌、护甲、鞋子、衣物、帽子、戒指、饰品保持装备下的同级平铺入口。全部类别各自提供真实字段：近战含基础伤害、速度、暴击、击退、防御及独立右键；盾牌区分原版防御与护甲容量，保留独特效果与负面属性；护甲以容量及额外效果比较；鞋子显示防御、免疫；衣帽明确部位与有Buff／已证纯外观；戒指突出实际效果；饰品说明原生饰品槽、武器钥饰或持有物／工具附件位置。

原效果目录把装备、锻造和技能混在一起，而装备行只读取额外effects，原版64近战及18鞋子均空。现在Definitions提供原生属性／效果身份，应用choices按当前表和其他筛选形成真实可匹配选项及count。非零基础属性包含负值，不宣称都是加成；共同机制不冒充装备差异。当前合法已选因内容或其他条件暂不可用时保留并说明。视图只呈现目录，不从文字推导规则。

装备适配输出schema2，specialAction从原生weaponType、镰刀入口及实际语义证据生成。完整基础右键从mechanismText移入专用字段，主表summary与详情完整text各有职责。usageSummary、effectSummary为显式字符串，已证纯外观与资料不足分开。effects.summary及overview只承担显示，原text／数值／条件全部保留。capture1来源和其真实采集工具保持，公开validate_capture与product validate2分工明确；没有旧产品双读。

获取列仅展示中文渠道和有限地点范围，例如矿井和骷髅洞穴怪物掉落，不列具体怪物或整段生成规则。点击同一装备详情的获取段，按地点显示其怪物链接；完整概率、重复roll和生成条件进入默认收起的原生details。怪物详情复用同一弹框，返回恢复所属地点／规则的展开状态、焦点和滚动。地点关联按原生ID及明确限制相交，不建立怪物×地点笛卡尔积；未知地点独立待补。商店中文名按shopId定位本包语言证据，缺中文店名明确未收录，原生交易条件与价格不变。

列／筛选目录变化后状态直接schema2／combat-v2，从明确默认列开始；当前版本合法选择正常保存恢复。没有迁移、旧键恢复、兼容按钮或第二套手机前端。职责及字段见[战斗输入](../architecture/combat-inputs.md)与[专项计划](../plans/combat-equipment-query.md)。

## 实际验证与分次身份

[检查总账](../../outputs/checks/current/combat-equipment-checks.json)为12个不同登记身份通过。C1初次9通过、1失败：actual-payload仍期望combat schema1，修正这一验收消费者为2后，仅重读输入／载荷通过。独立reader先17方法通过，再对明确旧schema1拒绝的6个受影响方法定点通过；登记2个equipment方法通过。C2执行8项受影响源码／实际产物检查，其他结果保持C1身份，不称完整套件重新执行。

[实际浏览器](../../outputs/checks/current/combat-equipment-browser.json)覆盖Windows Chrome155.0.8059.85，file／HTTP×原版／Mod×PC1366／手机390触摸模拟，80不同身份、104实际执行、正常page／console／request错误0。C1初次72为64通过／8失败：检查把“骷髅洞穴”中的“骷髅”误作怪物名单，修正按原生地点范围独立计算后8获取链路通过。C2只增加／重验16身份：获取8通过，新概览8因把共享隐藏“展开”按钮计入单元格文本而失败；改为实际内容节点后，仅续跑8通过。产品未因这两种检查误报改变。有效结果保留64项C1＋16项C2及各自实际候选。

实际验证全部装备类别可用effect选项的独立原始事实匹配和计数、逐类真实选择／清除、原生动作代表、零与负值、盾牌容量／防御／特效、衣帽和背包归属、饰品槽位、完整直接渠道、地点分组／重复roll、展开与关闭、怪物跳转及返回焦点／滚动／展开状态、手机草稿及完整文本搜索。额外5张实际类别截图补充远程／护甲／鞋子／帽子／戒指；本批实际看图16张，原图随缓存退出。手机为约定视口／触摸模拟，没有新增真机或其他系统浏览器结论。

性能前（当时输出：`outputs/checks/current/combat-equipment-performance-before.json`）[／性能后](../../outputs/checks/current/combat-equipment-performance-after.json)为受影响装备激活、真实戒指效果选择、同原生武器详情三操作，每组5新context，file／HTTP×两环境，共12有效组，原median+max(50ms,25%)／max+max(100ms,50%)预算全部通过。C1测12组60值；C2仅详情4组20值重测，前驱设置和原始计时方法保留，另8组继承真实C1身份。不测其他模块或首页，不放宽预算。

## 完整差异与本地交付

[有限差异](../../outputs/checks/current/combat-equipment-delta.json)对正式前批做完整保护：36非战斗JSON／10完整页面／12报告全相等；战斗怪物、地点、生成、掉落、工艺、技能和讨伐完整深等。1367装备投影（含25原版恢复）、2862物品逐字段限定显示变化，235完整效果原文／数值／条件／引用不变，243右键完整文字等旧机制，1516商店交易事实保留。58共同规则仅退出overview，34摘要按明确原生ID核对；新增ranged使用说明亦逐ID许可。一次性旧schema1 reader只服务此有限比较，随清理退出，不进入现役checker或产品。

510冻结生产副本等当前255声明输入，542资源片段完整绑定；当前外壳与两战斗模板／assembly／schema2载荷完整绑定，4 host负控拒绝。[正式发布回执](../../outputs/checks/current/combat-equipment-publication.json)按index最后写入，15输出读回，完整index与两profile gzip基准同步，料理／战斗各2载荷真解码。当前严格（当时输出：`outputs/checks/current/architecture-semantics-validation.json`）对本地正式index通过38完整模型、12完整内页、12报告及26负控。当前比较集为work/.build/combat-equipment-query/build2的52文件／40JSON／12报告，下一明确接受批次整组替换。

<!-- cleanup-status -->
固定原生Windows PowerShell5.1.26100.9711完成唯一schema3 Plan→独立全范围before→一次Apply→预加载stdin独立after，均exit0。实读effective Restricted、五scope Undefined，没有安全设置更改、拒绝或重试。128目标（123缓存＋5已合并结果）／1,402文件／656,701,169字节退出，52保留／177保护／内置7／excluded0，残留／错误／缺失均0。before核对152目录、7空／109单／12多目标及所有绝对范围、reparse、保护集合、Plan逐文件长度，实读510冻结副本。after实际.build精确52文件／40JSON、255生产输入、412正式证据引用闭合；正式index24,461,450字节、15输出／12内页、完整基准和两gzip及料理／战斗各2载荷真实读回。候选及冻结副本仅继承删除前真实绑定，不伪称删除后重读。当前52输入为combat-equipment-query/build2，供下一明确回归并整组替换。
<!-- /cleanup-status -->

[前批主表可读性](combat-readability-2026-10-25.md)的怪物／地点修正和其受影响性能仍有效，本记录替代其装备分类、装备状态及现役比较集部分；原战斗资料资格和来源限制继续按[初始实施](combat-module-2026-10-25.md)维护，不重复宣称其200项或首页性能为本批新测。
