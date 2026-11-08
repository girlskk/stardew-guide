# 公共资源去重与苏珊条件共用

> 类型：历史计划；适用：PC 与当时共同窄屏呈现；状态：按原批次保留；执行结果见正文。

保留用途：公共资源去重与苏珊条件共用的当次需求、实施边界及执行限制。文中的版本、数量、“当前”和命令只对应所述批次；项目现在的状态见[项目状态](../status.md)，现役规则从[架构入口](../architecture/README.md)查询。

2026-10-24。用户明确先处理公共JS／CSS／相同数据块去重及普通Mod／苏珊奖励共用，苏珊奖励不再保存整套重复代码。本批不实施此前分析中的新增JSON压缩、整页压缩、线上分包、LFS或第二套离线前端；保持唯一正式index及当前可读明文、单文件离线使用。没有本批提交／推送／部署授权。

## 前置证据与边界

正式index42,000,711字节及work/.build/crop-planning-clarity/build的75份输入是本批有限比较来源，前批个人Pages提交ead0332保持线上身份。实际15内页共41,828,250字节；公共执行JS／CSS相同副本2,738,781字节，完全相同JSON副本3,685,145字节。Mod与苏珊各19,165,199／19,165,202字节；真实差异包含原生酒类售价、作物收益及排序、加工职业收益、料理售价／获取事实及其稳定来源身份，不能按说明文字、数组下标或中文名称猜测并替换。

已有单文件传输仅料理JSON压缩，本批保持该现役格式，不把料理已完成减量当新收益。公共代码仍在各iframe独立执行，去重的是存储副本，不共享可变window／DOM、业务状态或订阅。不删除任何支持的原版／Mod、职业、事件、部分内容组合及不适用情形。

## 实施审计与职责

渲染生产者须明确输出页面片段、资源／数据身份与执行次序，打包只能组合显式输入和无损引用，不能完成HTML后用正则猜资源、抽取领域字段或替换函数源码。JS／CSS身份使用显式生产路径；实体事实及苏珊规则输入以游戏原生ID／明确规则ID定位。shared及shell不计算售价，不反向依赖领域；规则、来源及派生身份仍由现役领域／页面模型所有者提供。

先完成生产者、消费者、状态／生命周期及正式检查审计，登记最终当前契约，再实施。当前格式结构变化直接采用新版本，不提供旧v4读取／回退或用户配置迁移。三场景独立报告及现役构建数据是否继续作为明确规则消费者，按真实用途保留，不以减少目录或伪删合法场景作为完成条件。

## 用户追加确认后的当前契约

用户明确“苏珊奖励作为明确事件条件，由领域计算消费”。据此本批不保留三个完整结果场景的引用图：正式基础环境只保留vanilla与modded，两环境各五个内页；Susan由现役全局conditions.events.susan传入作物、加工、料理领域应用和模型，事件切换使实际价格／收益缓存失效并重算。SVE未启用时外壳effective条件保持关闭；不新建第三frame环境、不导航至另一份独立报告。原生303、346、459及真实产物／购买规则决定适用，不能按中文酒名或页面文字反查。

领域生产者提供以原生物品、路线、种苗和明确规则ID关联的基础事实与奖励价格事实；所有收益、职业、品质、辅料、排序、购买来源仍由对应领域消费这些显式输入。料理商店来源身份退出price参与，采用原生shop／entry／item／query规则身份，关联同批更新；结构变化直接新schema，不迁移。具体字段由生产者与消费者一并登记于本节后实施，领域层不读取DOM／文件／localStorage。

事件事实由data/price_events显式证据适配器输出priceEvents.susan，包含eventId=5407917、contentPack=SVE、原生prices映射（303:300→450、346:200→300、459:300→450）和sourceRefs。作物／加工使用同一原生路线算法计算稀疏eventValues与eventNets数值事实，再由运行时领域模型消费条件、计算成本收益及排序；不复制完整模型。料理目录直接schema6，eventPriceRules关联原生物品；受影响变体与商店报价发出明确priceInput，领域模型按事件和现役职业、品质、商店规则重算。ingredientSource的price详情采用明确结构{id:'price',label,amount:number|null,currency,currencyLabel,priceInput:null|结构}，领域只算amount，视图负责展示；其他详情仍为{id,label,value}，禁止从报价文字反推。商店获取身份去除派生price，以原生shop、offer、item、query、condition、trade和quality规则签名关联；全部消费者同批采用新契约，不读旧身份。

