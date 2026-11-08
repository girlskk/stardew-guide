# 搜索命中、怪物地点组合行与详情

> 类型：验收记录；适用：PC 与当时共同窄屏呈现；状态：按原批次保留；执行结果见正文。

<!-- docs-evidence: {"../../outputs/checks/current/combat-search-details-completion.json":{"batch":"combat-search-details-2026-10-27","recordedAt":"2026-10-27T16:40:57.429182+00:00","status":"complete"},"../../outputs/checks/current/combat-search-details-browser.json":{"batch":"combat-search-details","startedAt":"2026-10-27T15:40:51.863Z","buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-search-details\\build","candidate":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-search-details\\candidate\\index.html"},"../../outputs/checks/current/combat-equipment-query-browser.json":{"batch":"combat-equipment-query","startedAt":"2026-10-27T15:49:51.175Z","buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-search-details\\build","candidate":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-search-details\\candidate\\index.html","status":"passed"},"../../outputs/checks/current/search-presentation-browser.json":{"batch":"search-presentation","startedAt":"2026-10-27T16:09:24.524Z","candidate":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-search-details\\candidate4\\index.html"},"../../outputs/checks/current/combat-search-details-validation.json":{"batch":"combat-search-details-2026-10-27","recordedAt":"2026-10-27T16:39:23.482200+00:00","status":"passed"},"../../outputs/checks/current/combat-search-details-delta.json":{"buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-search-details\\build4","candidate":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-search-details\\candidate4\\index.html","status":"passed"},"../../outputs/checks/current/combat-search-details-c2-projections.json":{"buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-search-details\\build2","candidate":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-search-details\\candidate2\\index.html","status":"passed"},"../../outputs/checks/current/combat-search-details-c3-projections.json":{"buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-search-details\\build3","candidate":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-search-details\\candidate3\\index.html","status":"passed"},"../../outputs/checks/current/combat-search-details-c4-projections.json":{"buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-search-details\\build4","candidate":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-search-details\\candidate4\\index.html","status":"passed"},"../../outputs/checks/current/search-presentation-performance-after.json":{"batch":"search-presentation","startedAt":"2026-10-27T16:13:59.046Z","candidate":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-search-details\\candidate4\\index.html"},"../../outputs/checks/current/search-presentation-performance-attempts.json":{"batch":"combat-search-details","updatedAt":"2026-10-27T16:02:24.876928+00:00"},"../../outputs/checks/current/combat-search-details-performance-after.json":{"startedAt":"2026-10-27T16:16:05.584Z","/candidate/path":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-search-details\\candidate4\\index.html","/candidate/bytes":24679923}} -->

保留用途：搜索命中、怪物地点组合行与详情的当次需求、实施边界及执行限制。文中的版本、数量、“当前”和命令只对应所述批次；项目现在的状态见[项目状态](../status.md)，现役规则从[架构入口](../architecture/README.md)查询。

可点击机器结果已核对其批次或构建归属；同名结果被后续覆盖时，应退出相应历史证据链接并保留原执行数字。普通代码路径只记录当时输出位置，不用后来同名结果追认本批检查。

2026-10-27启动，2026-10-28完成本地验收、交付及清理。前置正式24,624,836字节；最终正式24,679,923字节，v7六模块、战斗事实5、战斗偏好6。保留用户原有工作，未提交、推送、部署或核验线上。R0至R7不重启。

[最终完成回执](../../outputs/checks/current/combat-search-details-completion.json)汇总实际阶段、验收与独立只读核对；功能含PC及390px触摸模拟，40组性能仅PC，报告范围文字已与实际selection一致。所有测量原值保留，未因回执或文档修改重复执行。

## 最终行为与所有权

地点主表按location／monster组合逐行，怪物主表按monster／location组合逐行；奖励只来自本行原生组合。row.id使用带sourceKind的稳定原生复合身份，entityId仍用于真实主实体详情。搜索、排序、分页、列设置及点击均消费明确字段，不按显示名、列位置或DOM反查身份。地点默认name→monster，怪物默认name→locations→drops，手机固定名称而相邻显示另一组合成员。

实际原版怪物123行＝74已知组合＋49未定位行，地点74已知组合；Mod怪物406＝339已知＋67未定位，地点340＝339已知＋1资料空缺。已知组合没有奖励也保留。区域独立、未定位及空资料分别为regional／unlocated／empty，不把null扩大为全集；当前真实数据没有regional主表行，该类型只在纯模型／DOM覆盖，实际浏览器明确不适用。来源筛选继续指当前模块主实体来源，不把地点和怪物来源混作一个身份。

Model.monsterDetailQuery／locationDetailRelations复用现役关系规则，显式消费sourceKind。只有通用详情或用户主动清空范围才用range。View私有history携monsterId／locationId／rewardItemId／sourceKind、文字、页码、折叠、焦点和滚动；特殊范围在实时单选控件内清晰显示，不增加参数横幅，也不创造假地点／怪物实体。两方向掉落范围一致。

六模块共用shared/search-text.js与CSS，匹配保持trim及大小写不敏感的整段literal includes。领域只对并列展示副本稳定置首，原生已选ID优先，其次文字命中；用户行排序、配方步骤、季节、品质和食物／饮品／Buff顺序不变。Text／mark安全构造高亮，无innerHTML替换。隐藏说明或尾部内容命中时，领域显式提供有限searchMatchText，名称下显示摘录；已可见命中不重复补句。新两技术资源在六内页及真实独立报告model前恰一份，261输入及明确消费者接入。

Model.rewardTablePresentation唯一投影实际dropMonsters／dropLocations、共同条件与备注、caseGroups、按怪物概率、variantGroups及完整原成员。地点奖励表加掉落怪物，怪物奖励表加实际掉落地点；多情况先看简短按怪物概率，展开再看特殊规则，父说明只呈现一次，变体表只列差异。固定配置明确为指定变体固定掉落，不当作通用击杀概率；互斥情况不相加，独立判定、重复权重槽和原生roll不删除。嵌套“查看掉落来源”目录及其样式／历史链退出，装备自身获取方式仍保留逐怪物／地点的五列来源和40分页。

技能主表显示实际5→10分支名称、简短效果与前置；完整树仍为同一详情。50等级提供required unlockRefs，28可靠配方输出＋4盾牌选项按原生ID复用现役item详情。奇械师／圣骑士原等级说明混入对方作者key，已按各自原生GetExtraLevelUpInfo修正。弓配方占位0不能证明真实制作产物，outputItemId改null，Mod闭包仅删除由该错误引入的(O)0，不误链杂草；该缺口明确保留。

地点entryText／entrySourceRefs和spawnContextText分开。现有原版12／Mod37地点证据均不足以证明完整入口门槛，因此进入列明确“进入条件未收录”，进入来源为空；原accessText原刷新原文保留为spawnContextText，旧键退出。Data/TriggerActions的入场后生成、Dungeons区域／地图池、原生combat初始化片段都不能冒充入口解锁依据。没有按个人当前解锁裁剪资料，也没有凭记忆补工具、钥匙或剧情条件。

## 实际发现与修复

C1实际搜索发现鱼类上下文读取了需要profession的价格列，非空搜索停止重绘；C2限定为原本支持的文字语义列，价格仍消费明确职业参数，三职业×两组可见列定点保持数值。C3将料理摘录优先取可读名称／说明，避免无关food／drink槽ID混入中文片段，原搜索index和条件不改。

C3真实file／原版PC探针显示：搜索原版71行，隐藏pack后应用正确提供71摘录但视图0摘录／0可见高亮。C4统一prices、smoking、ponds、sites-view的非空查询显示签名，包含本表visibleColumns；空查询和仅改列序保持原缓存，钓点不因此重置页码。八个实际身份各走五表隐藏／恢复，共40流程，逐native rowId和数值核对。该独立问题探针与三主表视觉观察单列，不混入登记功能执行计数。

## 功能、来源与版本证据

[组合行专项](../../outputs/checks/current/combat-search-details-browser.json)48最终唯一身份接受，读取C1 24,679,223字节；实际58执行，首38通过／10检查适配失败，仅重测10。8项错误是全目录与specific/common奖励ID命名空间期望不一致，2项手机检查早于原生toggle惰性建表；均未靠修改产品或放宽断言通过。[装备必要smoke](../../outputs/checks/current/combat-equipment-query-browser.json)8通过，仍核黑暗剑2／15来源、完整条件、真实pointer pair、单弹框与返回焦点／导航时点滚动。

[六域搜索](../../outputs/checks/current/search-presentation-browser.json)48最终身份接受，实际84执行：C1 48中32通过／16失败，C2相关16通过，C3料理8中4通过／4过严验收断言失败，同C3仅补原版4通过，C4鱼类8通过。C1八个鱼类page error属于已修真实缺职业错误；料理尾材料原例未被该菜真实searchText索引，换成真实可匹配例而不扩搜索语义；C3错误要求所有命中都有额外摘录，实际可见命中不应重复，修断言后复测。最终来源为C1四域32＋C3料理8＋C4鱼类8，每项标真实artifact和cohort，当前errors0。

登记功能合计104不同身份／150实际执行＝120通过＋30初次或复测失败，最终均有通过证据。Windows Chrome156.0.8078.48、Node24.22.1，原版／Mod、file／HTTP、PC1366及390px触摸模拟；原版无独立技能和实际无regional行均明确不适用，不冒称实测其内容。root查看四张专项／料理截图及C4额外Mod-PC地点、怪物、技能三主表截图；其余自动截图不声称逐张人工看过，没有真机或iOS新承诺。

核心C1七个登记先通过，actual-payload尚用旧schema4测试期望被当前5正确拒绝；修当前消费者后定点通过。C2鱼类应用／实际载荷、C3料理模型及实际29项产物检查（当时输出：`outputs/checks/current/cooking-artifacts.json`）通过。[最终定点汇总](../../outputs/checks/current/combat-search-details-validation.json)接受11个唯一登记检查，注明各自实际C1／C2／C3执行来源，保留两次原失败回执及后续通过位置，不改写原失败为通过。料理actual VM最初遗漏新SearchText依赖，只补实际资源清单；一次直接调用缺reports-root在入口即拒绝，不计为执行通过。Python规则35、组合17、传输17、renderer及共享安全／Unicode、领域应用／DOM／缓存、登记新增和退休定点分别通过，未因文档或检查修正重复整套。

[最终有限差异](../../outputs/checks/current/combat-search-details-delta.json)实读C4：36非combat JSON字节相同，两combat只接受schema5、50解锁引用、两技能指定文案／来源、弓错误闭包和地点三字段精确白名单；掉落、概率、装备、怪物、刷新、工艺、讨伐和其余地点字段不变。六MD字节同，六HTML仅明确完整资源tag替换和两新资源精确插入（既有CRLF序列化也严格保护）；12完整页的有序assembly／literal／input保持白名单，522冻结源码、576资源片段绑定，18反例拒绝。

[C1→C2](../../outputs/checks/current/combat-search-details-c2-projections.json)仅fish/application.js，两鱼页及对应两报告；[C2→C3](../../outputs/checks/current/combat-search-details-c3-projections.json)仅cooking/model.js，两料理页，38JSON及12报告全等；[C3→C4](../../outputs/checks/current/combat-search-details-c4-projections.json)仅四鱼视图的8副本／片段、两鱼页和两鱼报告。三份各4拒绝反例，保留实际阶段，明确支持未受影响身份复用，不称它们在最终候选重测。

## 性能、本地交付和清理

六域前测（当时输出：`outputs/checks/current/search-presentation-performance-before.json`）[与后测](../../outputs/checks/current/search-presentation-performance-after.json)24组、各5新上下文样本，真实输入到已保存查询／非空匹配行及两paint，计时外先确认例子非空再清空；前后各120有效计时。首轮动物选例未匹配实际动物毛及料理准备不成立，已中止精确Node及其自有Chrome树，[保留精简尝试](../../outputs/checks/current/search-presentation-performance-attempts.json)，无有效预算；修验收例／预检／超时后完整前测重取。24组原预算全部通过，后测median30.0–60.0ms，最大60.6ms。

详情前测（当时输出：`outputs/checks/current/combat-search-details-performance-before.json`）[和后测](../../outputs/checks/current/combat-search-details-performance-after.json)四入口×两协议×两环境＝16组，各5样本、前后各80计时，同事件与就绪口径、原预算全部通过；后测median20.5–37.6ms、最大38.1ms。后测按用户新设计点击明确Woods／Green Slime组合，前测为原单主体入口，意图范围变化明确，不将范围收窄说成算法提速。两套独占顺序执行，共40组，不扩至无关交互。

本地交付（当时输出：`outputs/checks/current/combat-search-details-publication.json`）用现役adapter写15输出、index最后替换；完整基准和两gzip实际解压均等本批bundle。当前严格（当时输出：`outputs/checks/current/architecture-semantics-validation.json`）实读正式index、38模型、12页／12报告、26负控及522冻结源通过。

固定原生PS5.1.26100.9711 Desktop在Plan前实读配置effective Restricted／五scope Undefined；正常固定Bypass进程入口，无策略或ACL改动。唯一schema3清单138目标＝131cache＋7精确废弃browser，root before与独立全目标复核（当时输出：`outputs/checks/current/cleanup-independent-review.json`）均逐项核绝对范围／reparse／重叠／保护和Plan文件路径长度／284目录／空8单115多15。一次Apply删除2854文件／1,331,214,581字节，无拒绝或重试。

预加载stdin独立after（当时输出：`outputs/checks/current/cleanup-verification.json`）确认.build恰52文件／40JSON、15正式输出、两gzip／12页及料理combat各两载荷、261源及413证据／238引用闭合；残留／错误／缺失0，52保留／110保护／内置7／excluded0。七个旧关系browser无现役消费者，registry退出并由新48接管，纯模型／装备／模块及有效性能脚本保留。旧候选、冻结副本、截图、探针和一次性工具退出，只保留真实删除前源绑定结论，不冒称删除后重读。当前比较输入为combat-search-details/build4，下次接受批次整组替换；未提交、推送或部署。
