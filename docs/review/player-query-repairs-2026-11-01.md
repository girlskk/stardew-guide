# 玩家查询全部问题与手机弹窗外框修复

> 类型：验收记录；适用：PC 与当时共同窄屏呈现；状态：按原批次保留；执行结果见正文。

<!-- docs-evidence: {"../../outputs/checks/current/player-query-repairs-bounded.json":{"candidate":"work/.build/player-query-repairs/candidate-final4/index.html","status":"pass"},"../../outputs/checks/current/player-query-repairs-browser.json":{"batch":"entity-details","startedAt":"2026-11-01T08:25:21.353Z","buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\player-query-repairs\\build-final4","/artifact/path":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\player-query-repairs\\candidate-final4\\index.html","/artifact/bytes":27837107},"../../outputs/checks/current/player-query-repairs-delivery.json":{"batch":"player-query-repairs-2026-11-01","buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\player-query-repairs\\build-final4","candidate":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\player-query-repairs\\candidate-final4\\index.html","status":"passed"}} -->

保留用途：玩家查询全部问题与手机弹窗外框修复的当次需求、实施边界及执行限制。文中的版本、数量、“当前”和命令只对应所述批次；项目现在的状态见[项目状态](../status.md)，现役规则从[架构入口](../architecture/README.md)查询。

可点击机器结果已核对其批次或构建归属；同名结果被后续覆盖时，应退出相应历史证据链接并保留原执行数字。普通代码路径只记录当时输出位置，不用后来同名结果追认本批检查。

2026-11-01，按用户“修复全部问题”及手机弹窗右上角×的要求实施。保留工作区既有未提交工作，不提交、推送或部署。本记录承接并替代复审清单及上一批可读性review；仍有效的边界、限制及本批执行身份汇总如下。计划见[本批计划](../plans/player-query-repairs-2026-11-01.md)，现役契约见[实体详情](../architecture/entity-details.md)与[手机接入](../architecture/mobile-integration.md)。

## 复审问题与实现

| 问题 | 本批行为 |
| --- | --- |
| F01 购买配方误列成品 | 配方购买只通过原生unlock引用呈现学习条件及费用，不显示为成品品质／份数 |
| F02 普通机器遗漏优先级 | 入口触发、原生rule顺序及首个有效输出由同一个结构化分支适配；普通、风味与复制品质共同消费，不允许后规则抢到先规则投入 |
| F03 批量／首有效输出矛盾 | 真实数量与区间进入来源及生产详情，已证泡菜白萝卜3份、酸菜红甘蓝2份、鸵鸟蛋蛋黄酱10份；动态／未解析部分明确说明 |
| F04 跨口味机器来源 | 按native品质与preserve严格过滤产物来源，松子奶／橡子奶等投入保留真实口味及对应输出 |
| F05 商店报价遗漏修正 | 战斗保留原价和原始条件，quotedPrice由现役商品及店铺修正规则生成，视图展示实际报价或明确未知 |
| F06 普通食材没有食用资料 | detailItems独立承载已证可食用原料，覆盖动物产物及真实风味构造；料理主目录保持原110／893身份范围 |
| F07 已证品质漏行 | 按同批合法收获／动物／机器／熟成状态建立变体，补蛋黄酱及四种姜汁啤酒银星／铱星等实际品质；不把全部注册物品机械扩成四品质 |
| F08 条件含义缺失 | 多人Host／Any／All范围、人物婚恋、房屋、持有物和动物室外／天气／季节限制保留；金鹅蛋的候选1%不称最终产率 |
| F09 电话奖励归属与代码 | 火焰精灵目标正确呈现马龙电话服务，内部标记保留在证据字段而不输出玩家正文 |
| F10 代码与翻译占位 | 机器标签、刺客手套算法与方向说明使用玩家中文；无法核实的配方书中文名诚实标注待补充，不猜译故事或技能 |
| F11 跨域店名退化 | 料理与战斗共同消费纯shop_contexts已证原生店铺上下文，原offer身份和独立供货条件保持 |
| F12 手机长弹窗关闭困难 | ×为dialog直接拥有的外框控件，固定右上角；正文独立滚动，底部无关闭按钮；配置×执行取消，真实应用／取消操作保留 |

