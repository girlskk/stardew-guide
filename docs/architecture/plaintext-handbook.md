# 单文件明文交付与显式片段池

> 类型：架构合同；适用：PC 手册及其公共数据与呈现；独立手机范围以手机合同为准；状态：现役。

核对日期：2026-10-31。当前契约为 `stardew-guide-v7`，仅支持本格式。正式入口为唯一 `index.html`，在线静态服务和单文件离线共用。HTML、CSS 与 JavaScript 片段保存可读原文；料理和战斗事实 JSON 分别使用 `stardew-cooking-data-gzip-v1`、`stardew-combat-data-gzip-v1` 的明确 gzip/Base64 技术承载，解码后恢复完整 JSON，不是整页压缩或旧格式后备。分层见[公共页面与有效输入](effective-inputs.md)，现役验收与比较输入由[当前状态](../status.md)指向；v6实施数字只属于[原公共页面批次](../plans/unified-effective-pages.md)。

## 分层与生产输入

渲染层的 `PageAssembly(reader)` 在读取明确 JS／CSS 资源及生成输入时登记身份。`source(path)` 只把明确的 .js／.css 内容声明为 `resource:<真实路径>`，模板原样读取；`declare` 仅声明公共 script／style，`parameter(identity,text,kind=...)` 声明环境 data／markup／text 输入。`finish(markup)` 只展开本次声明的私有 token，输出完整 HTML 与侧车 assembly；不扫描完成 HTML 猜测资源、数据或业务规则。

assembly 唯一当前结构为 `{schemaVersion:2,definition:{parts:[{literal:text}|{ref:localId}|{input:slotId}],fragments:{localId:{identity,kind,text}}},inputs:{slotId:{kind,text}}}`。公共资源 kind 为 script／style，环境输入为 data／markup／text。f0 等 localId 只是该次序列化引用；槽 ID 明确对应数据块、预制表或文字用途，不是游戏实体身份。同模块原版、Mod 的原始 definition 必须精确相等；未知引用、缺失／多余／未消费输入、类型或身份前缀不符、私有 token 与重复冲突均失败。`expand_assembly` 为纯校验与无损绑定接口，不读文件或领域数据。

rendered-crop-view 直接 schema3（pages、assemblies），rendered-fish-view 直接 schema4（page、assembly），rendered-profile 直接 schema4（pages、assemblies）。完整 profile-bundle 同时保留完整页和侧车，两者供独立报告、无损验证与下一批有限比较；页面输入不读取测试或历史产物。

## 当前交付结构

基础环境只有 vanilla、modded，分别给 planting、processing、fish、animals、cooking、combat 六份公共定义绑定输入。苏珊奖励作为 `conditions.events.susan` 交给作物、加工和料理领域模型消费，不生成第三 profile／报告或另一个 iframe。事件事实按原生 ID 与证据提供，领域层计算，外壳只传条件；SVE 未启用时有效条件关闭。独立报告同文档内重算，当前合法筛选和设置照常保存、恢复。

manifest 精确顶层字段为 `{format:'stardew-guide-v7',pieces,definitions,profiles}`。definitions 按六个模块各保存一份 `{parts:[{ref:pieceId}|{input:slotId}],inputs:{slotId:kind}}`；profiles 的每环境仅保存元数据与 `inputs:{module:{values:{slotId:pieceId},bytes}}`。每个 pieces 条目为 `{identity,kind,bytes}`，kind 包含 literal／script／style／data／markup／text。guide-piece-N 只是无损序列化引用，不是实体身份。包装器先验证 assembly 绑定精确等于完整页，再强制公共 definition 相等、按 `(kind,identity,text)` 完全等价共享存储；不改变业务值或执行次序。完整 pages 与 assemblies 不重复塞入 manifest。

每个池节点只保存一次生产者声明的片段文本；脚本、样式及标记为原文，料理／战斗数据槽保存上述严格包装 JSON：

