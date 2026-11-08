# 按地点的怪物刷新规则详情

> 类型：验收记录；适用：PC 与当时共同窄屏呈现；状态：按原批次保留；执行结果见正文。

保留用途：按地点的怪物刷新规则详情的当次需求、实施边界及执行限制。文中的版本、数量、“当前”和命令只对应所述批次；项目现在的状态见[项目状态](../status.md)，现役规则从[架构入口](../architecture/README.md)查询。

本页列出的 `outputs/checks/current/` 路径是当时输出位置；同名文件可能已被后续批次覆盖，不能据其现在的内容追认本批检查。

2026-10-25，按[方案](../plans/combat-location-spawn-rules.md)和[契约](../architecture/combat-inputs.md)实施。当前基准为animal-equipment-layout/build、正式24,544,759字节，保留动物设备、条件布局及其它已有工作，不提交、推送或部署。

## 规则审计与展示选择

原版14条spawn事实形成74个怪物／地点配对，72对只有1条，两个火山飞行怪各有初始化与定期追加2条。Mod281条事实形成339对，82对有多规则；79对全为候选池，其中59对在各条件下的该怪物候选抽取率相同、20对不同。其余3对混合原生与追加或初始化口径，不能相加／平均为总遇到率。

绿色史莱姆／秘密树林5条是原版按季节有效格判定，加SVE四季各一条候选配置；高地26条还包括四季致敬池普通／低内存8条、四季主池普通／低内存8条、春夏稀有事件2条、四季伏击4条、四季种子池4条。季节及模式分支可能互斥，不同子区域与生成池则可能独立工作，因此保留原生规则身份，不按显示相似性删规则。

概览采用地点／刷新概率／刷新规则三列，地点实体链接保持，每地点只显示同口径概率概览和规则入口。新详情严格以native monsterId＋locationId定位，未知pair明确无资料，不回退到其它地点。FTM／SpaceCore字段相近用表格比较；原版与脚本的触发差异较大，用分组说明，明确profiles可在组内小表比较。

## 实施边界

数据只改善现役spawn四个展示字符串，schema3、259生产输入、413来源及概率域保持。原生条件对象、时机数值、区域配置、候选、关联和概率事实全部保留。负Any的持有物／事件条件是所有玩家均未满足，不误写任意玩家未满足；已知物品中文通过原生ID定位。无事件名称时显示原生事件ID并说明名称未收录，不编造事件标题。

06:00–06:00仅表示原配置窗口，不推断全天／只一次；无并发值仅表示该区域未设置，不承诺全局无限。区域字符串有三种原生数字语法，本批没有解析器语义证据，默认显示记录数，展开保留原始地图坐标，不猜矩形或面积。原版父规则有时覆盖多种怪物分支，明确提示整体规则背景，已证profiles只过滤当前怪物，其余未量化分支不捏造单怪物数值。

Model公开按pair的唯一规则投影及惰性概览。View仍为同一弹框、私有section和history.locationId，原地点／怪物的出现规则入口统一复用该投影，不保留另一套原文墙。返回恢复原生pair、展开、内外滚动与焦点，停用／释放复用原监听与待执行帧退出路径；无新增shell路由、公开实体、偏好、存储或通用补丁框架。

## 执行状态

实施、实际产物验收、本地交付及唯一清理均完成。C1构建62.691秒／24,558,988字节；看图后C2仅修手机长标题挤压返回／关闭按钮，以及同构表里完全相同的说明逐行重复。按钮保留单行；共用说明精确去重后移至组段，不同说明仍逐行保留，不改Model／数据／业务。C2构建62.822秒，正式24,559,339字节。

检查总账（当时输出：`outputs/checks/current/combat-location-rules-checks.json`）8个不同登记通过：规则数据、Model、新native-pair纯检查、视图、运行时、输入、实际combat及全载荷。C2只复核视图和当前完整产物绑定（依赖Model一并执行），未改源码检查保留C1真实身份。另有24条入口合同通过。新纯检查覆盖同名不同ID、缺失pair不回退、真实未定位scope、概率口径、结构化变体和原规则闭包；当前原版74pair／76规则行、Mod339pair／664规则行全量只读投影通过。