渲染层新增PageAssembly(reader)，仅在生产时声明resource:<真实路径>及data:<已声明脚本ID>／明确view slot，私有token不得出现在输入。source(path)只为明确.js／.css登记资源，模板照常读取；finish只展开本实例已声明token，输出完整HTML及schema1侧车{parts:[{literal}|{ref}],fragments:{localId:{identity,kind,text}}}，kind为script/style/data/markup。localId是序列化引用，不能充当业务实体ID。重复声明同identity必须kind／text一致，未消费／未知token／冲突失败。依赖包及全量HTML不得从完成页扫描推导。

当前rendered-crop-view直接schema2（pages+assemblies）、rendered-fish-view直接schema3（page+assembly）、rendered-profile直接schema2（pages+assemblies）；bundle同时保留完整pages及显式assemblies，完整页仍供独立报告、校验和下一有限比较。pack验证侧车展开精确等page，再按(kind,identity,text)严格等价共用池节点。manifest直接stardew-guide-v5，profile descriptor引用有序片段，原生template/noscript明文池每节点只存一次，JS与Pythonreader都只认v5。初始组只含原版planting依赖，其余组后置，缺失引用等待解析完成后明确失败。各iframe获得完整文档并独立执行，状态／生命周期不共用。

构建只生成两基础场景；正式报告由18收敛为12，另index与两回执共15输出；当前完整比较保留集合由75收敛为50（两场景各18模型+1bundle+6报告），旧modded_susan正式报告和旧75在新验收后按schema3精确退出。旧三场景输入只属于本批有限规则oracle：奖励关闭对照旧modded，奖励开启对照旧modded_susan原生结果与关联，不进入新产品兼容路径。

P0.1前测已实际完成：当前42,000,711字节正式index，Chrome155.0.8059.85，file/HTTP×三原执行场景×五页，60组／300样本，140.219秒，运行错误0。精简结果为current/shared-page-pool-performance-before.json；后测以同一奖励条件定义对应语义场景，新frame身份变化明确记账，不放宽预算。

有限对照确认的排序预期：事件重算始终保留同一基础事实的原序作为相等值的稳定次序，不切换旧第三场景预排。仅当前排序值严格相等的组允许组内顺序不同，所有原生记录和完整数值仍须相同，两侧排序方向及空值末尾独立验证；其他次序严格比较。实际208次查询各1组，典型为净利同为1740的小麦等三种植记录；功能与排名数值不变。

第三场景退出也使报告清理保护范围需要同步：唯一schema3工具此前把outputs/reports整目录列为内置保护，不能表达本批精确退出的六份modded_susan报告。先登记并改为内置保护现役outputs/reports/vanilla与outputs/reports/modded两个完整目录（七个内置项，其他不变），仍保留普通精确obsoleteFiles、全部范围／祖先后代／reparse／交叠校验及Plan/Apply独立复核；不新增删除入口或schema。新增隔离合同验证六份旧报告可计划而现役两目录和所有后代不可删除，正式目标尚未调用Plan或删除，不属于在拒绝后换入口重试。

手机定向验收发现并独立对照的既有范围外限制：390×844触摸、春季种植页面中，旧42,000,711字节正式产物与新20,947,176字节候选均为shell390/390、iframe clientWidth390/scrollWidth400。共同.controls容器的width100%叠加content-box padding/border产生右侧10px溢出，CSS与完整页原文对照未变。本批保持共享存储／事件范围，原navigation严格overflow断言保留且四身份几何失败如实记账；另以明确navigation-functions仅验全部菜单／路由／激活及事件功能，不把它写成布局全通过。后续如修此共同容器需单独登记box-sizing影响、重建及PC/手机几何验收，本批不宣称已修复。

