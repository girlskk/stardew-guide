# 加工产物品质与方式对照样式

> 类型：验收记录；适用：PC 与当时共同窄屏呈现；状态：按原批次保留；执行结果见正文。

保留用途：加工产物品质与方式对照样式的当次需求、实施边界及执行限制。文中的版本、数量、“当前”和命令只对应所述批次；项目现在的状态见[项目状态](../status.md)，现役规则从[架构入口](../architecture/README.md)查询。

2026-10-31。三类加工图鉴产物统一为“名称（普通／银星／金星／铱星）”，下方保留每份原料数量与副产物。路线专题产物列表和各步产出使用相同格式，原生quality、count、preserve、role和公共物品详情引用不变。作物方式对照的表格与金额按钮复用动物现役atlas-matrix、atlas-recipe和processing-matrix-recipe类；金额取消独立边框，字体、背景、高亮、间距与参考一致，点击金额仍打开明确路线专题。

本批只改三个Web视图JS，没有CSS、字段、状态或规则变化。现役公共物品详情和料理8保持；普通品质明确显示，不从名称解析身份。合同与消费者见本批记录和[加工图鉴](../architecture/processing-atlases.md)。

一次统一构建最终index27,370,279字节，275输入（41一级Python＋234资源）、另7入口、两环境24阶段、15本地输出。接受前与entity-detail-entry-cleanup/build比较：38完整原始模型逐字节同，12页全部inert输入／649载体结构同；12报告在精确三JS投影下相同。660资源实例仅三约定JS不同，其他135个独立资源同，公共物品资料与五provider、外壳均原字。比较在推进基准前实际完成，未以后来自比代替；结果见current/processing-product-matrix-comparison.json。

既有processing-device-view DOM夹具扩四品质、三role与风味、数量块和专题展示，单跑通过，三个JS语法通过。扩现役entity-details浏览器两个定向case，八身份共16/16通过：Windows Chrome156.0.8078.74，原版／Mod、file／HTTP、PC／手机视口触摸；错误0。质量按当前真实合法集合取样，作物全127／1950记录合法产物均普通，动物／鱼类覆盖存在的各品质；逐页原生数据、名称／数量、公共详情quality/preserve引用、金额专题、分页和列设置均核对。金额按钮可见样式及normal／recommended均与动物一致；实际金额strong与time字体、颜色、间距严格核对，未使用的继承color和auto／零border-padding子节点boxSizing仅记raw，不当作可见差异。

检查侧修正只复跑失败项，最终12原pass＋4补跑；未重复完整实体详情或152旧组。Mod未收录明确变体继续严格null、空disabled placeholder及完整合法候选，测试使用原生DOM属性核对；不改产品、不暗选首项。两case位于既有功能case后并各自明确初始化，不依赖上个case。最终桌面／手机矩阵和手机产物列3图已root实看，临时图按清理规则退出。

当前源码14页面、输入／完整payload绑定通过。15本地输出逐字节读回，index最后替换，功能基准index与两gzip实际解压匹配。推进后正式strict38模型／12页／12报告／550冻结输入／26负例通过。未进行性能采样、暂存、提交、推送或部署。当前52比较输入为processing-product-matrix/build，下一明确接受批次整组替换；候选与冻结副本按实际before核对后统一清理，清理后读回另见末节。


原视图消费者：`shared/processing-atlas-view.js` 负责动物／鱼类产物列，`processing/controls.js` 负责作物产物列，`processing/comparison.js` 负责作物方式对照；均消费显式 `{itemId,quality,preserve,count,role,label}`，共同样式由 `processing-atlas.css` 提供。

## 清理与最终读回

固定原生Windows PowerShell5.1.26100.9711的-NoProfile -ExecutionPolicy Bypass -File唯一schema3工具完成Plan、根独立before、子代理全范围只读复核、一次Apply和预载stdin after，均通过。109缓存目标／739文件／366,750,363字节／71目录退出，空0／单103／多6；52保留／66保护／内置7／缓存外废弃0／排除0，重解析、冲突、残留、错误和缺失0。宿主实读Restricted、五scope Undefined，无权限或启动拒绝、重试或安全设置修改。

删除后.build实际精确52文件／40JSON，15正式输出、index27,370,279字节与功能基准相同、两gzip实际解压、275现役生产输入及正式strict38模型／12页／12报告／26负例重新读回通过。550冻结副本只保删除前实际证据，不虚读已删文件。当前比较root为processing-product-matrix/build，下个明确接受批次整组替换。临时脚本和3张已实看图片已退出，无待用户执行删除项；本批实现、验收、本地交付及清理全部完成。
