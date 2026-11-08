# 饰品重铸阅读结构

> 类型：历史计划；适用：PC 与当时共同窄屏呈现；状态：按原批次保留；执行结果见正文。

保留用途：饰品重铸阅读结构的当次需求、实施边界及执行限制。文中的版本、数量、“当前”和命令只对应所述批次；项目现在的状态见[项目状态](../status.md)，现役规则从[架构入口](../architecture/README.md)查询。

2026-10-30用户要求改进逐饰品重铸的概况、收入分组、共同操作说明、参数分列及真实青蛙颜色预览。前置正式index为24,755,883字节，当前比较输入为work/.build/trinket-reforge/build2。保留现有工作，不提交、推送或部署。

## 实施前边界

保持证据／适配、纯领域、前端Model／状态／View及构建现役职责。数据适配提供明确的概况、参数字段及原生条件分组，纯领域校验；Model投影，View只按结构展示，不解析中文、结果文案或DOM反推参数。34个已核实成功结果的身份、概率、原始参数含义、适用条件及来源保留；不按当前存档、收入或技能隐藏公开资料。

默认可能结果列改为按饰品变化特点的完整范围概况。搜索仍匹配完整结果，命中结果可在概况旁优先提示，详情继承现有私有searchText并突出命中，不另增加携参区域。鹦鹉按原生收入规则三组展示，各级结果可展开；拒绝重铸条件及共同概率口径只说明一次。魔法箭筒、寒冰法杖和仙女盒采用各自明确的结果参数列，随机步长就近保留；其余结果继续使用共用表格。

主表上方复用现有scope-note呈现共同材料、时间、属性替换、设施和精通要求，内容来自明确操作事实，不在View硬编码另一份数值。特殊条件保留在物品行。青蛙预览只接入有原生变体映射和真实游戏素材依据的图像，动态效果必须准确呈现或明确标注；不使用生成图或近似着色替代原素材。

结构字段变动直接采用当前新事实版本，无旧版本双读；未改变偏好结构时保留当前v9合法选择，不为展示变化无端清除设置。所有新增字段逐项定义类型、单位、空值、来源和消费者后再实现。无新增通用补丁框架、路由或第二套详情。

## 验收与交付

本批先汇总生产者／消费者及必要回归，再一次统一构建。保护原34结果及全部不受影响数据；源检查、实际候选解码／输入闭包和file／HTTP、Windows Chrome PC／390触摸接受后，本地交付唯一index及相关报告，推进完整功能基准。性能只测重铸入口，沿用原预算。截图审核和临时资料完成用途后通过唯一schema3工具清理，不反复重跑已接受检查。实现、验证、交付及清理结果分别记录。

## 当前字段合同

事实直接10、内部规则9；偏好结构9及当前合法选择不变。reforge必含commonText:string及targets；每个Target新增summaryText:string、parameterColumns:[{id,label}]、noteText:string、groups:[{id,conditionText,outcomeIds}]。列ID为明确参数身份，Outcome.parameters是恰好对应各列ID的玩家文本字典，单位明确写在值内；未分列者为空字典并继续显示原resultText。groups为空表示无需分组，非空时完整且不重复地引用本Target全部结果；鹦鹉3组ID基于原生IncomeMaximum和2／3／4上限，不解析文案识别收入。

Outcome.appearance明确为null或{variantId,textureAsset,sourceRect,effect,imageUrl,previewText,sourceRefs}。variantId为原生0–7，sourceRect为原素材整数像素，effect为none／prismatic，imageUrl为本次原素材裁出的PNG／GIF data URL，previewText说明静止帧／色彩采样，sourceRefs为真实证据引用。仅Frog非空。新独立combat-trinket-appearance-2026-10-30包包含manifest、HungryFrogCompanion.Draw、Utility.Prismatic及TileSheets_companions.png共4文件，由combat_sources.evidence_files显式接入；旧快照及22份语义清单内容不变。映射为16×16静止帧(x0,y16+16×variant)，五彩采用原生六色／每段1500ms的9秒循环，按100ms采样90帧生成预览，不声称它是游戏全部动作动画。

Model.reforgeCommonText与reforgeDetailPresentation只消费显式结构；后者按原生引用分组、同组概率一致性投影，精确相同的共同说明在表前显示一次。原34结果字段不变。View复用scope-note、标准关系表和单弹框，分组展开纳入现有披露历史；搜索命中优先展开并使用已有literal高亮，不新增携参区域或公开路由。

当前：实现、实际验收、本地交付及唯一清理完成。正式24,775,887字节，最终build4为64.690秒／263输入；26数据方法、当前源入口、有限差异28负控、正式strict26负控、24不同浏览器范围（主表8在build4、详情16在build3）、49实际功能执行、16最终图及4原预算性能组接受。15本地输出／完整基准及2gzip、唯一Plan／独立before／一次Apply／预载after完成，126目标／2852文件退出，52比较输入保留于build4，残留错误缺失0。四次必要构建的实际视觉／几何修正及检查消费者失败见[review](../review/trinket-reforge-presentation-2026-10-30.md)。未提交、推送或部署。
