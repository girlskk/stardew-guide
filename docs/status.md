# 当前项目状态

> 类型：当前状态；适用：PC、独立 H5、微信及文档维护；状态：现役。

状态更新于 2026-12-06。入口与范围见[产品说明](product.md)。以下记录当前本地接受和已有发布记录，详细执行范围在对应的验收记录中。

## 产品与验收

| 对象 | 当前交付及已验证范围 | 依据 |
| --- | --- | --- |
| PC 本地手册 | 原版和完整 Mod 共用根 `index.html` 正式入口。12 份独立报告直接从 `.build/pc/current/<环境>/outputs/` 查看和复验。 | [正式构建验收](../.build/pc/current/validation/pc-formal-acceptance.json) · [PC 运行合同](architecture/pc-runtime.md) |
| PC 线上发布 | 本机最近一份发布记录为 2026-11-06 的 `57b22b1`，包含当次线上读回。后续更新可在当前正式本地入口查看。 | [线上发布验收](review/deployment-2026-11-06.md) |
| 独立 H5 | 17 类图鉴与十五个规划入口，含怪物、料理及原料反查。图鉴按用途提供首屏筛选、底部面板、结果数及适用的排序。规划支持卡片与固定首列的横向比较表，同页共享筛选与排序，齿轮进入共用规划设置。 | [手机图鉴验收](review/mobile-list-details-2026-11-18.md#12-月-5-日图鉴首屏与次级筛选) · [种植比较表验收](review/mobile-planning-2026-11-21.md#12-月-6-日种植三表的产季与加工时间) |
| 微信小程序 | 正式产物位于 `.build/mobile/weapp/current/`，包含 53 个页面。主包 858,780 字节，主包及 23 个普通分包满足 2 MiB 预算，11 份 WXSS 通过原生编译。 | [手机产物检查](../.build/mobile/validation/mobile-artifacts.json) |
| 旧网页手机端 | 旧共同网页的设计与验收记录保留原批次。现役手机交付由独立 Taro 工程负责。 | [历史范围](architecture/mobile-integration.md) |

### 测试目录与执行入口

运行验收的入口和用例按 PC、H5、微信归入 `tests/runtime/`。Web 规则、手机状态与偏好、实际手机生成资料的合同分别归入 `tests/model/web/`、`tests/model/mobile/`、`tests/integration/mobile/`。PC 常规交付 210 项、手机 33 项的注册选择与依赖经迁移前后对照一致。手机质量通过 158 项，其中模型和端内规则 112 项、偏好 19 项、生成资料合同 27 项。 [测试分层](development/testing.md#检查逐项分类) · [最新手机质量](../.build/mobile/validation/mobile-quality.json)
<!-- docs-latest: ["../.build/mobile/validation/mobile-quality.json"] -->

迁移后的入口读取现有产物。PC 正式手册在 Windows Chrome 158.0.8127.108 下通过原版和 Mod 的 file／HTTP 四组花蜜检查。正式 H5 通过 3 项料理、13 项鱼类和 10 项日历检查。微信候选 `a5d24f04-ce40-4530-a6ec-1ae85135f65a` 在开发者工具模拟器通过两页鱼塘专项。 [PC 花蜜](../.build/pc/validation/runtime-layout-crop-honey.json) · [H5 料理](../.build/mobile/h5/validation/runtime-layout-meals-browser.json) · [H5 鱼类](../.build/mobile/h5/validation/runtime-layout-fish-browser.json) · [H5 日历](../.build/mobile/h5/validation/runtime-layout-calendar-browser.json) · [微信鱼塘](../.build/mobile/weapp/validation/a5d24f04-ce40-4530-a6ec-1ae85135f65a/mobile-planning-wechat.json)
<!-- docs-latest: ["../.build/pc/validation/runtime-layout-crop-honey.json","../.build/mobile/h5/validation/runtime-layout-meals-browser.json","../.build/mobile/h5/validation/runtime-layout-fish-browser.json","../.build/mobile/h5/validation/runtime-layout-calendar-browser.json","../.build/mobile/weapp/validation/a5d24f04-ce40-4530-a6ec-1ae85135f65a/mobile-planning-wechat.json"] -->

原生清理退出旧手机质量检查编译缓存一份，589,709 字节。独立复核正式手册、两套场景资料、正式报告、手机入口和新质量测试等 22 份文件的原始字节，前后读回一致。同用途回执已由根目录诊断文件清理覆盖。

### 跨端与检查职责整理

12 月 6 日将同场景业务事实、端内页面和验收执行分开。PC 与手机分别消费共同的物品估价、加工条件、配餐、装备比较和种植、鱼类、料理、战斗事实。PC 报告生成和浏览器资源只在 PC 交付中执行，手机端管理自己的界面与持久化。模型、实际产物和浏览器检查分别登记。 [事实生产合同](architecture/data-pipeline.md#跨领域接口的所有权) · [测试分层](development/testing.md)

与当前正式 PC 对照，原版及完整 Mod 的种植结果、作物页面模型、鱼价、鱼塘和动物数据一致。两套料理资料的 7,513 个来源锚点从 PC 页面模型改指种植事实。两套战斗资料各更新了两个证据消费者引用。脚本装配及这些来源身份变化使完整内容严格对照报告差异。PC、H5 和微信正式产物继续以本页上表所列入口为准。 [事实对照](../.build/pc/tmp/responsibility-20261206-final-candidate/checks/formal-facts-comparison.json) · [完整内容严格对照](../.build/pc/tmp/responsibility-20261206-final-candidate/checks/formal-content-comparison.json)

种植和鱼类资料阶段拆出后重建了最终 PC 临时候选。与首个候选对照，两套场景共 18 份业务资料逐字节一致。只代入由项目 Prettier 配置验证等价的四份 JavaScript 格式差异，12 个内嵌页面、12 份独立报告和外壳一致。手机用最终资料阶段分别执行原版及 Mod，全量导出后标准资料目录的 193 份文件逐字节一致，13 项注册资料检查通过。 [最终 PC 候选](../.build/pc/tmp/responsibility-20261206-final-candidate/candidate/index.html) · [候选内容复核](../.build/pc/tmp/responsibility-20261206-final-candidate/checks/formatting-equivalence.json) · [手机全量资料对照](../.build/mobile/validation/responsibility-source-parity.json)
<!-- docs-latest: ["../.build/mobile/validation/responsibility-source-parity.json"] -->

定向手机规划导出从最终 PC 候选读取两套同批场景，生成相同的种植规划资料。场景中 712 个文件的路径、长度和修改时间在执行前后相同。 [定向导出复核](../.build/pc/tmp/responsibility-20261206-final-candidate/checks/mobile-planning-from-pc-facts.json)

最终 PC 临时候选通过 12 项定点检查，包含实际输入、载荷、页面、外壳和战斗模型，以及 Windows Chrome 158.0.8127.108 下的加工设备、战斗页面和首页导航。 [最终 PC 产物与浏览器复验](../.build/pc/tmp/responsibility-20261206-final-candidate/checks/final-artifact-and-chrome.json)

首个 PC 临时候选的常规交付检查共 210 项。首轮通过 207 项，其中包括全部 42 项浏览器检查。剩余三项分别因种子来源和动物来源测试仍替换旧读取函数，以及鱼类渲染测试期待旧脚本顺序失败。更新测试后，三项定点复验全部通过。整套首轮结果及定点复验分别保留。 [常规交付首轮](../.build/pc/tmp/responsibility-20261206-accept/checks/delivery.json) · [三项定点复验](../.build/pc/tmp/responsibility-20261206-accept/checks/relocated-fixtures.json)

H5 临时候选 `aa6e32cf-0711-4b6d-b0ba-1ea680f5f571` 使用 Windows Chrome 158.0.8127.108，通过 23 组首页与图鉴、39 组规划、20 组列表操作。微信临时候选 `a5d24f04-ce40-4530-a6ec-1ae85135f65a` 完成实际载荷、53 个页面入口及 11 份 WXSS 原生编译检查。两端固定临时产物回执随后由下方的复验覆盖。当时手机质量检查通过 158 项规则和偏好测试，同用途回执已由测试目录迁移批次覆盖。

微信开发者工具 iPhone 12/13 (Pro) 模拟器通过 15 个规划入口。图鉴筛选组通过 19 项，规划条件组通过 10 项，两组各含 1 项环境准备。外壳检查首轮 26 项中 25 项通过，旧测试按 14 个规划入口等待。按现行 15 个入口更新判定后，在同一候选定点复验通过。未运行真机。 [微信规划](../.build/mobile/weapp/validation/a5d24f04-ce40-4530-a6ec-1ae85135f65a/mobile-wechat-planning-audit.json) · [导航复验](../.build/mobile/weapp/validation/a5d24f04-ce40-4530-a6ec-1ae85135f65a/mobile-wechat-shell-followup-audit.json)
<!-- docs-latest: ["../.build/mobile/weapp/validation/a5d24f04-ce40-4530-a6ec-1ae85135f65a/mobile-wechat-planning-audit.json","../.build/mobile/weapp/validation/a5d24f04-ce40-4530-a6ec-1ae85135f65a/mobile-wechat-shell-followup-audit.json"] -->

首轮清理退出 15 份已被替代的源码和检查，以及 7 个中间构建目录。原生 Plan／Apply 处理 1,248 份文件、201,744,508 字节，独立核对 23 份正式入口、同批资料、报告和候选入口的原始字节，两次读回一致。随后退出已迁往资料层的原料来源旧模块一份，59,348 字节，复核 22 份保留文件逐字节一致。首个 PC 候选的交付回归结束后，退出其构建和入口目录，以及本批诊断截图目录，共 22 个目标、942 份文件、306,878,391 字节。独立复核确认正式入口、报告、最终候选及验收回执等 27 份文件前后逐字节一致。

同日补齐手机外部场景资料的前置校验。缺少种植事实的旧 PC 场景在全量和规划导出写入前被拒绝。使用完整场景或由手机自行生成时，在 PATH 无 Node 的环境完成全量、规划、恢复、料理和怪物导出，5,257 份手机输入逐字节一致。借用场景的 724 个文件及 PC 浏览器资源的执行前后元数据一致。内容包归属检查和端内页面入口同步明确命名。PC 补验候选与此前同格式候选的 38 份模型、12 个页面和独立报告通过严格对照，并通过 26 个反例检查。 [PC 内容复核](../.build/pc/validation/ownership-followup-content.json)
<!-- docs-latest: ["../.build/pc/validation/ownership-followup-content.json"] -->

H5 临时候选 `7c44ca21-95d0-472b-b7fa-457e22d671d8` 通过载荷检查。Windows Chrome 158.0.8127.108 定点通过 13 组图鉴和钓点流程、2 组规划条件，以及花蜜详情和蜂房花蜜两个入口。微信临时候选 `2a76cb07-83b6-46f8-919f-c954055d5de4` 通过实际载荷、53 个页面入口和 11 份 WXSS 原生编译检查。两端固定临时产物回执已由下方的领域职责复验覆盖。 [H5 图鉴与钓点](../.build/mobile/h5/validation/7c44ca21-95d0-472b-b7fa-457e22d671d8/mobile-fish-list-browser.json) · [H5 规划条件](../.build/mobile/h5/validation/7c44ca21-95d0-472b-b7fa-457e22d671d8/mobile-planning-boundaries-browser.json) · [H5 花蜜入口](../.build/mobile/h5/validation/7c44ca21-95d0-472b-b7fa-457e22d671d8/honey-routes-browser.json)
<!-- docs-latest: ["../.build/mobile/h5/validation/7c44ca21-95d0-472b-b7fa-457e22d671d8/mobile-fish-list-browser.json","../.build/mobile/h5/validation/7c44ca21-95d0-472b-b7fa-457e22d671d8/mobile-planning-boundaries-browser.json","../.build/mobile/h5/validation/7c44ca21-95d0-472b-b7fa-457e22d671d8/honey-routes-browser.json"] -->

复验后退出旧手机资源地址模块和本轮三个临时构建目录。原生 Plan／Apply 共处理 10,417 份文件、309,968,334 字节。清理前后读回正式入口、两套场景资料与报告、正式手机产物、手机输入和所列验收资料，共 14,974 份文件逐字节一致。

**领域职责复验。** 手机水域和加工规划各自投影所属事实，图标交付按导出器提供的原生身份取证据。PC 报告由构建阶段提供场景资料，实体详情查询归详情模块，煤价和辅料成本归加工领域。手机料理管理自己的装载与置顶，共同规划模型服务种植、养殖和加工。无 Node 环境完成手机全量导出，5,257 份资料和图标逐字节一致。加工路线归属调整为投影的显式输入后，用两套完整场景定向复验，手机输入仍逐字节一致，借用场景的 724 个文件路径、长度及修改时间一致。 [手机导出复核](../.build/mobile/validation/responsibility-layout-followup-export.json)
<!-- docs-latest: ["../.build/mobile/validation/responsibility-layout-followup-export.json"] -->

PC 临时候选 `c4e2bf41-dd64-4440-a705-553b54d7de27` 的 40 份模型与同格式候选逐字节一致。12 个内嵌页面和 12 份独立报告各有 8 份逐字节一致、4 份仅含本轮脚本差异。实际载荷、外壳及 14 个生成页面通过检查。Windows Chrome 158.0.8127.108 在 file 和 HTTP 下通过 16 组实体详情及 10 组加工与种植用例。 [PC 内容对照](../.build/pc/validation/responsibility-layout-followup-content.json) · [PC 页面检查](../.build/pc/validation/responsibility-layout-followup-artifacts.json) · [PC 实体详情](../.build/pc/validation/responsibility-layout-followup-chrome-entity-details.json) · [PC 加工与种植](../.build/pc/validation/responsibility-layout-followup-chrome-processing-atlases-season-profit.json)
<!-- docs-latest: ["../.build/pc/validation/responsibility-layout-followup-content.json","../.build/pc/validation/responsibility-layout-followup-artifacts.json","../.build/pc/validation/responsibility-layout-followup-chrome-entity-details.json","../.build/pc/validation/responsibility-layout-followup-chrome-processing-atlases-season-profit.json"] -->

H5 临时候选 `7dfbab59-d62c-4b07-abae-7d270759b262` 在同版 Chrome 通过 9 组料理和 39 组规划浏览器检查。微信临时候选 `b0ec9422-2e9e-40b8-b1e6-1778011e6d05` 通过实际载荷、53 个页面入口、分包预算及 11 份 WXSS 原生编译检查，本轮未运行微信模拟器与真机。固定临时产物回执随后由 Python 包迁移批次覆盖。 [H5 料理](../.build/mobile/h5/validation/7dfbab59-d62c-4b07-abae-7d270759b262/mobile-cooking-browser.json) · [H5 规划](../.build/mobile/h5/validation/7dfbab59-d62c-4b07-abae-7d270759b262/mobile-planning-browser.json)
<!-- docs-latest: ["../.build/mobile/h5/validation/7dfbab59-d62c-4b07-abae-7d270759b262/mobile-cooking-browser.json","../.build/mobile/h5/validation/7dfbab59-d62c-4b07-abae-7d270759b262/mobile-planning-browser.json"] -->

复验后通过原生 Plan／Apply 退出三个旧源码路径及三个临时构建目录，共 10,428 份文件、310,258,729 字节。清理前后读回正式手册、完整资料、报告、手机交付及所列保留输入，共 14,985 份文件逐字节一致。

**Python 包迁移。** `pipeline/` 直接持有数据适配、领域规则、页面生成与构建编排，共用包名 `pipeline`。生产清单、命令、证据消费者、检查和编辑器使用现役路径。原版与 Mod 隔离执行用例均从各自工作副本加载包。快速检查首轮 133 项通过 132 项，一项测试仍读取已移除的第二个源码搜索参数。修正夹具后，该项 19 个用例定点通过。 [源码地图](architecture/repository-layout.md#目录职责) · [快速检查首轮](../.build/pc/validation/pipeline-package-migration-quick.json) · [页面输入复验](../.build/pc/validation/pipeline-package-migration-page-inputs.json)
<!-- docs-latest: ["../.build/pc/validation/pipeline-package-migration-quick.json","../.build/pc/validation/pipeline-package-migration-page-inputs.json"] -->

PC 临时候选 `a3f805b8-a15a-404e-8061-f7ec527a7759` 核对 666 份执行输入。40 份业务模型中 38 份逐字节一致，两份战斗资料各更新 5 个证据消费者引用。12 个内嵌页面和 12 份报告与保留基准对照通过，差异限于这次的消费者引用和上批已核对的脚本调整。Windows Chrome 158.0.8127.108 在 file 与 HTTP 下通过 24 组主页及模块导航检查。独立原版鱼类报告两份产物读回通过，HTML 的详情入口解析到正式手册。 [PC 内容对照](../.build/pc/validation/pipeline-package-migration-pc-content.json) · [PC 页面检查](../.build/pc/validation/pipeline-package-migration-pc-artifacts.json) · [PC 浏览器](../.build/pc/validation/pipeline-package-migration-pc-chrome.json) · [独立鱼类报告](../.build/pc/validation/pipeline-package-migration-fish-report.json)
<!-- docs-latest: ["../.build/pc/validation/pipeline-package-migration-pc-content.json","../.build/pc/validation/pipeline-package-migration-pc-artifacts.json","../.build/pc/validation/pipeline-package-migration-pc-chrome.json","../.build/pc/validation/pipeline-package-migration-fish-report.json"] -->

在可执行搜索路径中无 Node 的环境里完成全量手机导出，并从新 PC 候选借用场景定向导出规划。两次均有 5,257 份手机输入与执行前逐字节一致，借用场景的 732 个文件路径、长度及修改时间保持一致。H5 候选 `5beee399-9c59-4465-8851-9bc6d7cf52ee` 核对 20 份载荷，在同版 Chrome 通过 2 组规划条件。微信候选 `0e0a00c4-1c77-4f3c-9eb3-bcbeddc7b179` 通过实际载荷、分包预算、53 个页面入口及 11 份 WXSS 原生编译检查。本轮微信验收覆盖实际产物结构。 [手机导出复核](../.build/mobile/validation/pipeline-package-migration-mobile-export.json) · [H5 临时产物](../.build/mobile/h5/validation/mobile-h5-temporary-acceptance.json) · [H5 规划复验](../.build/mobile/h5/validation/5beee399-9c59-4465-8851-9bc6d7cf52ee/mobile-planning-boundaries-browser.json) · [微信临时产物](../.build/mobile/weapp/validation/mobile-weapp-temporary-acceptance.json)
<!-- docs-latest: ["../.build/mobile/validation/pipeline-package-migration-mobile-export.json","../.build/mobile/h5/validation/mobile-h5-temporary-acceptance.json","../.build/mobile/h5/validation/5beee399-9c59-4465-8851-9bc6d7cf52ee/mobile-planning-boundaries-browser.json","../.build/mobile/weapp/validation/mobile-weapp-temporary-acceptance.json"] -->

原生 Plan／Apply 退出迁移后的空旧包目录及本批四个候选，共处理 10,769 份文件、322,342,751 字节。正式手册、报告、手机产物及保留资料的 14,983 份文件在清理前后逐字节一致。该次回执已由后续同用途结果覆盖。

此前 PC 固定工作目录切换时，正式构建的 684 份工作文件和根 `index.html` 与当时接受产物逐字节一致。Windows Chrome 158.0.8127.108 在 file 和 HTTP 入口通过 8 组独立报告详情检查。该轮临时候选通过 3 项同批产物检查及文档审计，通过后清理该批。

PC 浏览器脚本目录迁移的临时候选通过输入绑定、实际载荷、实际页面和外壳检查。两套场景共 12 个页面的业务数据一致。只对浏览器资源路径标记进行归一化后，12 个页面与外壳内容一致。通过后清理该临时批次。同用途回执已由路径适配批次覆盖。

12 月 6 日补译 Python 文档字符串后，PC 候选 `accept-1c75588633454f9cbf0451f8c00d0d0d` 通过输入绑定、实际载荷、实际页面和功能内容对照。严格结构比较在首份独立 HTML 报告的手册相对路径处报差异。独立复核确认完整手册、38 份模型和 6 份 Markdown 报告逐字节一致。6 份 HTML 报告仅有手册链接不同，均指向各自同批的实际手册，其他内容一致。候选已通过原生入口清理。 [临时候选验收](../.build/pc/validation/pc-temporary-acceptance.json)
<!-- docs-latest: ["../.build/pc/current/validation/pc-formal-acceptance.json","../.build/pc/validation/pc-temporary-acceptance.json"] -->

此前中文注释批次中，PC 候选 `accept-26c4cf4eca4f42c2a230a35f3b843351` 通过 5 项检查，覆盖输入绑定、实际载荷、内嵌页面、外壳和 Windows Chrome 158.0.8127.108 的 file／HTTP 首页导航。对照上一份正式手册，12 个内嵌页面的 56 个业务数据块一致。临时批次已通过原生维护入口清理。同用途回执已由补译批次覆盖。

同批正式构建 `75f28228-83c4-4140-b59f-5088762ab3e5` 读回根手册、两套资料包和 12 份独立报告。正式手册与上一版的 56 个内嵌业务数据块及综合图鉴载荷一致。上一份正式工作产物及随附的专项回执已退出。

此前从仓库 `tools/` 目录启动 PC 临时验收，构建 `accept-e1bb9fa8e1814f2588fa291d1cdb831a` 的原版和完整 Mod 两套候选。输入绑定与功能内容对照均通过，12 个内嵌页面与正式版内容一致。临时批次经原生维护入口清理，同用途回执已由中文注释批次覆盖。

当时的正式构建 `72503afb-5906-4d7e-8721-5e28bbda45c5` 完成两套资料包和 12 份独立报告读回，只装配复验保持正式入口与正式回执逐字节一致。Windows Chrome 158.0.8127.108 的首页导航操作在 file 和 HTTP 入口各通过 18 项。该正式批次的独立实体覆盖核验通过，原版 1,595 个实体，完整 Mod 3,757 个实体。

此前 PC 基准归并批次直接读取根 `index.html` 和 `.build/pc/current/` 的原版及 Mod 完整资料包。临时候选通过输入绑定、实际载荷、实际页面和功能内容 4 项检查，12 个内嵌页面内容与正式版一致。文档审计通过后清理该批临时目录，正式入口及产物逐字节保留。

此前的独立报告归并批次逐份比较 12 个手册内嵌页面和 12 份独立报告。6 份 Markdown 逐字节相同。6 份 HTML 报告和手册页面的变化限于定位同批物品详情宿主所需的代码及元数据。当时正式产物在 Windows Chrome 158.0.8127.108 的 file 和 HTTP 入口通过 8 组独立报告详情操作。临时候选通过 3 项同批产物检查和文档审计，成功后清理该批目录。原 `pc-formal-acceptance.json` 和 `pc-temporary-acceptance.json` 由同用途的后续结果覆盖。

固定目录首批正式重建时，31,631,034 字节的 `index.html` 与此前接受的入口一致，684 份工作文件逐字节一致。当时严格对照通过 38 份模型、12 个完整页面、12 份报告、620 份声明输入的执行副本及 26 个负例。Windows Chrome 158.0.8127.108 在 file 和 HTTP 入口通过 80 组桌面表格及 36 组首页导航检查。以上数字属于首批固定目录验收。

12 月 5 日较早的 PC 资料结构批次从 46 份结构化工作产物移除 `schemaVersion`。同批核对 12 个嵌入页面、6 份 HTML 报告与综合图鉴的 93 个 JSON 数据块，业务值一致，6 份 Markdown 报告逐字节相同。156 项非浏览器检查通过，首轮 42 项浏览器检查因缺少路径未启动。Windows Chrome 158.0.8127.108 的 file 和 HTTP 通用检查通过 36 组，补跑的 6 个领域专项通过 256 个用例。手机重新导出的 19 份资料与当时正式 H5 和微信包内数据一致。本批执行 `5cace5c3-bcff-4f81-8a8d-dd2705d86fb5`，当时的正式工作目录为 `.build/pc-current-data-2026-12-05/final-build`，结果记录于北京时间 17:26:36，原回执路径为 `outputs/checks/current/pc-data-contract-acceptance.json`，该回执已退出。 [数据生产合同](architecture/data-pipeline.md#从来源到产品)

同日较早的桌面呈现批次对照原版和完整 Mod 的 12 个页面，56 个内嵌业务数据块相同。检查 12 份正式报告和全部内页，旧手机帮助与按指针类型触发的样式规则已退出。Windows Chrome 158.0.8127.108 在 file 和 HTTP 实测，同宽度下切换主指针类型时设备选择控件尺寸一致，窄窗口首页仍能从三列改为两列。

桌面呈现批次定点通过 10 项产品检查。Chrome 桌面筛选及列控制 12 组、列设置 6 组、表格几何 6 组通过。该次总回执记录了文档链接登记错误，修正链接后另以独立文档入口复核。 [最新文档检查](../.build/maintenance/documentation-check.json)
<!-- docs-latest: ["../.build/maintenance/documentation-check.json"] -->

12 月 4 日的 PC 批次首轮运行 198 个注册检查，192 个通过。三个失败及三个因前置失败跳过的检查均完成复验，料理使用最终候选，其余按各自验收范围复验。该批包括吊坠商店条件及鸵鸟蛋四品质详情，分开保留原执行和复验结果。 [12 月 4 日修复与验收](review/pc-handbook-repairs-2026-12-04.md#构建及对照)

双端文件、资源与分包读回可查看[最新手机产物检查](../.build/mobile/validation/mobile-artifacts.json)。
<!-- docs-latest: ["../.build/mobile/validation/mobile-artifacts.json"] -->

目录迁移的微信正式产物 `c411a287-e74c-48da-8845-634e32073245` 和独立临时构建 `a0672a9c-3791-4c45-9c2a-47662149784a` 均完成了 53 个页面入口、主包和 15 个普通分包的预算检查，11 份 WXSS 通过原生编译。正式项目释放目录后，已验收的同一候选替换 `current/`，上一份正式项目由原生清理退出。此前首次切换 `weapp/current/` 的验收仍按原批次记录，当时迁移前的主包为 844,270 字节。当时的临时验收和正式替换回执已由同用途结果覆盖。

## 手机当前验收入口

12 月 6 日手机工具迁移将资料生产归入 `pipeline/`，首页计数和微信图标分包声明归到 `web/mobile/`。全量导出前后 5,257 份文件逐字节一致，其中 PNG 5,064 份。恢复、料理、怪物定向导出各自产物与该次全量结果一致。怪物模型检查改读现役输入路径，七项通过。手机质量运行 `6b359e4d-f75f-4b01-8044-a2064c53ae4c` 通过 139 项核心规则和 18 项偏好测试，同用途回执已由职责整理批次覆盖。

同批 H5 临时构建 `8cf09a29-86a9-4d15-94c3-2d3995340def` 核对 20 份载荷与 152 份工匠详情。Windows Chrome 158.0.8127.108 的 iPhone 16 模拟视口核对原版和全部 Mod 的 17 个分类及图标，并打开鱼类图鉴验证按需载荷。微信临时构建 `ffbf40a7-57a3-425d-9530-a6b441a559a4` 通过 53 个页面入口、分包和 11 份 WXSS 原生编译。验收后退出六个被替代脚本和两个临时候选，正式 PC、H5、微信产物和现役手机输入通过清理前后字节复核，同用途回执已由职责整理批次覆盖。

12 月 6 日将工匠标准输入改为单文件身份表。实测 `artisan.json` 由 62,242,652 降至 35,921,884 字节，共用表存储 29,535 个复合身份。Python 重新导出后，TypeScript 还原得到与上一份标准资料逐项一致的两种场景，并重新编码核对同一身份表。单独运行恢复规划生产逻辑，得到与现役资料一致的两套结果。H5 正式构建 `33fda110-a67c-46c9-85ba-5342e9016bfd` 的 4,694 份交付文件与上一份逐字节一致，另有本批构建标记。Windows Chrome 158.0.8127.108 的工匠专项 20 组和花蜜专项 10 组通过。 [H5 工匠](../.build/mobile/h5/validation/mobile-artisan-browser.json) · [H5 花蜜](../.build/mobile/h5/validation/mobile-honey-browser.json)
<!-- docs-latest: ["../.build/mobile/h5/validation/mobile-artisan-browser.json","../.build/mobile/h5/validation/mobile-honey-browser.json"] -->

微信候选 `5275bc6f-07b0-41bd-a4d6-c4c3001921f3` 的 152 份工匠资料模块与上一份逐字节一致。Node.js 26.14.0 重建的 20 份脚本与样式文件有编译输出差异，抽查共用样式规则及脚本绑定，并核验 53 个页面和 11 份原生 WXSS。模拟器首轮 16 组检查通过 15 组，其中工匠、花蜜、设备和动物专项通过，运行错误为 0。一条原版装备测试仍查找多来源筛选按钮，按现役界面修正后，同一候选复验通过。候选替换正式产物后，双端文件与实际载荷再次核对，上一份正式产物经原生入口清理。 [双端正式产物](../.build/mobile/validation/mobile-artifacts.json) · [微信模拟器复验](../.build/mobile/weapp/validation/mobile-wechat-catalogue-equipment-candidate-audit.json) · [微信正式替换清理](../.build/mobile/weapp/validation/mobile-weapp-replacement-cleanup.json)
<!-- docs-latest: ["../.build/mobile/weapp/validation/mobile-wechat-catalogue-equipment-candidate-audit.json","../.build/mobile/weapp/validation/mobile-weapp-replacement-cleanup.json"] -->

同批两端各通过 512 种 Mod 组合、8,704 个分类计数及 20 份交付载荷的对照。手机质量检查通过 139 项核心规则和 18 项偏好检查，质量回执已由手机工具迁移批次覆盖。 [组合核对](../.build/mobile/validation/mobile-mod-matrix.json)
<!-- docs-latest: ["../.build/mobile/validation/mobile-mod-matrix.json"] -->

此前 12 月 6 日微信正式构建 `4e7ca9b8-4310-4005-ad40-7ede9a0922da` 将工匠详情拆为共用页面、共用资料及 5 个商品专包。原版和收录 Mod 全启用的两份资料合计计数，分包交界两侧分别为精油 1,120 条和香烛 758 条。该批采用 1,000 条作为分包线，果酒、熏鱼、风味酸奶、果汁和精油各自成包，每包为 107,731 至 168,411 字节。共用详情页为 107,951 字节，其余 147 件商品的共用资料包为 1,101,844 字节。产物检查执行了 152 个加载入口，逐一核对单个异步调用及交付的数据内容。H5 当时继续使用同一批构建的 152 份详情，实际产物一并复验。

同一候选通过验收后替换 `current/`。微信模拟器基础库 3.18.2 复验正式产物，果酒和果汁详情各用对应专包，果酱从共用资料包打开，花蜜风味详情及原生蜂蜜关联均通过，运行错误为 0。定点验收覆盖分包代码和模拟器交互，实际下载流量及耗时待真机测量。两份已完成用途的先行试构建经原生入口清理。 [微信模拟器检查](../.build/mobile/weapp/validation/mobile-wechat-catalogue-equipment-followup-audit.json) · [试构建清理](../.build/maintenance/cleanup-mobile-artisan-hybrid.json)
<!-- docs-latest: ["../.build/mobile/weapp/validation/mobile-wechat-catalogue-equipment-followup-audit.json","../.build/maintenance/cleanup-mobile-artisan-hybrid.json"] -->

12 月 6 日工匠与花蜜改为各读一份列表摘要，工匠列表移除了设备筛选，两端均按原生商品 ID 交付 152 份独立详情。H5 构建 `e6732676-7714-444b-b5b4-bf8cc50073f3` 的工匠和花蜜摘要分别为 167,192 与 4,690 字节。微信正式构建 `1a62ee21-5573-4960-9b2e-3cc1c599de36` 的工匠列表、花蜜列表和详情分包分别为 235,377、11,141 与 1,931,036 字节。152 个原生商品 ID 与两端文件逐一对应。果干、果酒、蜂蜜、腌鱼籽、果酱、腌菜和果汁的独立载荷均可读回各自变体。 [工匠资料合同](architecture/mobile-development.md#工匠物品的数据与生产条件)

该次 Windows Chrome 158.0.8127.108 通过 20 组工匠详情与列表检查、10 组花蜜检查及 14 个压缩资料页面的装载检查。实测列表只请求摘要，打开果酒、果干和花蜜详情时各自请求对应文件。手机质量检查通过 139 项核心规则和 18 项偏好测试。构建与验收完成后清理了两次微信试构建及旧工匠整包中间文件。 [H5 装载](../.build/mobile/h5/validation/mobile-trusted-payloads-h5.json)
<!-- docs-latest: ["../.build/mobile/h5/validation/mobile-trusted-payloads-h5.json"] -->

此前工匠与花蜜摘要批次的微信初次模拟器检查发现编译产物混用了两种列表摘要接口，稳定源码后重新构建并替换正式目录。该次最终模拟器专项通过 6 组，包含果酒生产设备往返、原版蜜源筛选、SVE 纱线设备及熊家族桃子蜂蜜，运行错误为 0。

12 月 6 日中文注释批次复用现役手机输入，H5 `a3708cfd-1eae-4261-b79a-df623881f777` 与微信 `db5419d0-d27c-41e5-91c8-20ff0d57d12b` 均完成正式产物读回。H5 核对 19 份载荷，在 Windows Chrome 158.0.8127.108 的 iPhone 16 视口通过 20 组通用图鉴检查。微信核对页面、分包、鱼类载荷及 WXSS 原生编译，本批验收范围为构建及产物读回。手机质量检查的类型、格式、规则和偏好测试均通过。

H5 首轮替换的原生清理已退出上一份产物，随后因 Windows PowerShell 5.1 解码脚本错误未写出执行回执。已核对旧目录退出及新发布身份。清理脚本改用带 BOM 的 UTF-8 后，微信正式替换和清理通过。该次组装和替换回执已被后续构建覆盖。 [H5 图鉴浏览器检查](../.build/mobile/h5/validation/mobile-list-ui-browser.json)
<!-- docs-latest: ["../.build/mobile/h5/validation/mobile-list-ui-browser.json"] -->

12 月 6 日修正本机路径依赖后，从仓库 `tools/` 目录启动手机双端构建。H5 正式构建 `74a4fa84-92cb-4921-ac02-e0b71ae0b764`、微信正式构建 `2c15aea3-8c4e-45f5-8eda-9842bef52798` 均通过产物读回。H5 从 `tools/` 目录用相对 `CHROME_PATH` 启动 Windows Chrome 158.0.8127.108，通过 20 组通用图鉴检查。微信产物检查包含 53 个页面入口及 11 份原生 WXSS。手机质量检查通过 138 项核心规则和 18 项偏好测试。同用途回执已由中文注释批次覆盖。

12 月 6 日在 Windows x64 的 Node.js 26.14.0 LTS 下复用现役手机输入执行 `npm.cmd run mobile:build:all`。H5 正式构建 `8a349341-6ecf-4a7c-9fca-87104265fe49` 和微信正式构建 `6a82fb49-1804-4cfa-a663-ae378c62f54a` 均通过产物读回。H5 核对 19 份载荷，并在 Windows Chrome 158.0.8127.108 的 iPhone 16 模拟视口通过 20 组通用图鉴检查。手机质量检查通过 138 项核心规则和 18 项偏好测试。微信验证覆盖构建、页面注册、分包、载荷和原生样式编译。 同用途回执已由路径适配批次覆盖。

同日较早的 TypeScript 和 ESLint 升级批次在 Node.js 24.22.2 下复用现役手机输入，执行 `npm.cmd run mobile:build:all`。H5 正式构建 `2b448753-621a-4b3b-8d08-3bbc11d36b08` 和微信正式构建 `7c673719-4406-4d1f-acce-d0f3ad607322` 均通过产物读回。H5 核对 19 份载荷，并在 Windows Chrome 158.0.8127.108 的 iPhone 16 模拟视口通过 20 组通用图鉴检查。手机质量检查通过 138 项核心规则和 18 项偏好测试。微信本次验证覆盖构建、页面注册、分包、载荷和原生样式编译。 同用途回执已由 Node.js 26 批次覆盖。

H5 固定产物位于 `.build/mobile/h5/current/`。目录迁移的实际构建 `3533d3cb-d232-4213-9e63-cd3d6f000547` 在独立临时目录通过 19 份载荷和 17 个图鉴入口图标的读回，替换后通过 20 组通用图鉴浏览器检查。独立临时构建 `629acc61-407d-422c-bc85-9021a6f35109` 通过产物读回，临时构建前后 4,542 份正式文件逐字节一致。 当时的 H5 图鉴和临时组装验证回执已由同用途结果覆盖。

12 月 5 日较早的数据结构批次启用单一现役手机数据结构，H5 从固定路径读取，微信从同批包内读取。19 份领域资料及首页计数均按该结构生成。H5 构建 `dd555a42-64c2-416b-a5f2-b12df0538f46` 当时通过 14 个页面的压缩资料装载、失败重试及 20 组通用图鉴操作。微信正式构建 `1fc77022-d633-4eb9-af7e-6f895a40b8d0` 当时通过分包、实际资料和原生样式读回。共享养殖规则参与 PC 重建，正式手册的养殖、畜产品页已在 Windows Chrome 158.0.8127.108 分别通过 file 和 HTTP 打开验证。同用途的 H5 装载回执已由后续构建覆盖。

同批两端的 512 种 Mod 组合与每端 8,704 个分类计数一致，微信正式产物的六组规划参数读回通过。当时的手机质量检查通过 138 项核心规则和 18 项偏好检查，组合核对与质量回执均已由同用途结果覆盖。 [规划参数](../.build/mobile/weapp/validation/mobile-wechat-planning-parameters.json)
<!-- docs-latest: ["../.build/mobile/weapp/validation/mobile-wechat-planning-parameters.json"] -->

微信正式产物在开发者工具模拟器通过 17 个图鉴入口、Mod 来源切换和种植日历操作。图鉴专项含准备在内共 19 项，种植日历另有定点回执。 [微信图鉴](../.build/mobile/weapp/validation/mobile-wechat-catalogue-filters-audit.json) · [微信种植日历](../.build/mobile/weapp/validation/mobile-wechat-planting-calendar.json)
<!-- docs-latest: ["../.build/mobile/weapp/validation/mobile-wechat-catalogue-filters-audit.json","../.build/mobile/weapp/validation/mobile-wechat-planting-calendar.json"] -->

12 月 5 日微信正式命令改为替换固定项目目录，临时命令保留独立项目。实测临时打包前后正式构建 ID 一致，随后正式打包在固定路径写入新 ID。正式构建 `a16bbaf1-35b1-4263-8a89-cf76ae5940c0` 通过产物读回及原生样式编译。此批验收限构建和实际文件。 [正式及临时构建指南](development/mobile.md#构建微信小程序)

12 月 5 日更新图鉴各页的默认与可切换排序，设备改用配方解锁职业筛选，规划精简卡片和明细并压缩结果指标。H5 `650b7119-6a89-428d-9ceb-f48571efd505` 通过 20 组图鉴操作及 39 组规划检查。微信构建 `5b081b61-96bc-46d0-ac4a-a1a7e5ad86ab` 在开发者工具模拟器通过本次涉及的 10 个规划入口与设备专项，产物及原生样式读回通过，当时的主包为 844,466 字节。[图鉴排序与设备解锁](review/mobile-list-details-2026-11-18.md#12-月-5-日图鉴排序与设备解锁) · [规划卡片与单行结果](review/mobile-planning-2026-11-21.md#12-月-5-日规划卡片字段与单行结果)

12 月 5 日修正微信鱼类与钓点共用资料的打包依赖。花蜜按蜜源花生长季筛选，图鉴和规划都省去只有「原版」可选的来源组。H5 构建 `2748dd5a-210a-433a-a76d-b46e70d53260`、微信构建 `541fdb40-7476-45a0-9ee7-e94abd252d69` 均通过实际产物读回。H5 鱼类与钓点 13 项、花蜜 10 项、图鉴通用 20 项、规划 39 项及参数边界 2 项通过。微信 iPhone 16 模拟器的 17 个图鉴入口、15 个规划入口及花蜜和来源专项通过。[加载与图鉴筛选验收](review/mobile-list-details-2026-11-18.md#12-月-5-日微信鱼类资料加载与筛选修订) · [规划来源筛选验收](review/mobile-planning-2026-11-21.md#12-月-5-日规划仅原版来源的显示)

12 月 5 日图鉴 17 类补齐首屏与底部筛选，水域三页明确目标产物或传说鱼条件。H5 构建 `4b6f2718-e80c-4ffa-8ea0-e7ccde98a602` 通过 20 组图鉴通用列表及 39 组规划操作。微信构建 `223211dc-de1c-49ea-8e4e-8b02c3fb2042` 完成全部 17 个图鉴入口、水域三入口及参数操作专项，运行错误均为 0。[图鉴首屏与次级筛选](review/mobile-list-details-2026-11-18.md#12-月-5-日图鉴首屏与次级筛选) · [水域查询条件](review/mobile-planning-2026-11-21.md#12-月-5-日水域查询条件)

12 月 5 日统一规划外层筛选和「其他筛选」交互，调整木本地点、换季保肥收获类型及陈酿和作物加工次级筛选。H5 构建 `40f597fb-eb57-43e9-b006-25f5cf788b71` 通过 39 组规划回归和 2 组边界操作，微信独立项目 `3c398418-cd16-4089-9c1d-53da8ab70f75` 通过 15 个规划入口的模拟器操作及同批产物读回，两端运行错误均为 0。[规划外层筛选与其他筛选统一](review/mobile-planning-2026-11-21.md#12-月-5-日规划外层筛选与其他筛选统一)

12 月 5 日新增成熟木本的四种种植地点、直卖与加工利润比较，两类加工统一按实际路线逐行显示，并把晾晒环境收进共享设置。H5 构建 `e2ce57d8-bc3c-4f04-ad2b-07584f067155` 通过 39 组规划操作，微信独立项目 `12ba8062-ab60-457b-b6d8-71c798c4d38a` 通过 15 个规划入口的模拟器操作和同批产物读回，两端运行错误 0。[木本地点与逐条加工路线](review/mobile-planning-2026-11-21.md#12-月-5-日木本地点与逐条加工路线)

12 月 4 日各规划页按具体任务配置首屏主要条件，底部面板统一提供草稿、重置、取消和应用。H5 构建 `782b91d3-5f2a-4cb7-b15d-f63b6bdf852d` 和微信独立项目 `e5379058-759c-4423-b194-fbd3cb848105` 通过同批产物检查。H5 38 组、微信 iPhone 16 模拟器 15 个入口全部通过，运行错误均为 0。[规划首屏条件与底部面板](review/mobile-planning-2026-11-21.md#12-月-4-日规划首屏条件与底部面板)

12 月 4 日种植规划把日期控件移到搜索下方，地点与「其他筛选」并排，来源与类型归入底部多选面板。H5 10 组和微信 iPhone 16 模拟器日期页定点通过，默认首屏可见结果栏与首条作物标题。[种植日期与底部筛选验收](review/mobile-planning-2026-11-21.md#12-月-4-日种植日期与底部筛选)

12 月 4 日的数值显示批次使用 12 月 3 日已接受的结构化手机资料重建 H5 和微信。本地 H5 构建身份为 `8f9c9228-1bc4-46b1-954d-2c4f8bceb66c`，微信独立项目构建 ID 为 `7b376b50-f20b-4365-b403-25d9a83c4358`，主包 838,132 字节。种植和料理加载时无需全局 `Intl`，两端共用数值格式。缺失数值显示 `-`，字段沿用各自精度。

当时原地重建让开发者工具读到了缺少 `app.json` 或 `common.wxss` 的中间状态，后来形成的编译缓存仍含旧种植脚本。在缺少 `Intl` 的隔离环境中执行该缓存，蜂房花蜜和木桶陈酿均在页面注册前抛错。该批改用完整构建后才登记的独立项目复验。原报错的 vivo V2417A（微信 8.0.79、基础库 3.18.2）仍待真机调试复验。

新项目在 iPhone 16 微信开发者工具模拟器、基础库 3.18.1 上通过六个规划入口实测。蜂房花蜜和木桶陈酿分别显示郁金香、草莓的结果，设置进入与返回均成功。图鉴首四张卡片同排、第五张换行，种子图标为 29 × 29 CSS 像素。规划首项图标为 32 × 32 CSS 像素，文案位于右侧。两份检查均记录零运行错误。

下表记录 12 月 3 日构建 `bc7d6cf0-31a5-4484-945c-c069168b7fa1` 的验收范围。前次料理构建 `a030e3ca…` 和运行时优化阶段 `91170833…` 的结果各归对应执行。

| 范围 | 已验证内容与当前边界 | 执行依据 |
| --- | --- | --- |
| 料理与恢复规划 | H5 3 组、微信开发者工具 iPhone 12/13 (Pro) 模拟器 2 页定点通过。 | 下方最新料理回执及[前次验收](review/mobile-planning-2026-11-21.md#12-月-2-日料理搭配与恢复规划) |
| 既有规划与首页 | H5 规划 36 组、微信规划 15 页通过。前一运行时阶段的 14 入口和性能数字仍按原执行记录。 | [运行时阶段构建与功能](review/mobile-runtime-performance-2026-12-02.md#12-月-2-日运行时阶段的构建与功能) |
| Mod 与参数核对 | H5 和微信各核对 512 种组合、8,704 个分类计数和 19 份载荷。微信规划参数六组读回通过。 | 原数字归本批执行，同用途回执已由后续构建更新。 |
| 性能 | 11 月 28 日至 12 月 2 日的 H5 与微信采样各有输入和方法。微信部分入口端到端回退原因未定；后续料理未重新量化性能。 | [性能对照与未解边界](review/mobile-runtime-performance-2026-12-02.md#12-月-2-日同法性能对照与未解边界) |

12 月 3 日手机注册检查首次有 3 项旧预期失败。按现役分类、原生种子替代资料和植株详情入口修复验收后，重新执行[全部 33 项](../.build/mobile/validation/mobile-check-run.json)，全部通过，无跳过。微信运行另按下方模拟器范围记录。
<!-- docs-latest: ["../.build/mobile/validation/mobile-check-run.json"] -->

12 月 4 日数值显示批次的双端构建通过 TypeScript、ESLint、格式、132 项核心规则和 17 项偏好检查。同批 H5 规划 36 组、料理图鉴与原料反查 9 组、设备 11 组、怪物 7 组、工匠 20 组通过。随后独立目录的微信构建已通过类型检查和上方的产物、模拟器专项。以下入口可以查看各用途的最新结果，微信模拟器回执属于各自执行的构建。

[H5 规划](../.build/mobile/h5/validation/mobile-planning-browser.json) · [微信规划全入口](../.build/mobile/weapp/validation/mobile-wechat-planning-audit.json) · [H5 种植规划定点](../.build/mobile/h5/validation/mobile-calendar-browser.json) · [微信种植三表定点](../.build/mobile/weapp/validation/mobile-wechat-planning-followup-audit.json) · [最新手机质量](../.build/mobile/validation/mobile-quality.json) · [最新产物读回](../.build/mobile/validation/mobile-artifacts.json) · [最新 H5 料理定点](../.build/mobile/h5/validation/mobile-meals-browser.json) · [最新微信料理定点](../.build/mobile/weapp/validation/mobile-meals-wechat.json)
<!-- docs-latest: ["../.build/mobile/h5/validation/mobile-planning-browser.json","../.build/mobile/weapp/validation/mobile-wechat-planning-audit.json","../.build/mobile/h5/validation/mobile-calendar-browser.json","../.build/mobile/weapp/validation/mobile-wechat-planning-followup-audit.json","../.build/mobile/validation/mobile-quality.json","../.build/mobile/validation/mobile-artifacts.json","../.build/mobile/h5/validation/mobile-meals-browser.json","../.build/mobile/weapp/validation/mobile-meals-wechat.json"] -->

领域接入及共用界面的历史验收仍按原批次保留：[怪物与通用掉落](review/mobile-monsters-2026-11-21.md)、[料理图鉴与原料反查](review/mobile-cooking-2026-11-21.md)、[列表与设置](review/mobile-list-details-2026-11-18.md)、[获取、设备与图标](review/mobile-detail-acquisition-2026-11-20.md)、[加工对照表布局](review/mobile-planning-2026-11-21.md#加工对照表实际布局复验)。模拟器操作、规则矩阵及性能采样分别记账；真机暂搁，帧率和全部合法 Mod／参数组合的交叉操作尚未完成。

## 源码书写检查

按[全项目规范](standards/code-style.md)维护存量源码。12 月 4 日的统一检查覆盖 1,016 个文件，10 项通过。工具范围见[检查指南](development/testing.md#源码格式与可读性)。[12 月 3 日书写整理记录](review/code-style-2026-12-03.md)保留当时的构建及验收事实。[12 月 4 日复查](review/pc-handbook-repairs-2026-12-04.md)记录现役桌面测试调整和本批浏览器、产物验收。

12 月 6 日升级后，命令行类型检查编译器为 TypeScript 7.0.2，ESLint 10.16.0 通过 typescript-eslint 8.72.1 使用 TypeScript 6.0.3 API。`npm.cmd run style:check` 覆盖 1,041 个维护文件，10 项通过，其中 ESLint 覆盖 630 个 JS／TS 文件。类型检查入口、锁定依赖及安装方法见[代码书写工具](development/setup.md#代码书写工具)。

同日将仓库运行时要求切换到 Node.js 26。在 Node.js 26.14.0 和 npm 11.21.3 下按锁文件执行干净安装，构建与浏览器环境预检、20 项环境输入测试及全仓同样 10 项源码检查通过。用该版本重建了 8 份 PC 共享运行资源，逐字节一致，正式 `index.html` 的外壳集成检查通过。

路径适配后复跑 `npm run style:check`，覆盖 1,042 个维护文件，10 项通过。环境探测、检查入口、来源工具和原生清理的定点回归覆盖默认安装目录、显式相对路径、迁移后的素材根和非 C 盘系统根。

## 公共来源与维护

测试迁移期间的一次检索使用 `Set-Content -Path 'CON'`，将 209 行诊断文本写到根目录。原生 Windows PowerShell 5.1 的文件系统提供程序将该路径误判为缺失。统一清理入口补齐同名普通文件的精确读取后，通过 37 项原生清理契约测试，按单文件清单退出 `CON`，共 24,938 字节。独立复核正式手册、两套场景资料、报告及手机入口等 19 份文件前后逐字节一致。 [命令诊断输出规范](standards/code-style.md#各语言的书写选择) · [最新清理复核](../.build/maintenance/cleanup-verification.json)
<!-- docs-latest: ["../.build/maintenance/cleanup-verification.json"] -->

手机动物导出检查的夹具归 `.build/tests/mobile/animal-export/`，每次运行分配独立子目录。四项检查通过，模拟准备失败后同样释放了临时目录。原生清理退出旧 `.build/mobile-animal-export-tests/`，共 2 份文件、1,102,096 字节。清理前后独立比对的 35 份文件逐字节一致，复跑后旧目录未重新出现。同用途清理复核已由测试目录迁移批次覆盖。 [夹具入口](development/testing.md#检查逐项分类)

PC 与独立手机共用公共来源。逐实体覆盖核验绑定根 `index.html`、正式验收回执和同批两套 PC 资料包。12 月 5 日的独立核验覆盖原版 1,595 个实体、完整 Mod 3,757 个实体。精简回执原随该次正式构建保存，已随其工作产物退出。 [逐实体覆盖计划](plans/comprehensive-catalogue-coverage.md#覆盖依据)

公共库按稳定来源身份维护一份已接受数据，增量导入核对已登记版本。退役日期包的空目录与到期构建缓存已有独立退出记录。[公共来源合同](architecture/data-pipeline.md#公共来源的归并合同) · [退役来源目录清理](review/public-data-reorganization.md#11-月-21-日退役来源目录清理)

PC 与手机目录迁移后，52 份既有回执、预算和性能资料归入各自位置。正式和临时验收通过后，清理了旧根 `outputs/` 的 53 份文件、旧 PC 和手机路径及本批验证临时产物，共 18,906 个文件、175,866,489 字节，再移除空的根目录树。两阶段分别对 139 份保留文件做前后逐字节复核。复跑 PC 浏览器资源生成、PC 定点检查及手机正式产物检查，确认根 `outputs/` 仍不存在。当时 PC、手机输入、H5 和微信的临时目录均为空，清理回执已由手机工具迁移批次覆盖。

此前清理了 `outputs/checks/current/` 的 1 份旧 PC 资料结构验收回执及 2 份 11 月 28 日微信性能回执，共 56,006 字节。该次逐字节复核了 87 份保留文件，执行身份与历史结论留在本页及原验收记录。

此前清理了 `outputs/checks/current/` 的 6 份旧 PC 候选专项结果、3 份手机图鉴旧验收及 5 份退役性能结果，共 390,978 字节。原验收与性能结论留在各自历史记录。当时独立复核确认其他检查结果、正式 PC 入口及 12 份报告、两套资料包和抽查的手机正式文件在清理前后字节一致。

此前覆盖核验通过后，清理了 `outputs/checks/current/` 的旧台账和旧核验回执，共 47,525,076 字节。当时独立复核确认正式入口、12 份报告、两套完整资料包、新覆盖回执及验收回执的字节一致，`.build/pc/tmp/` 保留为空。

此前移除了 `outputs/reports/` 旧目录树与 `outputs/checks/current/` 下的四个空目录，共 8 个空目录。当时独立复核确认正式产物及留存的验收回执字节一致。鱼类定点检查会按需创建它的结果目录。

基准归并的临时验收通过后，清理了 `outputs/checks/current/functional-baseline/` 的 4 个重复文件，共 45,004,918 字节。独立复核确认正式入口、12 份独立报告、两套正式资料包和验收回执清理前后逐字节一致。随后重新生成并核验覆盖台账，旧基准目录仍未出现。

此前 PC 与微信完成新目录下的正式构建和临时验收后，清理了旧目录、旧平铺微信项目和当轮验收暂存，共 41 个目标、10,012 个文件、269,348,097 字节。当时独立核对确认两端分别只留一份 `current/` 正式产物，各自的 `tmp/` 均为空。PC 正式入口、报告、当时的功能基准及微信正式产物的实读内容清理前后逐字节一致。

此前的独立报告归并通过正式验收后，清理了 `outputs/reports/` 中 12 份旧副本（30,717,038 字节）及该批诊断目录。当时的复核确认正式 `index.html`、12 份报告、功能基准与两份场景数据包清理前后逐字节一致，当时的临时目录 `.build/pc/handbook-tmp/` 保留为空。原 `cleanup-verification.json` 由同用途的后续结果覆盖。

手机料理旧图标清理退出了 1,435 个旧命名 PNG，共 575,639 字节。相同内容的现役图标、手机标准资料及两端正式产物前后字节一致。用途明确的空目录继续保留，包括 PC 和微信临时构建入口。

固定目录首批正式验收通过后，退出旧的带日期工作目录和当轮验收临时目录，共 689 个文件、248,331,115 字节。独立核对确认当时仅 `.build/pc/handbook/` 存放正式工作产物，当时的临时目录 `.build/pc/handbook-tmp/` 为空。正式入口、12 份报告、4 份功能基准及 684 份正式工作文件前后逐字节一致。

12 月 5 日较早的 PC 中间文件清理退出了 6 份渲染阶段 JSON 和 104 份语法校验临时脚本，共 138,044,015 字节。当时的正式入口、12 份报告、4 份功能基准及其余 684 份工作文件前后字节一致。两份基准 gzip 的实际解压内容分别等于当时同环境的完整资料包。固定目录首批重建也自动清理了同样数量与字节的中间文件。 [PC 构建与验收入口](development/pc.md#选择正式交付或临时验收)

12 月 5 日的旧数据批次清理退出了已替代的 PC 构建、手机导出工作副本、645 份旧机器结果、4 份已退役文档及 1 棵已退役的空来源目录，共 669 个目标、9,011 个文件、3,624,579,065 字节。正式手册、12 份报告、当时两套完整场景基准及手机结构化资料共 56 份文件前后字节一致。H5、微信、手机资料和图标的 15,940 项路径与文件元数据也已独立核对。原机器回执已由后续同用途结果覆盖。

同日的 PC 资料结构批次清理了 8 个临时验证目标，共 891 个文件、515,886,134 字节。当时的正式入口、12 份报告、完整功能基准及同批场景模型共 19 份文件，前后字节一致。

同日较早的 PC 重建批次通过两场景手机结构化资料输入检查，旧手机导出执行副本退出，共 707 个文件、175,826,743 字节。独立复核通过当时的正式入口、报告、功能基准及手机产物的文件清单。

同日较早一批退出已被替代的 PC 候选与审计执行目录、手机导出副本及旧诊断，共 34 个目标、10,391 个文件、3,850,288,936 字节。当时复核通过 12 份保留执行输入、PC 正式入口、12 份报告和两个压缩功能基准，H5、微信、手机数据及图标目录的逐文件清单一致。同用途回执已由上述批次覆盖。

同日较早一批退出微信旧构建目录、旧登记及当批验证用的临时产物，共 3 个清理目标、79,223 个文件。当时独立复核通过固定微信产物、PC 正式入口、12 份报告及功能基准。同用途回执已由上述批次覆盖。

12 月 4 日按唯一清理入口退出旧网页手机端 10 个专属文件，并清理已完成的临时诊断。分别复核清理时的正式、候选和基准入口及对应报告。 [清理范围](review/pc-handbook-repairs-2026-12-04.md#清理)

## 尚未关闭的工作

| 工作 | 当前边界 | 依据 |
| --- | --- | --- |
| 微信验收边界 | 早一阶段已遍历当时全部路由并核对 Mod 组合产物和规划参数矩阵，性能采样覆盖全 Mod 的 17 个图鉴与 14 个规划入口。当前料理批次已完成两页模拟器定点检查，全入口回归、帧率及全部 Mod／参数组合的交叉操作仍待验证。真机暂搁。 | [手机当前验收入口](#手机当前验收入口) |
| 逐实体覆盖与证据缺口 | 额外用途、部分场景对象出现与钓点入口仍有未知。 | [覆盖清单](plans/comprehensive-catalogue-coverage.md) · [实体详情证据与限制](review/entity-detail-completeness-2026-11-07.md#证据与剩余限制) |
| 手机领域的未知数据 | 完整 Mod 仍有 39 个钓点缺少全部进入条件，29 件工匠物品的机器或其他获取途径待覆盖，部分装备的来源或门槛仍缺证据。暗影人的出现地点尚无已核实记录，部分矿井怪物有区域级证据。 | [现存缺口](review/mobile-catalogue-audit-2026-11-21.md#确认仍有的覆盖缺口) · [怪物图鉴验收](review/mobile-monsters-2026-11-21.md) |
| 料理来源缺口 | 铱奶、超级 Joja 可乐的成品取得渠道缺少证据。卢克球配方的凝胶粉缺少数量。缺少已采集原生图标的反查原料显示占位图。 | [料理规则](architecture/domains/cooking.md) |
| PC UI 规则审查 | 倍率为 1 的含义、舍入口径与选中项字重仍待确认。 | [PC UI 审查](review/ui-standards-2026-11-07.md) |

## 维护入口

- [文档导航](README.md)提供操作和阅读入口。已立项工作的实施细节见[现行计划](plans/README.md#现行计划)，各批实际执行见[验收与审查记录](review/README.md)。
- [文档写入、更新与退出规范](standards/documentation.md)规定证据链接和文档落位。源码、候选产物、正式本地产物、提交和发布分别记录。
