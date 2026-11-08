# 综合图鉴前置修复与验收

> 类型：验收记录；适用：PC 与当时共同窄屏呈现；状态：按原批次保留；执行结果见正文。

保留用途：综合图鉴前置修复与验收的当次需求、实施边界及执行限制。文中的版本、数量、“当前”和命令只对应所述批次；项目现在的状态见[项目状态](../status.md)，现役规则从[架构入口](../architecture/README.md)查询。

2026-11-01开始、2026-11-02完成本地功能交付。用户授权修复综合图鉴开工前置问题，并明确暂不实现综合图鉴。分层与完成标准见[计划](../plans/catalogue-prerequisites-2026-11-01.md)、[descriptor1](../architecture/entity-descriptor.md)及[facet6](../architecture/entity-details.md)。正式index为28,042,650字节；唯一接受比较root为work/.build/catalogue-prerequisites/build-accepted。

## 实现范围

各现役领域公开轻量describe，复用原生身份、归属、类别和正向取得关系；现役itemFacet复用其item元数据，生产设备公共查询真实消费detailReference。维护桥只加载接受bundle声明的资源及JSON槽，无DOM、偏好、存储或完整facet查询；台账schema3分别登记获取事实、覆盖状态、核心资料和主行政策。没有增加第七入口、综合列表、搜索或筛选API。

生产设备canonical item/(BC)ID与processing-device/raw ID分别登记；普通BC调用按加工owner明确映射。非生产BC、Mill和显式品质／口味／variant按严格合同处理，qualified related别名退出。种苗、三个生长肥料只增加由当前原生对象和已声明本地化源提供的元数据；种苗复用完整种植事实与全部原生产物，绿豆早收只通过明确规则分享种苗身份。Book_Artifact和GoldenAnimalCracker复用现役全局事件说明，作用不随当前开关裁剪；无结构化证据的鱼饵／钓具／品质肥料不猜公式。

种苗来源方法由真实offers和既有特殊分支提供；seedPurchaseAvailable不是取得方法。混合种子能长出作物不等于取得独立种子，8条Mod not-assessed明确保留。种苗纯购买概览仅在其他owner已有真实shop获取时抑制，生长资料和混合渠道保留。

## 构建身份与必要修正

before为正式27,919,130字节、detail-links-repair/build的52比较输入。第一次fresh在Mod report失败：新增seed resolver只读基础Strings表，缺RSV原生LocalizedText的果苗说明键。未产生完整候选，未接受；改为注入已声明cooking_sources的完整Localizer，逐项核验真实V55／Mod278植物记录及三肥料，未解析项0。原生machine字段的qualified BC及building Mill也在下一fresh前明确接线，未恢复相关实体旧别名。

第二次fresh为build-final／candidate-final，28,040,799字节。有限比较38模型／12页／12报告／560源／43负例通过，32模型原字节保持；每环境只增加C10原生分类字段、views4种苗／肥料元数据和typed种苗获取方法，全部旧数值、规则、ID和sourceRefs保护。11注册检查最终通过，两处旧fixture（缺机器native ID、载荷仍期待C9）单独修正／复核，产品候选未因此改变。

该第二候选的浏览器首身份9组中8通过、1真实失败：本地设备父框经“材料BC→公共设备→普通材料→返回”重开后，再关闭父框，焦点落BODY而非原表名称。descriptor全局所在窗口的1处测试预期也单独修正，均保留attempt身份；第二候选不接受。equipment-view现保存原表触发原生身份，并在父框最终关闭后恢复；停止／切页／释放不能复活旧焦点。完整维护桥另发现分类投影误把派生tag当作领域role重新校验；改为显式roleIds，make直接验证最终描述，并补34条不变量。本批从新空目录第三次fresh，不覆盖旧候选源码，不把前候选通过重标为新候选通过。

## 最终接受与验证边界

最终候选candidate-accepted/index.html为28,042,650字节，与本地正式产物全字节相等。38模型逐项有限比较通过：32原字节相同，两环境各仅C10、views4及results木本typed获取字段发生声明变化；全部既有数值、规则、ID、sourceRefs保持。12页／12报告／560执行源、43负例及当前外壳绑定通过；11注册检查通过。最终正式strict另核对38模型／12页／12报告／560执行副本及26负例，未以开发源码覆盖冒充接受产物。

