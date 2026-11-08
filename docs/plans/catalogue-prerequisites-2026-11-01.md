# 综合图鉴前置修复

> 类型：历史计划；适用：PC 与当时共同窄屏呈现；状态：按原批次保留；执行结果见正文。

保留用途：综合图鉴前置修复的当次需求、实施边界及执行限制。文中的版本、数量、“当前”和命令只对应所述批次；项目现在的状态见[项目状态](../status.md)，现役规则从[架构入口](../architecture/README.md)查询。

2026-11-01。按用户授权修复综合图鉴开工前的实际断链和数据准备问题；本批不实现综合图鉴页面、导航、跨类列表、搜索、筛选或全目录运行时API。

## 范围与分层

1. 修复生产设备作为材料／普通qualified ID进入公共详情的路由。canonical item身份与实际详情目标分开；加工owner依据明确machine/building记录提供映射。非生产BC不盲映射；磨坊保持building/Mill，不造(BC)Mill。显式非零品质、非空口味或variant不丢弃；新结构无别名恢复。
2. 登记并实现轻量descriptor1，由各现役领域application公开describe(ref)，只投影明确身份、分类、归属、简述、正向获取方法及资料状态，不调用完整facet／收益表、不读DOM／偏好／存储。现役itemFacet复用其item元数据，生产设备路由实际消费detailReference；维护台账调用同一公开接口，不在Python复制规则。
3. 玩家分类按明确原生Type／Category及领域角色生成；Type=Fish不能直接当鱼，未知分类保留普通对象或unresolved而不猜。物品一原生ID一候选行，品质／口味／早收不增行；植物定义作为linked-fact关联种苗及全部产物，配方／场景不冒充成品本体。
4. 种苗复用现有植物detail及全部原生产物，producer明确提供种苗本体metadata和早收native identity；购种获取与生长资料分别呈现，只保留一份有效获取。书籍Book_Artifact、金色动物饼干按原生ID复用现役全局事件作用；465／466／918仅复用现役生长肥料结构，不发明品质／鱼饵／钓具公式，不添加重复空作用块。
5. 覆盖台账升级单一schema3，记录descriptor、rowPolicy、规范详情引用及分轴完整性，保留20类目标全集unknown、设备9partial和原生异常。钓点／职业等尚无公共桥接仍准确登记，随后续综合模块接入，不伪称本批已经提供所有类别百科。

新增items/descriptor.js属于前端领域资料投影；输入为显式owner事实，输出为descriptor1，直接依赖本域严格Reference。现役应用／公共服务及维护桥为真实消费者；显式接入构建资源与所有适用宿主。不新增空领域，不让产品依赖维护台账或测试。

## 当前单一契约

详细字段见[实体描述契约](../architecture/entity-descriptor.md)。料理事实直接schema10：ingredientItems新增nativeType:string|null、nativeCategory:int|null，原生对象字段投影、无单位、未知为null，不升级游戏快照；仅用于分类，既有计算值保持。作物views直接schema4：每个plants记录新增seedItem{id,name,description,contentPack}，id为qualified原生种苗ID；早收通过已登记规则映射，不按字符串后缀推断。methods.fertilizers新增原生item，none为null；获取registry及木本acquisition新增typed methodIds／coverage。公共facet直接6，明确purchase概览仅在另一owner真实shop存在时抑制。偏好、传输protocolVersion1与手册v7保持；工作跨2026-11-02继续时保留11-01开始的批次身份。

## 基线与验收

修改前正式index27,919,130字节，52有效比较输入为work/.build/detail-links-repair/build；同批已接受38模型／12页／12报告、56浏览器流程与8组40性能是before来源，保留原身份，不新建备份或hash。新源码冻结后一次fresh统一构建；逐模型列明新增metadata许可，保护全部既有ID、规则、数值、来源及配置。新模型结构不读旧格式。

验收覆盖：BC39／52及熔炉／蚯蚓箱正路由、非生产BC／Mill／非法变体负例，单modal多层返回及取消；种苗／果苗／多产物／早收、书本效果不受开关裁剪、肥料仅已证规则；分类不把Joja可乐／垃圾当鱼；白牛／种子／掉落／制作摘要与生锈汤匙未知区分；跨域归属一致、内部对象排除、9partial及20unknown保持。实际file／HTTP×原版／Mod×PC／390触摸、必要独立报告及性能；不得出现第七导航或综合表。接受后15本地输出、完整基准、正式strict、覆盖刷新与唯一schema3清理。未通过和未执行分别登记，不重复通过的全套检查。

状态：2026-11-02完成。第三次fresh候选接受，index28,042,650字节。72八身份流程／6实看、固定8组40性能、38模型有限比较与正式strict、11注册检查、15本地输出、schema3正式清单及独立checker通过；前两候选失败保留各自身份。唯一schema3一次Plan／两before／一次Apply／两原进程after通过，123目标2103文件退出、52保留与358原字节保持，详见本批review；不暂存、提交、推送或部署，不实现综合图鉴。