用户包含的可选项一并实施：鱼塘产物／奖励和兑换材料可点击物品详情，动物／设备来源可打开同一公共详情并返回；设备材料也可进入物品详情再恢复设备弹窗。供货通用解释按明确note ID集中一次，生产表列名为“成品品质”，学习成本按原生unlock引用组织。所有实体关联、去重、状态和引用均按native ID或明确稳定复合身份，不使用中文、格式化文字或DOM反推业务值。

## 保留行为与真实限制

上一批有效边界继续保留：花蜜成品名称、作物／果树／灌木／花／花蜜／陈酿原料名称复用公共详情；鱼塘来源统一为“鱼种鱼塘”，动物获取不重复列卡片；熏鱼名和钓点鱼名可打开鱼详情并返回原焦点；日期按每日／自然周期表达。未恢复已经退出的加工及掉落大表、其他实体副产物大表、旧植物详情入口或弹弓弹药表。

食用资料与价格有明确所有者：鱼及熏鱼四品质售价复用鱼类按职业／事件计算的权威结果，料理只补营养。若同一原生ID／品质／preserve还携带不同投入属性，price/salePrices为null、保留真实priceCases并说明无法唯一确定；不会按价格制造变体、取第一个或默算0。注册对象的不可食用默认值不能覆盖已构造风味的真实食用资格。自动咖啡机无主投入仍保留已证普通品质和1份产出。

真实未收录剧情／邮件／成就中文名保持中文待补充。Krakenling两条失效鱼塘扩容引用继续明确显示配置资料异常，保留原生ID与规则，不近似替换。未升级游戏或Mod快照，不改变语义证据22项清单；来源版本和有效限制保持。

## 同批验证与本地交付

最终candidate-final4/index为27,837,107字节，build-final4为同批输入，4次fresh构建均使用统一入口，未修改生成HTML。第一候选定位处理processing独立页缺少共同CSS、旧按钮样式覆盖、combat配方镜像和局部内容投影；第二候选补全以上并通过160独立case（检查选择器与缩写ID预期修正后必要补跑）；第三候选仅精简机器来源名称为其自身链接；第四候选针对实测首次打开超预算，只优化本次调用内索引与紧邻冗余验证。正式前26,803,076字节旧index只读完整比较已完成，交付后不伪称能重新读取旧index或保留备份。

[完整有限比较](../../outputs/checks/current/player-query-repairs-bounded.json)保护38模型：34原字节相同，两料理模型由独立原生证明（当时输出：`outputs/checks/current/player-query-repairs-cooking-regression.json`）覆盖，两combat模型只允许已声明的报价／条件／手套／马龙字段，原始ID、价格、GSQ、证据与其余字段严格保护。12页、12报告及全壳完整比较；33修改资源、2新增资源、12精确literal，无整模型／整JSON忽略。278×2＝556冻结生产输入与当前源码相等。

料理主目录110／893保持，detailItems165／515，原生机器207／1623条获取、439／4589 cases。169旧机器获取逐原生分支证明，359原生来源逐分支重投影、266 compiled镜像逐完整链退出；Mod16条尚未核实的独有路线继续保留中文待核，不能静默删除。退出4旧非法变体只限V果汁中的小麦／啤酒花／茶叶（原生先匹配啤酒／淡啤酒／绿茶）及M无合法金星投入产出的风味酸奶。共同旧变体价格、食用、效果及原始refs无回归；23原生商店exact中文变化逐项记结果。42破坏负例全部拒绝。

