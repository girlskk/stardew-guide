# 种植资料重复修复与综合图鉴开工审查

> 类型：验收记录；适用：PC 与当时共同窄屏呈现；状态：按原批次保留；执行结果见正文。

<!-- docs-evidence: {"../../outputs/checks/current/plant-detail-dedup-delivery.json":{"batch":"plant-detail-dedup-2026-11-06","buildRoot":"work/.build/plant-detail-dedup/build-accepted","candidate":"work/.build/plant-detail-dedup/candidate/index.html","status":"passed"},"../../outputs/checks/current/plant-detail-dedup-comparison.json":{"batch":"plant-detail-dedup-2026-11-06","buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\plant-detail-dedup\\build","candidate":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\plant-detail-dedup\\candidate\\index.html","status":"passed"},"../../outputs/checks/current/plant-detail-dedup-browser.json":{"batch":"entity-details","startedAt":"2026-11-05T17:24:40.795Z","buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\plant-detail-dedup\\build","/artifact/path":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\plant-detail-dedup\\candidate\\index.html","/artifact/bytes":28865440}} -->

保留用途：种植资料重复修复与综合图鉴开工审查的当次需求、实施边界及执行限制。文中的版本、数量、“当前”和命令只对应所述批次；项目现在的状态见[项目状态](../status.md)，现役规则从[架构入口](../architecture/README.md)查询。

可点击机器结果已核对其批次或构建归属；同名结果被后续覆盖时，应退出相应历史证据链接并保留原执行数字。普通代码路径只记录当时输出位置，不用后来同名结果追认本批检查。

后续状态：本页保留种植双角色修复与当时开工分析的原执行身份。原味果酒、布料及目录待办随后已在[综合图鉴实现批次](comprehensive-catalogue-2026-11-06.md)完成；本页分析段不再表示当前待办，也不再指向现役比较输入。

2026-11-06。用户要求先修咖啡豆详情重复，再分析综合图鉴实现前的剩余完善项。修复范围见本批记录；已本地交付新index **28,865,440字节**，[交付回执](../../outputs/checks/current/plant-detail-dedup-delivery.json)通过。比较基准仍按真实执行身份记为index28,864,762字节及detail-condition-placement/build-accepted52文件。本批不实现综合图鉴，不自动扩修以下审计发现，不提交、推送或部署。

## 种植资料去重

重复来自crops application同时按种苗与收获物两个角色为同一planting ID生成章节。现役完整枚举为原版433咖啡豆，Mod另有Cornucopia_Soybeans大豆、Cornucopia_SesameSeeds芝麻籽、Cornucopia_CuminSeeds孜然籽，均为normal。实现按由nativeSeedId和harvestRuleId定义的稳定planting ID唯一生成；同一物品兼两角色时保留crop-seed-plant身份并合并完整事实，不硬编码四项名单或中文名称。

合并后保留成熟、复收、肥料／农业学家控件、参考成本、所有产物／数量／售价、来源摘要及notes／inlineNotes／plantingNotes；自身种苗和自身产物不生成再打开自己的链接，其他产物仍为公共引用。摘要已放在合并章节时不再重复种苗获取章节。不同种苗、同名不同ID、normal／early等真实规则继续独立。

唯一生产资源变动为crops/application.js，公共facet8、descriptor2、设备3、料理11和条件／偏好版本保持；纯规则与原始数据不变。模型回归已通过；新增夹具首次把既有“当前收获物”栏目误写为“收获物”，仅修测试预期，没有改产品迎合。

一次从空目录统一构建，两环境24阶段／282生产输入通过，唯一候选即最终接受产物。[有限对照及实际QA](../../outputs/checks/current/plant-detail-dedup-comparison.json)首次完整通过：38原始模型字节相同，12页／12报告仅许可该单资源，所有其它资源／literal／JSON／markup／text输入与顺序完整保护；报告实际bytes、UTF-8及原换行往返、完整旧／新外壳绑定、564冻结副本和7当前入口首末字节、12有限负例通过。

原版1／Mod4个自种项由原生Data/Crops独立枚举，4肥料×3农业学家状态共12／48次实际查询，合并结果与旧两角色明确事实并集相同；非受影响原版109／Mod549个plain引用完整facet相同。Mod两个共享产物组及绿豆normal／early保持独立。注册实际检查（当时输出：`outputs/checks/current/plant-detail-dedup-checks.json`）5通过／133明确不在请求范围，含input、完整payload／pages／shell与current-views；开发已过模型未重复跑。