```html
<template id="guide-piece-0" data-guide-piece="script"><noscript data-guide-source>
<!--guide-piece:guide-piece-0:start-->原始片段文本<!--guide-piece:guide-piece-0:end-->
</noscript></template>
```

noscript 在开启脚本的浏览器中保存原始字面文本，标签、实体和脚本不提前执行。真实 noscript 关闭 token、marker 冲突、缺失、重复、kind／bytes 不符、未知或未使用的引用明确失败。序列引用允许同一片段重复出现在一页，保留原始次序；产品不读取已替代格式。

`pipeline/src/stardew_guide/build/handbook_payload.py` 接收显式 full pages／assemblies，输出 manifest 与 carrier，不读取领域文件、环境或存储。`pack_profiles` 返回当前 manifest，`render_templates` 返回全部明文 carrier，`render_template_groups` 返回 initial／remaining 两组；初始组恰含 vanilla/planting 的全部依赖，在唯一 app-script 前输出，其余后置。`unpack_profiles` 严格读取所有 carrier、字节和引用，返回完整 pages 与元数据（内部 assemblies 不属于交付 manifest）。

浏览器公开同步接口 `window.readGuidePage(kind,inputRecord)` 校验当前 manifest、公共定义、精确输入槽、片段 kind、唯一 carrier、marker 及原始 UTF-8 长度，然后绑定并返回完整 iframe HTML。外壳等待公共 ref 与当前环境 values 的全部依赖；文档解析完成仍缺失则明确失败。不同环境的应用 owner 使用相同公共定义，各自执行代码、拥有业务状态、DOM、订阅和生命周期；共享存储片段不共享可变 window 或计算缓存。

外壳仍负责实例检查、ready／条件／route 消息、失败重试、停用、缓存与释放。新建或未 ready 的 iframe 始终 hidden，当前合法 ready 后先显示再发 conditions 和 route；迟到结果不能覆盖另一实例。事件切换保留基础环境同一 iframe，领域应用按条件使价格缓存失效。部分 Mod 选择继续采用当前显式 page context，并在 SVE 不选时关闭有效苏珊条件。

`guide_validation.py` 比较同批 manifest、完整侧车与完整 HTML，验证全部 JSON 与脚本语法；两基础 profile 各一个加工明文行载体。独立检查与实际 Chrome 分别验证严格 codec 负例、所有绑定页面字节、惰性执行、功能计算、缓存及释放，不能用静态字节数代替实际性能结果。构建输出及真实比较输入由构建回执和[当前状态](../status.md)登记；保留基准必须有实际比较消费者及明确替换条件，本接口不复制动态文件数量或候选路径。旧格式若曾参与限期验收，只保留当批执行身份；已接受批次的临时读取工具和旧输入按唯一 schema3 清理退出，不构成现役产品或检查兼容路径。

## 页面内的规范输入