## 执行状态

- [x] 用户范围、现役42MB产物和前批比较来源登记。
- [x] P0.1实际正式产物同批前测，限定全部五个受影响页面装载与缓存返回。
- [x] 明确共享片段／苏珊条件的生产者、契约及消费者，更新架构说明后实施。
- [x] 同批定点规则、模型、reader和有效检查完成后统一构建。
- [x] 完整规则／页面有限比较、file／HTTP及PC／手机实际产物与受影响导航验收（既有10px几何限制单独保留）。
- [x] 正式本地交付、功能基准推进、当前严格门禁、review及schema3清理与独立读回。

前测、实现、构建、验收和清理分别记账；不提前把未执行项目记为通过，不重复已接受的完整检查。新的50份完整比较集合只供下一相关接受批次，旧输入及一次性适配工具在接受后按唯一清理约定退出。仍有效性能数字保留来源与删除条件。

## 当前验收与交付事实

两次统一fresh构建完成，最终20,947,176字节（减少21,053,535／50.127%）；build2只补内容目录的显式pool声明，36模型、10完整内页、12报告原字节等build1。现有220×2生产冻结源全部等当前源码。两基础50完整输入、v5池396节点／109初始／287后置。料理54Python／29实际产物项和纯JS、作物加工全量有限oracle与必要定点通过；完整具体数值见两领域精简comparison及review。

Chrome155.0.8059.85实际64启动／缓存／重试、2协议所有10页原生carrier字节、6料理事件价格、8手机草稿／事件及4全部菜单功能通过；原有4几何失败及旧新同值证据保留，不冒称布局通过。浏览器工具的public/native route映射与显式help根修正没有改变产品，全部已过同批功能不重跑。

前后相同环境／方法的60组各5样本全过原预算（新300样本，超限0）。当前baseline两gzip推进后，完整current-strict首次通过637负控、136有序表／88业务JSON／10延迟季节体，67.694秒；新增52片段与26事件负控不代替原559。独立只读review无确认产品缺陷。候选实际14个既有模块布局／报告结构、10页codec＋10reader负例及完整基准比较通过。

正式本地15输出已由唯一publisher暂存／读回并index最后更新，formal input-set通过；未重新构建、提交、推送或发布GitHub。线上ead0332部署身份另保留，本批交付记录为current/shared-page-pool-delivery.json，功能／性能／门禁证据与本地发布分开记账。清理已经由唯一schema3完成原生Plan／独立before／一次Apply／预加载stdin独立after，全部通过。

## 最终统一清理与完成

schema3 batch=shared-page-pool-2026-10-24，固定原生5.1.26100.9711完成Plan→独立全范围before→一次Apply→预加载stdin独立after。230目标（123cache＋107精确obsolete）、1,341文件／640,911,862字节退出；50retained／440protected／excluded0／内置7，剩余、错误、保留及保护缺失0。空6／单215／多9／missing0均与Plan全部路径／类型／大小／目录独立比对。

after实际.build精确50／38JSON，15正式输出、20,947,176字节index等基准、2baseline及2料理gzip实际解压、227现役源码／入口、22语义／588料理证据完整。整个current精确保留51文件：46JSON解析、2gzip JSON解压、3UTF8文本实读。旧三场景75、旧六Susan报告／第三gzip、候选1／2、冻结源、原始浏览器／几何／性能、有限oracle及清理工具临时源码全部退出，不archive。15候选／440冻结源只继承before实际字节比较，不在after冒称重读删除内容。前批ead0332线上身份仍保留未改；无提交、推送或部署。

无权限／启动前拒绝、换入口、重试或系统策略／ACL改变；最初只读策略查询的外层变量展开解析错误已正确区分，后续实读默认Restricted／五scopeUndefined。清理工具实际Plan与Apply均首次通过。清理后仅更新完成文档与既有summary，不重跑已通过业务／性能／strict，也不生成新缓存。当前实现／验收／本地交付／review／清理均完成，已知手机10px旧限制保留。