[Chrome专项](../../outputs/checks/current/plant-detail-dedup-browser.json)覆盖file/HTTP×原版/Mod×PC1366×900和390×844触摸，8有效组全部通过、运行错误0。首跑8组在测试选择肥料后焦点断言失败：selectOption未主动focus，产品正确恢复先前农业学家焦点。仅在helper补focus动作后同候选恢复8组，原严格断言保留，总16执行；没有产品修正或第二次构建。独立原生预期咖啡成熟10、复收2、数量4+0.02/0.98、售价15、旅行货车报价2500及三生长状态10／9／8通过；其它Mod3项公共查询、绿豆两规则、返回／关闭复位／全局与原表不变均过。PC／手机两图由root逐张实际接受，只有一份种植资料和一套控件；图片用途结束后清理。

15正式输出、4功能基准逐字节读回，index最后写入，两完整gzip真解压与bundle相同；正式strict（当时输出：`outputs/checks/current/architecture-semantics-validation.json`）另核38模型／12页／12报告／26负例及当前完整组装通过。新比较树plant-detail-dedup/build-accepted为52文件／40JSON／181,586,238字节。共享视图、价格／生长规则未改，未重新测上一批40详情性能，也未冒称本批性能通过。[覆盖清单](../plans/comprehensive-catalogue-coverage.md)已以新接受身份生成并经独立checker通过，所有实体／分类／资料计数与上批相同，分析发现没有标为已修。

唯一清理清单（当时输出：`outputs/checks/current/cleanup-disposition.json`）、独立原进程复核（当时输出：`outputs/checks/current/cleanup-independent-review.json`）、root最终读回（当时输出：`outputs/checks/current/cleanup-independent-audit.json`）与汇总（当时输出：`outputs/checks/current/cleanup-verification.json`）通过。固定原生5.1.26100.9711一次Plan／一次独立before／一次Apply／原PTY after；root另作最终读回，不冒称第二before。实际11目标（4目录／7普通文件）、810文件／587,283,508字节／82目录退出，空0／单7／多4、保护68／内置7／excluded0，无缓存外删除、拒绝或重试。默认Restricted、五scope Undefined，未修改系统策略／ACL。全部范围／reparse／长度／目录／Plan集合先核，删除后剩余／缺失／错误0；360原字节及9692文件／目录metadata保持，index等基准、两gzip、12页／12报告绑定保持。.build精确52／40JSON／181,586,238字节及8祖先目录，旧候选、执行副本、图片、Chrome临时文件、脚本和上一接受树已退出。不虚读已删564副本，结束后只补文档和精简状态，不重跑已过产品检查。

## 开工结论

当前已收录范围的身份、归属、分类、轻量描述与公共详情桥接已具备复用基础，本次只读审查没有确认新的P0级开工阻塞，也没有证据要求重启已完成架构修复。应将“现有详情已知错误修复”“综合模块本身的首批实现合同”和“后续新增内容”分开推进，避免把全游戏未知资料全部设为前置条件。

以下是具体待办与验收边界；本轮仅分析这些项目。

### 优先处理的现有条件值错误

Mod原味普通果酒引用`{id:'(O)348',quality:0,preserve:null}`，当前已接受应用在`susan=false/true`两态均显示体力150、生命67，且没有对应原味食用事件开关。原生[SpecialOrder.json](<../../data_sources/2026-10-02/mods/Stardew Valley Expanded/[CP] Stardew Valley Expanded/code/OtherEvents/SpecialOrder.json>)的Changes13明确在任意玩家完成5407917后将348 Edibility20改60，按[Object恢复规则](../../data_sources/semantic-evidence/game/Object.cs:3912)应分别为50／22与150／67。

现役[价格事件适配](../../pipeline/src/stardew_guide/data/price_events.py:26)只投影Price，[料理事件投影](../../web/pc/features/cooking/model.js:42)也只更新价格；这是已有合法条件数值不正确，不是未核资料。优先级P1，建议在复用现有详情进入综合图鉴前处理。验收为原味四品质×事件两态，并保护带preserve的果酒：原生[ObjectDataDefinition](../../data_sources/semantic-evidence/game/ObjectDataDefinition.cs:292)会按投入水果覆盖风味实例Edibility，不能把泛型348补丁直接套给全部口味。上古水果果酒当前两态138／62，已有证据不要求改变。

### 可以与综合表并行补齐的详情资料