最终实际Chrome156.0.8078.74、Playwright1.62.1／Node24.22.1：file／HTTP×原版／Mod×PC1366×900／390×844触摸共八身份，6新场景48组加3必要旧回归24组，72／72通过、正常运行时错误0。每身份内均实走独立加工报告→本地设备→BC材料公共设备→返回父框→最终关闭回原表；该8次独立报告流程不另加组数。设备39／52原生ID集合是批量API核对，不伪称每设备手点；书籍／金色动物饼干／肥料在没有自然可见入口的情形使用公开API与真实渲染器，不添加假DOM。PC／手机六张最终截图逐张由root实看接受。八身份指本地离线和HTTP的实际产物模拟，不承诺真机或其他浏览器。

性能仅复核本批固定8组，每组5次，共40次；沿用修改前原有median／max预算，全部通过。file原版首次／缓存median449.2／183.2ms、Mod1232.3／399.7ms；HTTP原版451.8／183.1ms、Mod1251.4／399.8ms。before取先前已接受实测并保留原身份，没有编造新增流程的修改前计时。

descriptor维护桥加载同批冻结bundle的43个真实资源，经六领域公开describe，原版1564描述／2434声明、Mod3726／5694，所查询引用unavailable0、跨owner冲突0。schema3正式清单仍按玩家实体1594／3756（含各30职业配置）登记；描述ready1564／3726，主行1509／3449、植物linked-fact55／277、unresolved30／30。获取事实与覆盖分轴：全描述partial19／23不等于设备9／9partial，20类原生目标全集unknown保持null，不据当前收录量计算全游戏完成率。31／83钓点与30／30职业配置的公共桥接边界、工具／NPC／任务等未建完整领域不被标成已完成百科。

15正式输出与4完整基准文件已按index最后顺序本地交付并逐字节读回，两个gzip均解压等于完整bundle；正式strict、schema3清单及独立checker已通过。结果分别覆盖current同用途bounded／checks／browser／performance／delivery／execution／coverage回执。没有暂存、提交、推送或部署。

## 唯一清理与完成状态

全部比较、接受、维护消费者结束后，固定原生C:/Windows/System32/WindowsPowerShell/v1.0/powershell.exe、-NoProfile -ExecutionPolicy Bypass -File work/tools/cleanup_workspace.ps1执行单一schema3的一次Plan、两独立全范围before、一次Apply和两原进程内存after。实际宿主5.1.26100.9711 Desktop、有效Restricted／五scope Undefined；无策略／ACL修改、启动前拒绝、文件系统拒绝或删除重试。

123缓存目标、2103文件、868,243,889字节、200目录结束用途，空4／单110／多9；缓存外废弃0、excluded0，65显式＋7内置保护。所有目标范围／重解析／交叠、Plan逐文件大小与目录集合均经两读者验证。root临时审计helper的基准裸文件名拼接在Plan前定点修正，没有执行错误路径的清理；helper自身和draft随该唯一清理退出。

两after均确认目标残留／错误／缺失0，.build精确52保留／40JSON／178,305,852字节及9必要祖先目录；358预载原字节（52输入＋280生产源＋7入口＋15正式＋4基准）全部保持，9039保护元数据保持。index28,042,650＝完整基准，12页与两完整bundle绑定、两gzip解压、12报告和15正式输出读回通过。机器记录覆盖current/cleanup-disposition.json、cleanup-independent-audit.json、cleanup-independent-review.json及cleanup-verification.json。下一相关接受批次整组替换当前52；原始浏览器／性能／截图、旧接受输入、冻结桥、比较及发布临时脚本均不再保留。

本批前置修复与验收完成，不实现综合图鉴。末尾文档、状态和链接收口属于文档检查，未再次构建或重复已通过的产品／浏览器／性能检查。未知类别全集和公共接入边界仍按覆盖清单推进，不把本批完成解释成全游戏百科已完成。
