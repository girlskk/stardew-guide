# 独立手机开发与预览

> 类型：操作指南；适用：独立 H5 与微信小程序；状态：现役。

源码遵守[全项目书写规范](../standards/code-style.md)，按[检查指南](testing.md#源码格式与可读性)执行。

先完成[环境与来源准备](setup.md)，所有命令从仓库根执行。手机工程在 `web/mobile/`，核心在 `web/core/`。架构及数据接口见[手机端开发规范](../architecture/mobile-development.md)，已实现和已验证范围见[项目状态](../status.md)。

## 生成数据与启动 H5

```powershell
npm run mobile:data
npm run mobile:build:h5
npm run mobile:preview
```

`mobile:data` 从现役 Python 来源适配生成图鉴标准资料、发布载荷和原生图标，再生成规划输入。图鉴包括料理、怪物及独立通用掉落奖励。资料和图标统一放在 `.build/mobile/inputs/current/`。本次生成的执行副本位于 `inputs/tmp/<批次>/`，数据成功写入并读回后自动清理副本。具体文件见[检查与输出](#检查与输出)。构建不会自动补生成领域资料。

H5 构建包含类型检查和实际文件核对，在 `.build/mobile/h5/tmp/<构建ID>/` 组装页面和资料，通过后替换 `.build/mobile/h5/current/`。`npm run mobile:build:h5:tmp` 保留单独的临时产物，命令会打印其绝对目录。临时构建读回写入 `.build/mobile/h5/validation/mobile-h5-temporary-acceptance.json`，需要回查时用 `node tests/integration/check-mobile-artifacts.cjs --h5-temp-build <构建ID>`。

同一批数据和前端源码同时交付 H5 与微信时，执行 `npm run mobile:build:all`。该命令串行编译 H5 与微信并执行手机质量检查，共用一次首页计数生成和 TypeScript 检查。需要单独构建某端或定点执行 `mobile:check` 时，使用现有独立命令。

浏览器打开 <http://127.0.0.1:4173/>。服务只监听本机，按 `Ctrl+C` 停止。当前是已构建产物的静态预览，无热更新；修改页面、样式或 core 后重跑 H5 构建并刷新。修改数据生产逻辑或来源后，先重新生成数据，再构建需要查看的端。

## 在“我的”选择条件

H5 与微信使用同一手机页面与规则。在“我的”点 Mod 或事件的整行摘要可进入对应选择页，开关即时保存，返回时摘要更新。Mod 以“原版”开头，较长的选择在摘要中用总数收尾。若事件所需 Mod 已关闭，摘要提示原因，并保留事件选择。完整清单在各自选择页查看，事件名称后的“ⓘ”可查看实际影响。图鉴首页通过原版／Mod 标签进入 Mod 选择页，完成后原路返回。职业区在同一张表内选择五项技能的 5 级与 10 级职业，先选 5 级，再选对应分支。

对应路由为`pages/settings/index`、`pages/mods/index`与`pages/events/index`，两项选择页均属主包。H5使用页面返回按钮，微信使用原生返回。列表查询只保留在当前浏览会话中，从详情返回恢复原查询和滚动，退出模块后重新进入或刷新恢复默认。职业、事件、Mod与置顶继续在各端保存。

## 查看种植与植物资料

从图鉴分别进入作物、花、树或灌木。各目录查询仅在当前显示期间使用，新进入模块时重置并回到顶部，详情返回保留当前浏览内容，共用原生实体置顶；年度花卉和作物关联使用唯一作物／种子详情，已收录采集品仍进入原采集品详情。草药不再单列分类或查询，原生草药成员与物品事实仍供已有详情、生产者和原料引用使用。植株与其产物分别查看，通过真实种苗和产物链接往返。植物临时查询按花、树、灌木分别保存于当前页面会话。全局偏好见[状态合同](../architecture/mobile-development.md#列表查询与持久化边界)。

全部规划页、作物、种子和年度花卉从标题右上角齿轮进入同一个「规划设置」页面。肥料、临水和有效估价即时保存，加工方式点击「应用」后保存。返回原入口后按已保存条件计算。列表排序点击图标轮换，当前方式显示在图标旁。成熟时间与农业学家／肥料／临水只读标签同步刷新，只有当前种植规则实际受益时点亮，部分规则生效时另行说明。职业和事件在“我的”编辑，树与灌木详情分别显示对应生长规则。

这些页面随现有数据和双端构建命令生成，无需另启服务。数据身份、原生分类、场景矩阵及普通分包边界见[植物目录与种植设置](../architecture/mobile-development.md#植物目录与种植设置)。

料理搭配和恢复性价比可从「规划」或料理图鉴打开。已有同批图鉴、原版及 Mod 构建输入时，可用 `py -3.12 -B -X utf8 tools/export_mobile.py --recovery-only --scenario-data-root <同批规划输入目录>` 单独更新恢复资料。运行 `node tests/runtime/h5/check-planning.cjs --focus meals` 核对 H5 组内贡献、目标草稿、两种价格依据及三种实际降序。微信可用 `node tests/runtime/wechat/check-planning.cjs ws://127.0.0.1:<端口> --meals` 核对实际分包的成员列、时长、权重和恢复排序。该专项使用页面临时输入，完成后返回原来的模拟器页面。

## 查看花蜜资料

从图鉴「花蜜」进入 `honey/pages/list/index`，读取独立的风味摘要。工匠列表位于 `artisan/pages/list/index`，读取商品摘要并按当前售价排序。通用详情页位于 `artisandetail`。微信构建分别计入原版及完整 Mod 场景的变体记录，合计达到 1,000 条的商品放进各自的普通资料分包，其余商品共用 `artisan-product-shared`。详情页用原生商品 ID 读取对应资料。配方关联和置顶继续使用原生商品或风味身份。 [工匠资料合同](../architecture/mobile-development.md#工匠物品的数据与生产条件)

只更新工匠与花蜜数据适配时执行：

```powershell
py -3.12 -B -X utf8 tools/export_mobile.py --artisan-only
```

该入口要求当前鱼类、作物、采集品标准资料的 `profile/sourceId/gameVersion` 与原生来源一致。它从原生资产重新求值工匠生产规则，建立原料详情关联并输出单份 `artisan.json`。文件用共用身份表和整数索引表示复合身份。构建读取时还原后生成工匠与花蜜摘要及单件详情，按工匠数据合同校验交付。 [工匠数据合同](../architecture/mobile-development.md#工匠物品的数据与生产条件)

蜂蜜成员由原生`Category=-26`与`ContextTags`中的`honey_item`共同决定，不能按名称或ID前缀匹配。实际来源检查由`tests/model/test_mobile_artisan_export.py`覆盖；花蜜与工匠均消费同一已计算售价、恢复和生产条件。当前构建和实际浏览器结果见项目状态。

## 查看设备资料

制作配方标题后的苏珊制作技巧与 SVE 平衡工艺品按钮用于当前详情的局部试算，点击后显示相应材料组合。设备数据的当前结构见[生产设备图鉴合同](../architecture/mobile-development.md#生产设备图鉴)。来源或条件投影更新后需重导该领域并重建对应端。

设备从图鉴“设备”进入，工匠详情的设备名称进入同一页面。只更新设备适配时，可执行 `py -3.12 -B -X utf8 tools/export_mobile.py --devices-only`，显式验证当前工匠资料与同一来源身份，生成 `devices.json` 和设备图标后重新构建。设备为普通 `devices` 分包，H5 按[数据装载规则](#数据装载与校验)读取本次发布的设备资料。定点实际产物检查为 `node tests/runtime/h5/check-devices.cjs`，注册 ID 为 `mobile-devices`，仅使用 iPhone 16 竖屏视口，当前结果见项目状态。

## 查看动物与畜产品

从图鉴分别进入动物和畜产品，两者使用同一`animals.json`，使用独立临时查询，新进入模块时重置并回到顶部，详情返回保留当前浏览内容。动物的产物链接和工匠原料引用进入同一畜产品详情，畜产品的生产动物链接返回对应动物资料。动物购买参考与畜产品四品质售价范围使用不同口径；职业、摩根等加工事件、熊的知识及古物鉴定指南只在“我的”选择。

只更新动物适配时执行 `py -3.12 -B -X utf8 tools/export_mobile.py --animals-only`。该入口要求已有同一 `profile/sourceId/gameVersion` 的工匠标准资料。它生成动物资料及图标，并更新工匠原料的畜产品详情类型。工匠的单件交付资料在后续 H5 和微信构建时重新投影。

页面归普通`animals`分包：`animals/pages/list/index`、`animals/pages/animal/index`、`animals/pages/products/index`、`animals/pages/product/index`。H5 按[数据装载规则](#数据装载与校验)读取本次发布的动物资料，失败可独立重试；微信载荷与实体图像留在该分包。当前资料范围、字段单位与空值见[动物与畜产品合同](../architecture/mobile-development.md#动物与畜产品图鉴)，构建与浏览器实际验证结果以项目状态为准。

实际来源模型检查注册为`mobile-animals-data-model`，直接以同版原生动物、物品和现役工匠事实调用生产者，核对身份、产出关联、条件、真实价格与食用值。实际 H5 专项注册为`mobile-animals`，脚本为`tests/runtime/h5/check-animals.cjs`，使用 iPhone 16 竖屏 393×852，从实际产物读取 `static/data/animals.json`。构建核对当前领域结构，使用压缩承载的资料还要比对解压内容与同批标准 JSON。完整入口见[检查指南](testing.md)。

## 查看料理图鉴

图鉴首页进入“料理”。可按类型、来源、持续效果与具体属性筛选，原料反查支持名称和原生 ID。料理、原料反查及相关料理列表继续向下滑动时自动显示后续条目。根据当前品质或口味读取效果、配方与获取方式。料理图鉴的查询控件下方提供“原料反查”和“料理搭配”。

按[结构化资料定向导出](#结构化资料定向导出)准备同批图鉴和料理输入后，可用 `--cooking-only` 更新料理。H5 与微信共用 `cooking.packed.json`，首页只含计数。来源检查为 `mobile-cooking-data-model`，H5 专项注册为 `mobile-cooking`，包含品质、口味、原料往返、独立 Mod、置顶与失败重试；选择命令见[检查与输出](#检查与输出)。已有同批有效前置结果时，定点运行 `node tests/runtime/h5/check-cooking.cjs` 读取实际 H5 候选。微信启用 CLI 自动化后，用 `node tests/runtime/wechat/check-cooking.cjs ws://127.0.0.1:<端口>` 读取实际模拟器，结果只证明本脚本执行的料理流程。

## 查看怪物图鉴

图鉴首页的“怪物”支持按名称、原生 ID、地点和掉落物查找。列表向下滑动时自动显示后续怪物。怪物详情的“查看通用掉落奖励”打开独立页面，显示当前怪物适用的奖励规则。详情返回会保留已显示条目和当前列表位置，重新进入怪物图鉴时恢复默认筛选。

按[结构化资料定向导出](#结构化资料定向导出)准备同批图鉴和战斗输入后，用 `--monsters-only` 同时导出怪物及通用奖励。列表和怪物详情按需读取 `monsters.packed.json`，通用奖励页单独读取 `monster-rewards.packed.json`；两份标准资料各自保存一套事实，通过来源依赖投影 Mod 选择，不保存两份 profile。来源检查注册为 `mobile-monsters-data-model`，H5 专项注册为 `mobile-monsters`。已有同批有效前置结果时，可直接运行 `node tests/runtime/h5/check-monsters.cjs`。微信开启本机自动化后用 `node tests/runtime/wechat/check-monsters.cjs ws://127.0.0.1:<端口>` 核对实际模拟器内的怪物流程。

## 构建微信小程序

数据已生成后在仓库根运行微信构建。`mobile:build:weapp` 和 `mobile:build:all` 先在 `.build/mobile/weapp/tmp/` 下独立组装，再替换正式产物 `.build/mobile/weapp/current/`，并按[清理合同](../architecture/cleanup-execution.md#独立复核与结果)清除上一份正式产物。打包完成后，在微信开发者工具打开 `current/` 并重新编译。若 Windows 占用该目录，关闭对应项目后重试，或用下文的临时构建继续调试。普通构建使用[微信小程序源配置](../../web/mobile/project.config.json)声明的 AppID。

```powershell
npm run mobile:build:weapp
$wechatProject = (Resolve-Path -LiteralPath '.build/mobile/weapp/current').Path
```

已有开发者工具项目若仍指向迁移前的目录，重新导入 `.build/mobile/weapp/current/`。临时预览可执行 `npm run mobile:build:weapp:tmp`。命令在 `.build/mobile/weapp/tmp/<构建ID>/` 生成独立项目，在开发者工具导入终端 `WeChat project:` 后的绝对路径。

需要在导入前核对某个临时项目时，可将该目录的构建 ID 传给 `node tests/integration/check-mobile-artifacts.cjs --weapp-temp-build <构建ID>`。检查读取对应的真实项目和构建清单，验证页面及分包，有本机微信编译器时也编译 WXSS。结果写入 `.build/mobile/weapp/validation/mobile-weapp-temporary-acceptance.json`。

导入正式或临时产物时，核对 AppID、`compileType: miniprogram` 与 `miniprogramRoot: ./`。生成配置使用源配置中的 `es6: false`、`minified: false`：目标语法转换和压缩已由 Taro 构建完成，开发者工具直接消费已构建文件。构建先读取并校验明确的源配置，再生成目标配置；不读取先前生成文件，不回退 `touristappid`。AppID 必须为 `wx` 加16位十六进制字符，缺失或无效立即失败。若明确使用另一个部署项目，可在当前 PowerShell 会话设置 `WECHAT_APP_ID` 覆盖源 AppID；覆盖值采用相同校验，不保存或恢复旧设置。

使用开发者工具 CLI 自动打开或验证项目时，如果返回“服务端口已关闭”，由使用者在开发者工具的“设置 → 安全设置”中开启“服务端口”后再继续；也可以直接从工具的“导入”入口手动打开构建目录。开发者工具运行、真机运行和产物检查是不同证据，未实际执行的范围保持未验证；结构读回结果只声明自身检查范围，实际微信接入进度见[项目状态](../status.md)。

如果调试会话出现白屏、图标撑满卡片或文字竖排，先核对会话使用的实际项目目录及页面引用。旧的原地重建曾让开发者工具读取不完整文件和过期脚本。正式构建成功后对固定项目重新编译，即可对照新产物。若确认使用完整构建仍出现缓存异常，可按下例刷新该项目的编译缓存。正式项目使用上文的绝对路径，临时项目使用命令打印的绝对路径。`--clean compile` 将范围限定为该项目的编译缓存。

```powershell example
$wechatCli = '<填写本机微信开发者工具的 cli.bat 完整路径>'
& $wechatCli cache --project $wechatProject --clean compile
```

微信实际运行可先用开发者工具 CLI 的 `open --project <微信构建目录>` 打开项目，再用 `auto --project <微信构建目录> --auto-port <本机端口>` 启用自动化，由官方 `miniprogram-automator` 连接。这是可选的本机验收环境，安装及保留用途见[维护清单](../architecture/maintenance-inventory.md#依赖声明与保留条件)；不属于普通构建前置依赖。验收读取真实微信页面、控件、路由和本地保存结果，按实际范围记录 SDK、工具、基础库与模拟设备；模拟器的系统信息不能记作真机结果。微信详情使用原生导航返回，职业使用原生 Picker，与 H5 控件分别验证。核对职业区布局时，读取三个表头和五行实际控件的坐标，确认各列横排并与表头对齐。Taro 页面错误边界可能把渲染异常转成空页面，验收同时读取实际内容和启动日志，不能只以未捕获异常为零判定成功。各专项的最新实际范围与回执统一见[项目状态](../status.md)；某一专项通过不代表其余页面、真机或发布验收通过。

双端构建后，使用 `node tests/runtime/wechat/check-catalogue-icons.cjs ws://127.0.0.1:<端口>` 连接由上文 `$wechatProject` 启动的自动化会话。回执读取正式产物，连接前核对自动化会话与正式项目路径及当前构建匹配。专项核对装备、动物、畜产品和设备的原版及 SVE 样本，在列表和详情分别核对原生尺寸，并将模拟器实际绘制的像素与产物 PNG 比对。结果写入 `mobile-catalogue-icons-wechat.json`。最新执行与范围见[项目状态](../status.md#手机当前验收入口)。

复验微信页面操作时，用 `node tests/runtime/wechat/check-operations.cjs ws://127.0.0.1:<端口> shell` 读取同批模拟器产物。末尾的检查组可选 `shell`、`catalogue-growing`、`catalogue-equipment`、`catalogue-cooking-monsters`、`catalogue-filters` 或 `planning-inputs`。`catalogue-filters` 覆盖 17 类图鉴的首屏条件、结果栏及底部面板，回执为 `mobile-wechat-catalogue-filters-audit.json`。可选的第三个参数是匹配检查名称的正则表达式，定点复验另存回执。规划入口单独用 `node tests/runtime/wechat/check-planning.cjs ws://127.0.0.1:<端口> --audit` 运行，记录各入口的操作结果，单个用例失败后继续检查其余入口。检查会变更模拟器的搜索、筛选和本地偏好，使用验收会话或在复验结束后恢复原偏好。

工匠混合分包的模拟器专项选 `catalogue-equipment '^artisan: wine and juice'`。操作和规划检查连接临时项目时均可追加 `--weapp-temp-build <构建ID>`，回执写入 `.build/mobile/weapp/validation/<构建ID>/`。专项验证分别打开果酒和果汁，以及从共用资料分包打开果酱。实际分包目录、引用边界及全部详情的单件读取由产物检查核对。

首页错版可用 `shell '^wechat-home-layout$'` 定点复验图鉴首行四列、种植规划图标大小与文案横排。规划专题用 `node tests/runtime/wechat/check-planning.cjs ws://127.0.0.1:<端口> --planting` 检查实际导航、结果和设置往返，结果写入 `mobile-wechat-planting-topics.json`。

种植日期页用 `node tests/runtime/h5/check-planning.cjs --focus calendar` 复验 H5，用 `node tests/runtime/wechat/check-planning.cjs ws://127.0.0.1:<端口> --calendar` 复验微信。检查日期控件及同季和跨年结果、地点与其他筛选并排、底部筛选的应用／取消／重置及结果展示。回执分别写入 `mobile-calendar-browser.json` 和 `mobile-wechat-planting-calendar.json`。

规划条件整体调整后，运行 `node tests/runtime/h5/check-planning.cjs` 和上述微信 `--audit` 命令。两端核对各页首屏条件、底部面板及结果展示。微信再运行 `planning-inputs`，核对装备选择、钓点、动物饲养和料理的实际输入及结果。单独复验某个规划入口时，可在微信 `--audit` 后追加匹配入口名称的正则表达式，回执另存为 `mobile-wechat-planning-followup-audit.json`。页面上的取消、重置和应用均按[规划交互规范](../standards/mobile-ui.md)验收。

微信模拟器性能对照执行 `node tests/runtime/wechat/check-performance.cjs ws://127.0.0.1:<端口> baseline`，对应新产物使用 `after`。两个阶段保持相同的开发者工具、模拟机型和查询负载。单独复验装备滚动续显和详情返回时使用 `continuation`。回执分别记录自动化宿主到可查询卡片或查询结果的墙钟时间，以及当前模拟器提供的原生路由和首次渲染标记。墙钟时间包含自动化通信和轮询，原生首次渲染可能对应页面加载状态。两类采样用于同环境前后比较。真机和网络性能需单独实测。

全 Mod 下批量测图鉴或规划页时，使用 `node tests/runtime/wechat/check-route-performance.cjs ws://127.0.0.1:<端口> catalogues sweep`，规划页将 `catalogues` 换成 `planning`，重建后用 `after-sweep` 遍历。重复对照使用 `baseline` 和 `after`，追加相同的入口 ID 正则和次数，例如 `'^(seeds|crops)$' 3`。脚本从各页实际可查询的内容计时，分别记录进入、搜索、清空、筛选和首次计算所需的墙钟时间。滚动通过原生 250 ms 指令和视口位置采样核对，数据用于观察滚动有没有到达目标，显示帧率需另测。对新增续显的图鉴使用 `after-continuation` 与指定入口 ID，检查追加、详情和返回位置。运行前在模拟器开启全部九个 Mod，连续采样期间保持构建、模拟配置和操作顺序一致。最新实测范围和结果见[项目状态](../status.md#手机当前验收入口)。

双端 Mod 组合用 `node tests/integration/check-mobile-mod-matrix.cjs` 核对构建内的完整组合计数和领域数据。微信计算参数用 `node tests/integration/check-mobile-wechat-planning-parameters.cjs` 读回具体分包载荷并调用共享规则。两项读取当前产物，覆盖范围见对应回执，页面操作另行通过模拟器执行。

钓点 Mod 参算范围和料理时长边界可用 `node tests/runtime/h5/check-planning.cjs --focus boundaries` 复验实际 H5。微信执行 `tests/runtime/wechat/check-operations.cjs` 的 `planning-inputs` 对应检查，按当次实际执行的操作写入回执。

## 检查与输出

规划首页将种植规划、果树与灌木和换季保肥放在「种植」。作物加工路线、畜产品加工路线、蜂房花蜜和木桶陈酿放在「加工」。「水域」提供钓点收益、熏鱼比较、鱼塘赚钱和鱼塘得材料。「饲养与搭配」提供动物饲养、料理搭配、恢复性价比和装备比较。打开「种植规划」时默认从春季 1 日算到夏季 28 日。可直接改播种季、日期和截止季。夏播选夏季时算到当季夏 28 日，可以查看当季收益。选秋季时算到同年秋 28 日，选春季时算到次年春 28 日。点击总数后的排序图标在加工增值、售价和日均收益之间轮换，同行最右侧切换卡片与比较表。表格按列显示首次收获、采用方式和日均收益，卡片中可展开相同信息。「我的」提供共用估价、运气、职业和事件输入。季节、日期、鱼群等任务参数在对应页面调整。种植的加工设备、肥料与临水从标题右侧齿轮进入共用设置页，直卖始终参与。作物加工页的齿轮编辑本页允许的路线。现役入口和交互参见[产品范围](../product.md)及[手机交互规范](../standards/mobile-ui.md)。

普通手机数据导出在同批原版和完整 Mod 环境中生产图鉴资料与规划所需结构化事实。作物模型、鱼类资料、料理及战斗事实使用共用生产逻辑，PC 报告和页面装配由 PC 构建执行。已有同批结构化输入时可指定 `--scenario-data-root`，仅更新规划时使用下方的 `--planning-only`。每个规划领域的 H5 与微信消费同一份 gzip 载荷；H5 使用[本次发布的数据目录](#数据装载与校验)，微信按[规划载荷登记](../../web/mobile/planning-data.json)从普通分包装载。

### 结构化资料定向导出

定向导出复用已有的同批标准资料、结构化输入和原生来源。标准资料位于 `.build/mobile/inputs/current/data/`，`--scenario-data-root` 指向同时含 `vanilla/work/` 与 `modded/work/` 的场景事实根。定向规划读取该根并向手机独占的临时执行目录写中间投影。料理、怪物和全套规划的导出还要求公共图标清单。每次选择一个 `--*-only` 开关。

复用场景事实时，在写入现役手机资料或图标前核对两种场景的 `results.json`、所选导出消费的事实文件及可用的场景和来源标识。定向导出以当前 `catalogue.json` 为来源基准，全量复用以本次配置的公共来源为基准。来源不一致或所需事实缺失时拒绝导出。`capturedAt` 标识来源采集时间。具体读取由[手机导出入口](../../tools/export_mobile.py)维护。

| 开关 | 已有标准资料与结构化输入 | 更新范围 |
| --- | --- | --- |
| `--cooking-only` | 当前 `catalogue`、`crops`、`animals`、`forage`、`artisan`、`plants`、`devices` 标准 JSON，以及两种场景的 `cooking-data.json`；料理来源还与同场景图鉴核对来源 ID 和游戏版本 | 料理标准资料、压缩载荷与料理／原料图标 |
| `--monsters-only` | 上述标准 JSON，再加当前 `equipment.json`、`cooking.json`；共同前置核对两种场景，怪物适配实际读取 `modded/work/combat-data.json` 和现役地区刷新证据 | 怪物与通用奖励两份标准资料及压缩载荷、怪物图标 |
| `--planning-only` | 同批图鉴标准资料和结构化构建输入；各领域适配器读取相应场景的作物、鱼类、加工、动物、料理与战斗事实 | 登记的八组规划标准资料与压缩载荷，包含共用的规划设置目录 |
| `--recovery-only` | 当前 `catalogue`、`cooking`、`animals`、`crops`、`plants`、`forage`、`artisan` 标准 JSON，两种场景的 `cooking-data.json`，以及现役料理和商店来源 | 恢复性价比标准资料与压缩载荷 |

先把 `$mobileBuildRoot` 设为上述已有构建根。

```powershell example
$mobileBuildRoot = '<填写已有的同批构建根目录>'
```

在同一 PowerShell 会话中按改动选一条定向命令。完成导出后，重建受影响的 H5／微信端再验收。

```powershell current
py -3.12 -B -X utf8 tools/export_mobile.py --cooking-only --scenario-data-root $mobileBuildRoot
py -3.12 -B -X utf8 tools/export_mobile.py --monsters-only --scenario-data-root $mobileBuildRoot
py -3.12 -B -X utf8 tools/export_mobile.py --planning-only --scenario-data-root $mobileBuildRoot
py -3.12 -B -X utf8 tools/export_mobile.py --recovery-only --scenario-data-root $mobileBuildRoot
```

### 选择检查

正式 H5 规划入口专项为 `mobile-planning`，从实际构建的「规划」导航进入十五个页面。逐页核对主搜索、结果数和排序的对齐、卡片／比较表切换、可比较列、表格无明细展开和共享齿轮。另核对成熟木本年净利润与全年收获次数、换季保肥筛选及季节标签、蜂房日均和额外陈酿增值，覆盖设备跨页生效、同季截止、跨年窗口、来源筛选、金币取整、晾晒条件、鱼塘来源多选、材料目标搜索与按鱼塘／材料分组，以及熏鱼标签。微信实际产品通过开发者工具的本机自动化接口连接后运行 `tests/runtime/wechat/check-planning.cjs`，核对实际机型、页面状态、返回、搜索位置、显示切换、统一设置和取消／应用。定点检查的适用选项以该脚本为准。 鱼塘可使用 `--ponds` 定点复验鱼塘赚钱与得材料两页，以及原版、单独启用「剑与魔法」和完整 Mod 时的目标材料。

| 命令 | 前置条件与作用 |
| --- | --- |
| `npm run mobile:typecheck` | 当前数据已生成。使用与双端构建相同的 TypeScript 7 编译器执行严格类型检查。 |
| `npm run mobile:check` | 当前数据已生成；运行类型、ESLint、格式，以及 Web 规则、手机状态与偏好、实际资料契约测试 |
| `py -3.12 -B -X utf8 tools/checks/run_checks.py --mode mobile --list` | 只读查看当前注册检查和前置依赖，不构建、不运行检查、不写回执 |
| `py -3.12 -B -X utf8 tools/checks/run_checks.py --mode mobile` | 当前数据和 H5／微信两端均已重建；检查数据、代码质量、双端产物及 H5 浏览器流程，不启动微信模拟器 |

按改动选择相应的 H5 专项。料理与怪物分别带上各自来源检查，规划带上种植与水域模型检查，三项均包含质量和双端产物前置检查。

```powershell current
py -3.12 -B -X utf8 tools/checks/run_checks.py --mode mobile --only mobile-cooking
py -3.12 -B -X utf8 tools/checks/run_checks.py --mode mobile --only mobile-monsters
py -3.12 -B -X utf8 tools/checks/run_checks.py --mode mobile --only mobile-planning
```

完整检查自行启动临时 HTTP 服务。Playwright 默认读取仓库的 `node_modules/playwright`，可用 `--playwright` 指定。Chrome 依次使用 `--chrome`、`CHROME_PATH` 和 Windows 的系统或用户安装目录。直接运行浏览器检查时也可设置 `CHROME_PATH`。统一检查中的手机模式不读取无关 PC 候选，也不能用 H5 检查代替微信运行。

通用列表 UI 定点检查注册为 `mobile-list-ui`，脚本为 `tests/runtime/h5/check-list-ui.cjs`，读取同批真实 H5 并输出 `mobile-list-ui-browser.json`。使用 iPhone 16 竖屏 393 × 852，覆盖 17 个分类入口的首屏条件、次级筛选及结果栏，检查整卡各区域打开相同实体且只导航一次、置顶不导航、触摸高度和横向溢出。逐类验证详情返回保留查询和滚动，图鉴重进与刷新恢复默认，并核对 Mod 徽标跟随名称、季节标签、全局偏好和里维拉售价标签。通过 `--mode mobile --only mobile-list-ui` 选择，已有同批有效前置结果时可直接运行 `node tests/runtime/h5/check-list-ui.cjs`。

共享设置与列表呈现的实际 H5 专项注册为 `mobile-settings-presentation`，定点命令为 `node tests/runtime/h5/check-settings-presentation.cjs`，读取同批 H5 并输出 `mobile-settings-presentation-browser.json`。它按 iPhone 16 竖屏 393×852 验证首页 Mod 标签、两个入口的原路返回、“我的”的空选／多选／全选摘要、缺少所需 Mod 的提示、事件说明、职业共用列头及合法分支保存恢复，也覆盖共用星标的实际触摸区、置顶和既有列表的价格口径。微信定点运行范围见项目状态。[最新设置与列表专项](../../.build/mobile/h5/validation/mobile-settings-presentation-browser.json)
<!-- docs-latest: ["../../.build/mobile/h5/validation/mobile-settings-presentation-browser.json"] -->

鱼类详情的定向实际产物验收已注册为`mobile-fish-detail`，覆盖核心捕获属性、非魔法季节并集、地点展开／收起、横向原生地点卡、通用／特殊完整规则、只读职业明暗状态与四品质售价／恢复、共享原生图标、Mod范围、钓点返回与窄屏；可通过统一入口的`--only mobile-fish-detail`连同必要前置检查执行，报告为`mobile-fish-detail-browser.json`。同批前置检查已经通过且未受影响时，可直接运行`node tests/runtime/h5/check-fish-detail.cjs`定点复验，不重跑整套H5或将其记作完整手机验收。共用品质呈现或资源变化影响其他消费者时，另用`node tests/runtime/h5/check-app.cjs --only-crops true`验证现役作物消费者，输出独立`mobile-crops-browser.json`。

鱼类列表的分批与完整查询使用 `node tests/runtime/h5/check-app.cjs --only-fish true`，核对 Mod 投影、首批、搜索与排序、滚动续显及从后续条目返回，写入 `mobile-fish-list-browser.json`。

采集品实际产物验收注册为`mobile-forage`，覆盖列表查询、所选Mod投影、置顶与返回、真实露水浆果详情、熊的知识与职业状态、失败重试和窄屏；定点命令为`node tests/runtime/h5/check-forage.cjs`，结果写入`mobile-forage-browser.json`。检验首批、完整 Mod 名单和详情返回位置时，实际运行可用 `--output .build/mobile/h5/validation/mobile-forage-continuation-browser.json` 记录该批结果。

独立种子列表及共用详情的实际产物验收注册为`mobile-seeds`。执行`node tests/runtime/h5/check-seeds.cjs`写入`mobile-seeds-browser.json`，覆盖目录、查询、共享详情、置顶、职业、Mod、刷新后的默认查询与全局偏好恢复、失败重试与窄屏。续载专项使用`node tests/runtime/h5/check-seeds.cjs --focus continuation`，输出`mobile-seeds-continuation-browser.json`，核对真实成员、搜索筛选排序及全 Mod 下分批加载和详情返回。种子详情／报价专项有独立回执。种子页面与作物共用`crops.json`和crop普通分包。

对当前 iPhone 16 H5 产物使用 `node tests/runtime/h5/check-seeds.cjs --focus acquisition`，可定点验证种子购买、兑换、掉落、种子点与花获取途径筛选。采集地点名称与不同生成区域使用 `node tests/runtime/h5/check-forage.cjs --focus locations` 验证。同用途焦点回执只记录本次执行的场景。

植物目录与种植设置的实际产物检查注册为`mobile-plants`。执行`node tests/runtime/h5/check-plants.cjs`写入`mobile-plants-browser.json`，覆盖花、树、灌木、草药独立入口退出、真实原生关联、独立查询、种植设置与生效标签、偏好恢复、失败重试及窄屏。续载专项使用`node tests/runtime/h5/check-plants.cjs --focus continuation`，输出`mobile-plants-continuation-browser.json`，核对花的全 Mod 成员、筛选和排序，以及树的全 Mod 分批加载和详情返回。保留的草药原生成员由植物模型检查核对。实际完成状态见项目状态。

仅复核种植设置时可加 `--focus planting`，以 iPhone 16 竖屏验证稻的原生生长场景、十种土壤选项、种子及作物详情和年度花卉的加成显示。

装备实际产物验收注册为`mobile-equipment`；定点执行`node tests/runtime/h5/check-equipment.cjs`，结果写入`mobile-equipment-browser.json`。按iPhone 16的393×852验证全部首位与卡片分类、列表／详情参考评分一致、基础数值与价格顺序、已证获取条件及高音屠斧剧情、Mod、qualified原生ID置顶、全局偏好的冷启动恢复、返回与窄屏及装备资料失败隔离；不把基础装备查询扩张为最终角色伤害模拟。仅增补来源且UI与评分已通过时，可加无值开关`--acquisition-only`定点读回讨伐、掉落、重新混合宝箱、谜之盒及剧情，结果覆盖同用途文件并明确有限scope，不把此前完整场景套为本次执行。手机导出将现役战斗掉落与讨伐奖励按各自原生规则／范围和装备ID投影为渠道，剧情补充读取明确声明的作者事件ID及翻译，不改PC装备生产者。

装备列表续显使用同批完整资料验证。H5 专项检查首批卡片上限、完整结果数、滚动追加、全数据搜索和详情返回位置。需要检查完整结果身份时，先滚动载入后续卡片。微信同样以当前产物核对首批、续显与返回，单列结果计时记录模拟器及 Mod 范围。

饰品实际产物验收注册为`mobile-trinkets`；定点执行`node tests/runtime/h5/check-trinkets.cjs`，结果写入`mobile-trinkets-browser.json`。验证独立入口、完整重铸表和概率口径、鹦鹉等级效果与领取例外、真实来源及英语、共享详情／置顶、独立查询、当前偏好保存、窄屏及加载重试。饰品列表和装备分类消费同一`equipment.json`与唯一装备详情，沿用已有equipment普通分包，不生成重复饰品数据或独立加载器。

仅验收本批阅读调整时，`check-mobile-trinkets.cjs`与`check-mobile-plants.cjs`可各用`--focus readability`。前者检查精简的获取说明、重铸结果、使用机制及Mod钥饰，后者检查临水选项、来源标签和五种共用品质详情的窄屏布局。回执记录跳过的组。

工匠实际产物验收注册为 `mobile-artisan`，定点命令为 `node tests/runtime/h5/check-artisan.cjs`，结果写入 `mobile-artisan-browser.json`。专项从正式 H5 核对摘要请求、果酒与果干各自的首个详情请求、原料与品质、每批数量／辅料／时间、事件与职业、独立 Mod 依赖、详情往返、偏好、未知输入、失败重试及窄屏。对应来源模型为 `tests/model/test_mobile_artisan_export.py`。

工匠列表首批、完整名单、来源及价格排序可通过 `node tests/runtime/h5/check-artisan.cjs --focus continuation --output .build/mobile/h5/validation/mobile-artisan-continuation-browser.json` 定点复验。

花蜜图鉴体量、筛选和详情回退用 `node tests/runtime/h5/check-honey.cjs` 核对重建后的 H5。逐季检查花蜜是否匹配对应蜜源花的生长季节。全 Mod 检查先读取完整总数，再滚动显示后续卡片，核对置顶共享首批额度、详情返回恢复批次和位置、搜索及清除回到首批。结果写入 `mobile-honey-browser.json`。

工匠偏好定点复验需要读取当前 H5 发布的完整通过回执。回执缺失或属于另一构建时，先执行上面的完整工匠检查，生成同批 `.build/mobile/h5/validation/mobile-artisan-browser.json`。再用 `node tests/runtime/h5/check-artisan.cjs --focus preferences --resume .build/mobile/h5/validation/mobile-artisan-browser.json` 复测偏好写入、置顶与临时查询。脚本核对产物和资料身份，按浏览器实际读回记录偏好版本，并保留其余检查的原执行身份。

种子参考页面与作物链路同属`--only-crops true`范围；只定位种子资料、报价、收获作物链接与往返流程时，可用`node tests/runtime/h5/check-app.cjs --only-seeds true`，结果为`mobile-seed-browser.json`。同批已完成较大范围检查后，只按真实失败影响复验，不把专项结果标为完整手机验收。

### 数据装载与校验

[资料交付登记](../../web/mobile/datasets.json)统一声明每份资料是否包含原版／Mod profiles，以及 H5 和微信使用标准 JSON 还是压缩载荷。构建输入预检、资源复制、运行时加载和统一检查读取同一登记。各领域标准资料用于导出、关联和构建核验，字段和引用关系按[现役数据合同](../architecture/data-pipeline.md#从来源到产品)校验。

H5 通过[共用加载器](../../web/mobile/src/platform/delivered-data.ts)按需请求 `static/data/<资料文件>`，文件名及 `.json`／`.packed.json` 后缀取自交付登记。浏览器读取时要求重新验证静态资料缓存。构建同时生成页面和资料，部署时一起替换。H5 根目录的 `data-release.json` 仅供验收识别构建批次。微信读取构建随附的主包或普通分包资料，页面归属见 [app.config.ts](../../web/mobile/src/app.config.ts)。鱼类两端使用同一份 `catalogue.packed.json`。微信构建将其编入主包 `fish-catalogue.js`，由鱼类、钓点及熏鱼页面共用的加载器按需导入。微信失败时调试日志保留底层错误，页面仍可重试。各领域加载失败可以独立重试，共用品质与指标图标位于 `static/assets/ui/detail/`。

构建准备阶段由[资料准备入口](../../tools/mobile/prepare-data.ts)对全部登记资料执行完整领域校验，并将压缩内容与同批标准资料核对。运行时对压缩载荷执行承载格式和长度检查，解压解析后检查资料对象和必要的 profile 结构，使用已由本批构建验证的资料。具体边界见[手机压缩资料合同](../architecture/mobile-development.md#手机压缩资料合同)。`node tests/integration/check-mobile-artifacts.cjs` 使用 `node:zlib` 核验实际交付载荷的 gzip CRC32，并将解码后的内容与同批标准 JSON 完整比较。

产物检查分别核对主包和分包大小与依赖方向，不以压缩体积代替包体读回。只修改检查脚本后按影响定点复验，不重复已通过且未受影响的数据和产物检查；质量复验结果写入 `mobile-quality.json`。

共享解码器或资料读取变更后，可用 `node tests/runtime/h5/check-packed-loaders.cjs` 核对正式 H5 的发布路径、延迟请求、实际渲染和失败恢复。回执写入 `mobile-trusted-payloads-h5.json`，覆盖鱼类、独立的花蜜与工匠摘要、料理、怪物、怪物奖励和八类规划资料。 [实际 H5 检查](../../tests/runtime/h5/check-packed-loaders.cjs)

`node tests/integration/check-mobile-artifacts.cjs` 在本机安装了微信开发者工具样式编译器时，使用其 `wcsc.exe` 编译产物中的应用、页面样式和导入文件。安装位置不同时用 `STARDEW_WXSS_COMPILER` 指定编译器路径。机器结果的 `wechatStyles` 单列编译状态，缺少编译器时记为 `not-checked`。`wechatProcessingStyles` 核对两张加工表的布局样式，`wechatPlantingStyles` 从应用和页面 WXSS 入口逐页核对日期、筛选与专题控件的布局规则。页面渲染和交互由微信模拟器另外验收。

同一产物检查在缺少全局 `Intl` 的 Node 环境中加载微信的实际脚本，验证种植与料理页面能完成注册。`wechatPageRegistrationWithoutIntl` 列出已注册路由，`wechatHomeStyles` 核对图鉴与规划脚本使用的共同样式导出和 app/page WXSS 可达样式。微信开发者工具检查实际页面和控件，真机调试确认该设备上的加载、显示与排序。

首页分类数量由[手机图鉴计数](../../web/mobile/src/features/catalogue/precompute-counts.ts)对已验证领域资料调用实际来源投影和默认列表查询，开放范围来自手机图鉴分类定义。构建准备输出 `.build/mobile/inputs/current/data/catalogue-counts.json`。`tools/mobile.mjs build` 和 `check` 在类型检查前自动生成计数，正常更新仍需先生成领域资料。计数随 H5 首页与微信主包编译，覆盖现役全部 Mod 组合。`mobile-catalogue-counts` 注册检查读取真实 H5，按 iPhone 16 竖屏 393×852 核对冷启动、各 Mod 数量、真实列表往返及领域失败隔离，结果为 `mobile-catalogue-counts-browser.json`。定点执行`node tests/runtime/h5/check-catalogue-counts.cjs --focus continuation`，核对全 Mod 首页计数和种子、作物续载后的实际名单数量，结果为`mobile-catalogue-counts-continuation-browser.json`。

手机图鉴分类图标的构建入口读取仓库根下 `data_sources/icons/manifest.json`，将图标写入两端的 `static/assets/ui/catalogue/`。微信随主包提供图标。首页无需先进入各分类，也不为图标预装载领域数据。只改分类图标或导航呈现时不必重导全部游戏资料，重建对应端即可；更新图标证据先按来源工具核实原生ID及矩形。定点实际产物检查为`node tests/runtime/h5/check-catalogue-icons.cjs`，注册ID`mobile-catalogue-icons`，结果为`mobile-catalogue-icons-browser.json`，核对双端资源和六个指定代表图标的身份，并以iPhone 16竖屏393×852检查H5冷启动全分类图标、按需装载、模块往返与失败、Mod切换和四列布局。

| 位置 | 内容 |
| --- | --- |
| `.build/mobile/inputs/current/data/catalogue.json`、`catalogue.packed.json` | 当前原版和 Mod 的鱼类、钓点标准事实与两端发布载荷 |
| `.build/mobile/inputs/current/data/catalogue-counts.json` | 构建生成的首页分类数量，覆盖所选Mod组合；随首页提供 |
| `.build/mobile/inputs/current/data/crops.json` | 独立作物事实、种子关系、品质与用途 |
| `.build/mobile/inputs/current/data/plants.json` | 花／草药成员、年度种植摘要、木本生长与产物关系；已有实体链接共用详情 |
| `.build/mobile/inputs/current/data/forage.json` | 独立采集品事实、出现来源、品质、增益与用途 |
| `.build/mobile/inputs/current/data/equipment.json` | H5 与核验使用的装备标准资料，包含基础属性、获取、效果及原生数值参考 |
| `.build/mobile/inputs/current/data/equipment.packed.json` | 微信装备分包使用的 gzip-base64 载荷，解码后与同批标准资料逐内容比较 |
| `.build/mobile/inputs/current/data/artisan.json` | 供构建和检查使用的单份工匠标准资料，包含两种场景及共用复合身份表。读取后还原分支、生产情况和变体所用的复合身份 |
| `.build/mobile/inputs/current/data/artisan-index.packed.json`、`honey-index.packed.json` | 当前工匠商品与花蜜风味各自的列表摘要 |
| `.build/mobile/inputs/current/data/artisan-detail/`、`honey-detail/` | 按原生商品 ID 生成的单件详情，文件名使用原生 ID 的 Base64URL 编码 |
| `.build/mobile/inputs/current/data/devices.json` | 生产设备、制作／获取与建造、运行及工匠关联事实 |
| `.build/mobile/inputs/current/data/animals.json` | 动物与畜产品同源事实、产出条件、事件变体、预计算品质售价与食用值 |
| `.build/mobile/inputs/current/data/cooking.json`、`cooking.packed.json` | 料理及原料反查的核验资料与两端发布载荷 |
| `.build/mobile/inputs/current/data/monsters.json`、`monsters.packed.json` | 单一来源事实与依赖投影的怪物资料；列表及怪物详情消费压缩载荷 |
| `.build/mobile/inputs/current/data/monster-rewards.json`、`monster-rewards.packed.json` | 独立通用奖励规则；进入奖励详情时装载，不并入怪物列表载荷 |
| `.build/mobile/inputs/current/data/<规划名称>.json`、`<规划名称>.packed.json` | 下表登记的规划标准资料与 gzip-base64 发布载荷；两端消费同一压缩内容 |
| `.build/mobile/inputs/current/assets/` | 导出的真实图标 |
| `.build/mobile/inputs/tmp/<批次>/` | 领域资料执行副本，成功后退出本批 |
| `.build/mobile/h5/current/` | H5 静态产物 |
| `.build/mobile/h5/tmp/<构建ID>/` | H5 组装目录或独立的临时产物 |
| `.build/mobile/weapp/current/` | 固定的正式微信产物及导入配置，`weapp-build.json` 记录构建 ID |
| `.build/mobile/weapp/tmp/<构建ID>/` | 正式构建的组装目录，或临时命令交付的独立微信项目 |
| `.build/mobile/validation/` | 双端产物、手机质量和 Mod 组合等共用回执 |
| `.build/mobile/h5/validation/`、`.build/mobile/weapp/validation/` | 分端浏览器、模拟器、临时项目和正式替换的回执，均在交付目录之外 |

规划名称与微信分包以 [planning-data.json](../../web/mobile/planning-data.json) 为唯一登记，双端承载格式和 `profiles` 要求由 [datasets.json](../../web/mobile/datasets.json) 声明。H5 路径遵守上述[数据装载规则](#数据装载与校验)。增加或改名时同批更新相关登记、导出、真实消费者与检查。

| 规划名称 | 微信普通分包 | 使用入口 |
| --- | --- | --- |
| `planting-planning` | `planting` | 种植规划、果树与灌木、换季保肥、蜂房花蜜、木桶陈酿 |
| `planning-settings` | `planting` | 共用规划设置的加工方式目录 |
| `waters-planning` | `waters` | 钓点收益、熏鱼比较、鱼塘赚钱、鱼塘得材料 |
| `processing-planning` | `processingplan` | 作物加工路线、畜产品加工路线 |
| `livestock-planning` | `livestock` | 动物饲养 |
| `meals-planning` | `meals` | 料理搭配 |
| `recovery-planning` | `meals` | 恢复性价比 |
| `equipment-comparison` | `equipment` | 装备比较 |

依赖在根 `package.json` 和唯一 `package-lock.json` 锁定，手机子目录的 `package.json` 声明工程身份。依赖升级单独验证，普通构建按锁定版本运行。TypeScript 命令行和 ESLint 使用的 API 见[代码书写工具](setup.md#代码书写工具)。`node tools/mobile.mjs versions` 将当前 Node 版本和根依赖声明写入 `.build/mobile/validation/mobile-toolchain.json`。