原版`(O)428`布料的料理／动物／战斗facet均ready但sections为空，鱼类不提供该项。现役animal-data objects/428及织布机路线已经有470g事实；[动物应用](../../web/pc/features/animals/application.js:103)接受加工输出，但只在直接动物产物分支生成售价。Mod布料已由Morgan相关料理事实提供价格，因此本次证实的缺口为原版轻量价表投影。

优先级P1资料补齐，可与总表并行，不阻塞既定五列的身份／分类／搜索开发。复用现有价格规则、合法品质和职业，不恢复加工关系大表。验收至少为普通470g、适用职业、非食用不生成恢复表、Mod只有一个权威价表。

### 随综合模块首批实施的产品合同

1. 产品枚举：外壳[公共详情服务](../../web/pc/shell/app.js:91)目前只提供query，各领域describe按引用查询；职业entries只覆盖自身。全量枚举目前在[维护桥](../../tools/checks/entity_descriptions.cjs:79)逐JSON槽构造，它可以验证覆盖，不能成为产品运行依赖。综合模块应消费各领域明确的轻量目录／描述投影，仅依赖当前内容环境；其他模块的季节、搜索、设备、分页、列配置和收益规划不得裁剪总目录。验收包括原版／完整Mod／合法部分Mod组合的原生集合与详情目标闭合。
2. 行身份：复用现有main／linked-fact政策，原版1539／Mod3479个主候选，另55／277个植物定义作为关联事实，不再复制成植物主行。按kind＋native ID为行键，不能按名称去重；现有主候选有32／83组同名。例如战斗区域BugLand与钓点BugLand|都叫突变虫穴，Ring.Combine工艺与(O)880物品都叫组合戒指，(H)57／58／59均叫派对帽。保持独立行并以类型／简介区分，同名排序再用稳定行键打破平局；名称点击打开各自detailReference。统一地理实体合并属于后续设计，不临时按名称合并。
3. 类型和标签：共享[descriptor分类及中文主类](../../web/pc/features/items/descriptor.js:7)已覆盖所有现役主候选，可直接复用primaryId。tagIds含11种没有中文label的实际角色／场景细分代码；若本期只按主类型筛选无需新增一套分类，若开放多标签筛选则先登记开放标签的中文展示名，不能把内部代码直接显示给玩家。
4. 获取／出现短列：Mod布料当前摘要有“可由已收录设备加工取得。；设备加工”语义重复，因为[组合器](../../web/pc/features/items/descriptor.js:64)只按完整字符串去重，methodIds已经唯一。总表宜复用公开methodSummary按结构化方法压成短说明，具体条件进详情；不按中文strip，不从DOM反推，也不以通用获取资料覆盖场景appearance未知。来源列仍只表示原版／具体Mod归属。
5. 搜索和呈现：现有权威名称、类型label、sourceLabel、brief、获取summary足以支持第一版搜索；不额外承诺尚无统一字段的英文名搜索。仍为名称、类型、来源、获取／出现、简要说明一张表，完整详情复用；目录加载、无结果、部分内容环境和手机完整表格属于新模块验收，而不是要求先重写全部现有页面。

### 不应再设为开工阻塞的明确边界

- 场景对象95／105中仅2／3有已证appearance，其余93／102准确标not-assessed，例如(O)32、(O)343。缺的是完整出现条件，不是身份／分类。可显示出现资料暂未收录并打开已有交互事实，不能将未知解释成不存在，也不能用一般掉落／商店取得冒充场景生成。
- 现役台账1594／3756是覆盖身份，不是主表行数或全游戏完成率；所有主候选已有非空detailReference，但只读目标闭合检查不能冒称再次实际点击了全部详情。原版与Mod不能相加。
- 工具、完整大型物件、家具、完整建筑、NPC、商店、任务、全地点等20类目标全集仍按用户决定后置，targetCount／missingIds继续null。先做当前已收录范围的综合表不应宣称已完整覆盖全游戏。
- 公共详情分派、权威元数据、分类映射、原生商店身份去重和局部preview／全局条件边界已经存在，本次没有找到需要为总表额外清退的实际旧版本兼容路径。结论限于本次审查的复用链，不宣称逐行审计了整个仓库。

建议顺序：完成本批重复修复交付；优先修原味果酒事件条件；布料资料与短摘要可并行补齐；综合模块第一批实现产品枚举、明确行政策和五列查询。20类新增继续分批建设，不再以全部unknown清零为开工门槛。