新交互矩阵（当时输出：`outputs/checks/current/combat-location-rules-browser.json`）32个不同身份通过，现役定向消费者（当时输出：`outputs/checks/current/combat-location-rules-consumers.json`）24个不同身份通过。Windows Chrome155.0.8059.85，file／HTTP×原版／Mod×PC1366／手机390触摸模拟，正常page／console／request错误0。新矩阵实际56次（C1完整32＋C2受影响规则／返回24，概览8保留C1），现役实际32次（首轮24＋history期望修正后仅复测8），合计56不同身份／88次实际执行。没有重跑完整装备、奖励或其它模块矩阵。

源码纯DOM首次遇Node跨realm数组原型差异，使用Array.from归一测试；现役history首次误断言进入目标地点后不存在任何关系表，而新地点正确有location-monster-spawns，改为原scope释放、目标只含自己实际scope后8项复测通过。均未放宽规则／返回／焦点断言，未为测试改产品。generic monster/location的出现规则也进入同一公开pair投影，旧原文墙helper及无消费者焦点属性已移除。

实际人工查看8张最终适用图（2张未改C1概览＋6张C2原版／混合／纯FTM详情，含PC／手机），另6张C1图用于定位；不声称全部自动图片都经人工检查。手机保持完整表格和固定首列，横向滚动、详情展开、关联到地点、多级返回、原行焦点／内外滚动和停用释放均通过；没有新增真机或iOS承诺。

有限差异（当时输出：`outputs/checks/current/combat-location-rules-delta.json`）38模型／12页／12报告、518冻结输入与552片段全部按同批绑定。非combat36模型、10页与12报告逐字节同animal基准；combat仅允许四个展示字符串改变，其余原生条件、区域、时机数值、候选、概率、关系及来源全部相同。C1／C2完整combat-data另外逐字节全等（原版3,044,675字节，Mod7,093,592字节）。实际259条FTM条件无未分类兜底，包含272个CP谓词、57个GSQ谓词；4个物品中文独立对照原生Data_Objects，7个事件ID／正反主体、153需玩家在场／106不需、107个06:00–06:00和2个未设并发均核实。C2在完整数据全等后明确继承该来源抽查，没有伪称重测。

性能前（当时输出：`outputs/checks/current/combat-location-rules-performance-before.json`）仅测原刷新概览4组，性能后（当时输出：`outputs/checks/current/combat-location-rules-performance-after.json`）测概览及新详情8组，各5新context，全部通过。旧概览沿原前值＋max(50ms,25%) median／前值＋max(100ms,50%) max预算；新增详情用预先声明的现役300ms／750ms预算，没有伪造前身。最终最大median概览37.4ms／新详情40.4ms，最大样本39.4／42.1ms，错误0；导航前置不计新详情click计时，其它操作不测。

## 正式交付与清理

本地交付（当时输出：`outputs/checks/current/combat-location-rules-publication.json`）15输出index最后替换、完整基准index及两gzip真正解压与完整bundle等同，12页和料理／combat各两载荷读回完整。当前严格（当时输出：`outputs/checks/current/architecture-semantics-validation.json`）对正式index完成38模型／12页／12报告、26负控及518源码绑定。未提交、推送或部署，线上e9f90ab保持原身份。

固定原生PS5.1.26100.9711实读effective Restricted／五scope Undefined，沿唯一schema3 Plan→独立全范围before→一次Apply→预加载stdin独立after均exit0，无系统策略／ACL更改、拒绝或换入口重试。本轮batch先从同一清单实际读取，Plan／Apply复用同值。120缓存目标／1413文件／661,133,509字节退出，52保留／66保护／内置7／excluded0，残留、错误、缺失0；没有缓存外废弃文件删除。

独立复核（当时输出：`outputs/checks/current/cleanup-verification.json`）before逐项核对145目录、4空／106单／10多目标、绝对范围／reparse／交叠／全部保护和Plan文件长度，实读518冻结副本；after实际.build精确52文件／40JSON，259源和413战斗证据路径／引用闭合，15输出／完整基准／两gzip及所有载荷保持。图片、Chrome操作、一次性有限比较及旧比较集退出，已删候选／冻结副本只继承before真实绑定，不声称删除后重读。当前52比较集为work/.build/combat-location-rules/build2，下次明确接受批次整组替换；不新增备份／哈希，文档收口不触发无关重建或重验。