最终实际产物检查（当时输出：`outputs/checks/current/player-query-repairs-checks.json`）6项新执行通过（含29组料理及其模型）；不受最终性能源码影响的战斗、语义列、views、动物页保留原实际检查身份，通过38模型和执行源逐字继承证明绑定。第三→四候选38模型相等，556输入仅两个声明验证源各环境变化，见最终继承（当时输出：`outputs/checks/current/player-query-repairs-final4-inheritance.json`）。不把继承写成重新执行。

[实际浏览器](../../outputs/checks/current/player-query-repairs-browser.json)在Windows Chrome156.0.8078.74执行file／HTTP×原版／Mod×PC／390×844触摸模拟，最终第四候选一次160／160独立case、三类运行错误0。覆盖所有声明／动态弹窗×外框、滚到底、844×390横屏、关闭返回／焦点、配置草稿取消及应用，机器／报价／食用／品质／口味／未知价格、材料／来源导航、独立报告及部分Mod停用恢复。8幅人工实看在第三候选完成；第四只变严格验证，无view／CSS／模板／模型变化，最终实际DOM／几何仍重新全验。验收图片退出后只保留精简核对结论，不承诺真机或其他浏览器。

性能before（原批次测量，旧同用途机器文件已退出）在实施前真实26,803,076字节正式文件采集，性能after（原始数字与执行身份已作为后续实体覆盖修复的before保留）读取最终第四候选。两次均8组40样本、同Chrome／CPU／计时／预算。第三候选全部操作成功，但HTTP Mod首次median1362.9ms超1320.5ms，已保留精简失败身份；实际phase定位4次全量验证，单次局部Map减少重复Set，退出runtime紧邻重复检查，未裁资料、未缓存可变对象通过结果、未改预算。最终8组全部median／max过原预算、40操作成功、错误0；源码新增4个验证后再改坏同一对象必须拒绝的反例通过。没有重测全站其他交互或宣称全域提速。

[本地交付](../../outputs/checks/current/player-query-repairs-delivery.json)按现役适配写回15输出，index最后；完整baseline index及两gzip推进，gzip真解压等同完整bundle。正式index的严格校验（当时输出：`outputs/checks/current/architecture-semantics-validation.json`）38完整模型、12页／12报告、556现源副本与26破坏负例通过。未提交、推送或部署。

## 清理与后续边界

固定原生PowerShell5.1唯一schema3清理完成，root独立核对（当时输出：`outputs/checks/current/cleanup-independent-audit.json`）与第二读者（当时输出：`outputs/checks/current/cleanup-independent-review.json`）before／after均实际通过。160目标（147缓存＋13精确obsolete）、3045文件1,583,580,884字节292目录退出；空8／单138／多14／缺失0，52保留／554保护＋内置7／excluded0。清理前保护7721非mutable文件路径／类型／字节及973保护目录，删除后原样；reparse／交叠／残留／错误0。

3次Plan分别包括首次受保护review目录与2退休文件冲突的预检拒绝、成功Plan后独立审计器误把缓存外13文件纳入.build覆盖集合的断言中止，以及两只读审计器按类别修正后的最终Plan；这些都在删除之前，分别记清单／内部审计问题，未误称权限错误。唯一Apply一次exit0；预载stdin／内存代码均在目标退出后独立复核，没有重建被删脚本。实读原生宿主Restricted／五scope Undefined，仅固定进程Bypass，无启动／文件系统拒绝、重试删除、ACL或安全设置更改。

删除后物理.build精确52文件176,944,062字节、40JSON、9目录；正式15输出、两gzip完整真解压、12页、684资源绑定及278当前源完整，current_shell重组原字节等于index27,837,107。556冻结源副本只保留删除前真实比较身份，不伪称删除后能重读。下一明确接受批次整组替换当前52输入。普通机器结果按同用途覆盖current，旧无消费者review／日志与临时诊断退出。源数据快照与22语义证据保持；普通对象／茶苗／原生制作材料及pylibs/html-qa按真实消费者保留。
