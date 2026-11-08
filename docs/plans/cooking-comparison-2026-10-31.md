# 料理图鉴对比与共同对比面板

> 类型：历史计划；适用：PC 与当时共同窄屏呈现；状态：按原批次保留；执行结果见正文。

保留用途：料理图鉴对比与共同对比面板的当次需求、实施边界及执行限制。文中的版本、数量、“当前”和命令只对应所述批次；项目现在的状态见[项目状态](../status.md)，现役规则从[架构入口](../architecture/README.md)查询。

2026-10-31。用户要求搭配详情各成员持续时间放入对应信息块，料理图鉴新增可参考近战装备的对比，料理与战斗均在没有候选时隐藏、首次加入才加载对比模块，并抽取可共用部分。沿最新table-presentation/build4正式基准维护，保留全部已有未提交工作，不恢复旧表格实现。

## 边界与合同（实施前登记）

新增shared/comparison-panel.js和css，仅消费显式呈现快照，不反向依赖领域。create({before,id,title,unit,idleText,activeText,isActive,onAction})返回render／focus／dispose；render接收rows:{id,label,icon?}[]、active、highlightDifferences、limit、canStart、notice、visible。空rows不生成DOM或监听，首次非空创建，清空或最后移除销毁DOM并释放监听；非所属路由visible=false只隐藏，选择仍属领域。onAction只提供remove／start／stop／clear／highlight及原生id或显式boolean，领域决定资格和副作用。不新增通用业务框架或动态网络依赖。

料理application持有会话对比状态，按原生variant ID区分品质与真实口味；上限4项，至少2项开始，重复不添加，移除不足2项退出对比，清空复位。对比中图鉴从当前内容的完整料理行按选择投影，暂时绕过普通筛选并保持排序、列设置；返回全部恢复原筛选。切离图鉴停止对比但保留本页会话选择，重新进入可继续；释放清空。选择不持久化，全球条件变化重新投影实际恢复／价格等结果。差异根据结构化实际字段及领域效果／时长签名判断，不解析中文显示或格式化值。表格新增固定comparison动作列（不可排序／隐藏），名称保持固定；料理偏好采用schema8与cooking-v8单一键，旧键不读不迁移，数据仍schema6。战斗会话与偏好结构保持，仍按九种装备分类隔离原生item ID候选；只替换共同面板呈现和空态加载。

料理与战斗各自保留表格按钮、候选状态、领域差异和筛选规则；共用面板与样式。新资源同批进入RESOURCE_FILES、两个renderer明确HEAD_RESOURCES及实际消费者，不扩散至无关领域。共同面板id分别为cooking-comparison、combat-comparison，子控件使用同前缀的items／count／status／start／stop／clear／differences等稳定ID，表格动作分别data-cooking-compare-toggle（variantId）／data-combat-compare-toggle（itemId）。

搭配详情每个[data-combination-variant-id]信息块内用application.item的结构化效果与ordinaryDurations／specialEffects展示自身持续时间。底部不再用合并notes重复逐成员时长；保留真正的特殊效果／动作／规则解释，不能按中文句子截断。成员名称、属性、来源跳转、暂不使用与真实食用顺序保持。

## 合批验收

先完成shared生命周期与两个真实消费者、领域会话／差异／原生身份及必要检查，再冻结源码统一构建。纯应用与DOM检查覆盖空选无节点、首次加载、2–4项、重复／上限／移除到1和0、清空销毁重加、分类隔离、全局条件、偏好及筛选恢复、切页／停用／释放。搭配成员多时长与特殊效果只在各信息块出现，不重复底部。

实际Chrome覆盖file／HTTP、原版／Mod、PC／390触摸，读取同批实际产物；保留当前共同40行分页、结果栏、列设置和完整表格。推进前核对38模型和不受影响页／报告，正式15输出、52比较输入、严格当前资源绑定、当前review索引和唯一schema3清理分别记录。未执行不记通过，无自动提交、推送或发布，不默认重测无关导航性能。

## 执行结果

实现／纯规则与DOM／实际产物／有限差异及正式严格已通过。首候选功能48组后视觉发现section根被旧整页样式覆盖，改div后第二次构建并补验16；最终48有效＝32首候选复用＋16最终新，8图接受。15本地交付已完成，唯一schema3清理及独立after完成：113目标1474文件退出，残留／错误／缺失0，精确52比较输入保留。详细真实身份见[当前review](../review/cooking-comparison-2026-10-31.md)，未为文档重建或重复无关检查。
