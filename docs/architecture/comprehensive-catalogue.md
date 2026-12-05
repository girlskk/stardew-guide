# 综合图鉴的产品目录与复用边界

> 类型：架构合同；适用：PC 手册及其公共数据与呈现；独立手机范围以手机合同为准；状态：现役。

2026-11-06。按用户授权新增当前已收录内容的综合图鉴，同批修原味果酒苏珊条件、原版布料售价和获取摘要；20类新增全集仍后续建设。实施与基线见[专项计划](../plans/comprehensive-catalogue-2026-11-06.md)。此合同先于实现登记，不重启已完成架构阶段。

## 页面与分层

综合图鉴为外壳本地视图，唯一规范路由为`#/catalogue/all`。点击首页入口即可进入。构建从两套同批页面侧车的明确领域输入调用既有 `entries()` 并生成原版和全 Mod 五列目录；构建把派生行写入单文件的 `guide-catalogue-data.profiles`。外壳按当前原版或全 Mod 环境直接取对应目录。选中部分 Mod 时，六个现役提供页按需执行真实来源投影，仍使用相同轻量描述及五列行合同。打开任意条目详情时按本来的原生引用准备该详情所需领域。目录不依赖完整详情，超时、重试、停用与释放沿既有所有者及修订令牌。

各领域 application 公开 `entries()` 返回轻量实体描述数组，只使用已按当前内容环境投影的事实，不读取偏好、DOM或存储。每条由本域既有describe产生，ready且同owner nativeReference唯一；普通物品qualified，区域／钓点／工艺等保留各自kind。植物定义属于linked-fact，不作为新主行；作物目录提供实际种苗、产物、肥料和蜂蜜物品描述。生产设备用原生item/(BC)或building/Mill身份，不能同时添加processing-device目标为另一主行。技术Holder继续由已有数据政策排除。

`items/directory.js`为纯跨域目录组合：接收真实领域描述数组，校验owner及native key后按现役Descriptor.combine合并，不调用完整facet、不读文件或输出检查结果。跨域同一native key允许合并，同owner重复／归属冲突拒绝；kind不同或ID不同不能按名称合并。返回合并后的轻量实体描述。首次验收的完整环境预期为原版 1539 项、全 Mod 3479 项，产品筛选按本次生成的实际行执行。维护桥／inventory4继续仅作独立审计，不成为产品依赖。

`catalogue/model.js`负责五列投影、过滤及全量排序，依赖既有descriptor、reference与search。目录按当前内容环境一次生成搜索文本，同一排序顺序在该目录会话重复使用，筛选仍遍历完整有序行。`state.js`管理现役 schema1 选择，`storage.js`仅注入式I/O，`view.js`复用共享多选、搜索高亮、列设置和40行分页，`runtime.js`负责本域会话与异步目录生命周期。外壳提供当前环境、加载目录、详情打开及规范化来源目录。

## 数据、状态与交互

每行只展示名称、类型、来源、获取／出现、简要说明。行键为JSON编码的kind与native ID，无单位；detailReference是现役严格Reference，点击直接调用共同物品详情服务。来源只表示原版／具体Mod归属，获取／出现使用正向methodIds的共享methodSummary，空方法时保留原descriptor明确的未知／不适用摘要。不得用中文strip去重，不把获取和appearance未知混同，不把品质／口味拆成实体主行。

来源显示名由外壳注入的完整注册目录按contentPack稳定ID统一，原版即V，具体Mod用现役EffectiveInput.sourceLabel；领域详情中“原版（SVE修改）”或Mod长短名称仍是显示适配，不改变实体归属或构成冲突。跨域归属冲突仍按contentPack ID拒绝。

主类型使用共享Descriptor.labels，不将无中文label的角色／场景tags直接变成筛选项。名称、类型、来源、获取摘要、brief是搜索输入，不从详情DOM抽全文或凭名称取ID。排序作用于完整筛选结果，再分页；同名／同值由原生行键稳定打破平局。名称列固定首位，其余列沿共同设置显隐／排序。筛选重置只重置来源、类型、搜索，不跨到列、排序或全局条件。

新偏好唯一键`stardew-guide-catalogue-v1:<profile>`，schema1；只保存sources/types/search、sort、columns、visibleColumns。不读旧键、旧shape或迁移，非法版本采用明确默认。页码和详情为会话状态。类型合法全集来自共享主类，来源合法全集由外壳当前profile的完整注册目录提供；切部分Mod不丢本版本合法但暂隐藏的选择。原版和Mod偏好隔离，I/O失败会话仍可用并明确标记未保存。

PC 综合图鉴每页显示至多 40 行。来源、类型和搜索在同一筛选组内直接生效，重置只恢复筛选。列顺序和显隐由表格设置维护。详情原位返回时保留行、页码、滚动与焦点，局部试算不改目录或全局条件。切换环境后，旧目录和详情的迟到结果不能写回。

外壳在 `pagehide` 时停用目录和详情，结束对旧提供页的等待。页面未进入浏览器往返缓存时，还会释放监听、控件组、列设置、分页和提供页实例。缓存恢复时由 `pageshow` 按当前路由激活目录。

## 同批数据修复

料理C11直接升C12，`eventPriceRules`单一改为`itemEventRules`，不留别名。susan仍事件5407917、SVE、any-player，价格三项保持；新增消费规则itemId=(O)348、preserve=null、baseEdibility20／activeEdibility60，四品质variants含明确variantId／qualityId和base／active energy、health整数点数及sourceRefs。数值由现役Python消费规则生成，不在JS复制公式；料理base规范为未触发状态，原始捕获／extracted保持原字节。非空preserve果酒按水果实例规则保护，不泛套348补丁。全局和详情文案为“苏珊发酵法”，沿既有susan条件与原位控件，不新建存储事件。

原生适配 `from_sources` 为料理提供完整的物品事件事实。`guide_context.price_events` 为其他售价消费者投影并深复制 `eventId`、`contentPack`、`prices` 和 `sourceRefs`。料理保有 `consumption`、`playerScope` 及完整的食用条件。

原版布料只对已登记动物加工输出原生428、合法selected和preserve=null复用既有sale，当前合法普通品质0，不制造银／金／铱布料。Mod料理权威价格继续精确退出动物重复表；来源和加工关系不恢复大表。详情直接纯调用同样显式消费局部preview，不依赖外壳预处理隐藏规则。

新增资源必须同时声明于RESOURCE_FILES、root脚本／样式、真实消费者及适用测试；构建只打包，不另算业务。旧完整接受输入只用于有限变化比较，验收后整组替换；新module和schema不兼容旧shape。事后复审需独立检查重复实体／正文、旧数据读取、值与条件、部分内容环境、生命周期与交互一致性，发现真实问题必须修复后接受。