种植页只序列化职业计划、路线、生长日历及目录等当前规范输入，不再携带顶层初始职业副本或每种职业预计算的`plants`结果。Python完整公开规则接口保留，页面模型层显式投影；当前前端按显示方法和全局条件评价，依赖及缓存失效见[作物状态](crop-state.md#规范方法载荷与单项评价)。该变更不裁剪职业、事件、设备或内容场景，不恢复旧结构。

## 加工记录与明文行源码

`priority_report`对每条路线调用`prepare_record`，将同一已定价结构分别注册进独立及嵌入报告的`ProcessingRows`作用域。稳定记录及原始数值继续由`priority-record-data`提供；`priority-route-index`的五季条目仍为`[recordId,label,description]`。整数recordId只关联本次生成的registry，不以名称、HTML或当前排序位置定义游戏实体。

`render/tables.table(...,deferred_rows_sink=rows)`直接输出渲染循环已有的逐行HTML，嵌入tbody暂空；`deferred_body_sink`退出。`priority_report`将明确条目与逐行源码按原顺序交给`ProcessingRows.defer`，生产者不解析HTML恢复身份。每个recordId只保存一份完整行源码，同ID不同源码、缺失源码、CR换行及任意大小写的关闭script序列明确失败。

嵌入页按固定顺序输出route index、行manifest、明文source、五季ID节点、record registry。五季节点继续使用`priority-route-priority-spring/summer/fall/winter/all`这些ID及`application/json`类型，内容仅为有序recordId数组；同记录的多次出现必须保留，不按集合去重。唯一源码载体为：

```html
<script id="priority-row-sources" type="text/plain"><tr>第一条原始行HTML</tr>
<tr>第二条原始行HTML</tr></script>
```

这是非执行raw-text，不会将全部`tr`预解析为隐藏DOM，也不对HTML作Base64、JSON字符串转义或压缩。不能在页面内另嵌noscript，避免截断外层明文载体。源码按原始registry index排列，各行之间只有一个LF，无额外首尾换行；源码内允许原本的LF。LF合同描述浏览器textContent及同批规范文本，不用文件物理CRLF长度计算范围。

`priority-row-manifest`为`application/json`，版本1，精确字段如下：

| 字段 | 当前合同 |
| --- | --- |
| schemaVersion | 整数1，不可null |
| sourceId | 固定字符串`priority-row-sources` |
| unit | 固定字符串`utf16-code-unit` |
| newline | 固定字符串`LF` |
| ranges | 按原始recordId索引的`[start,length]`数组；非负起点、正长度，无null，空池为空数组 |

范围单位为JavaScript字符串的UTF-16 code unit，非UTF-8字节或Python字符数；非BMP字符占两个单元。范围不包含行间LF，相邻范围之间恰好一个LF，最后范围抵达源码结尾。Python按`utf-16-le`编码长度计算，读取器须拒绝非法类型、缺失、越界或截断范围；不能回退整季body JSON或重新搜索中文行名。

加工控制器仅在实际打开对应季节的路线表时读取该季有序ID、切片并拼接所需原始行HTML，再解析到tbody及调用现役内容投影和`attachRows`。部分内容选择可裁剪route index或增加显式fallback记录，但原始source pool及五季ID仍描述生成时完整输入；fallback由视图按规范指令建立。不同季节复用源码，不共用可变行DOM；缓存往返不重复装载同一tbody，释放清空载体引用。矩阵继续直接读取registry和index，不因比较或搜索提前装入路线行。

独立加工报告继续直接输出完整tbody及index、registry两个JSON块，不使用行pool或五季延迟节点。`ProcessingRows.scripts(include_bodies=False)`明确选择这一独立布局；默认输出上述嵌入合同。两种布局都保留完整记录、行次序、来源和数值，不双读旧格式。

## 验收与性能边界

现役Python与JavaScript检查读取唯一当前pool合同；Python`route_bodies(page)`恢复各季完整HTML供实际检查，`expand_route_rows`复用它。检查中的独立比较应从上一批完整季节源码与明确index还原预期，再核对每季全部源码、记录与原序，不能只比较行数或以新生产者自证。当前输入、交付及清理事实集中在[修复计划](../plans/architecture-remediation-2026-10-12.md)、[功能基准](../../outputs/checks/current/functional-baseline/README.md)和[清理约定](cleanup-execution.md)，本接口文档不固定历史候选路径或旧字节数。

外壳仍须扫描单文件内全部片段；准备某个 iframe 时才解析该页 DOM 及规范 JSON，首页会按现役调度顺序预准备各模块，预准备不激活业务页面。行 source 只在该季路线首次实际打开时解析。静态减量、iframe 解析和 JS 评价成本必须分别描述。B45 已按原 p0 终点及预算关闭 R7；后续维护不重启该阶段，也不以 ready／两帧诊断替代原冷启动指标或在未实测时声称性能改善。
