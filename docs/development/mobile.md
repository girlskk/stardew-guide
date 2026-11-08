# 独立手机开发与预览

> 类型：操作指南；适用：独立 H5 与微信小程序；状态：现役。

先完成[环境与来源准备](setup.md)，所有命令从仓库根执行。手机工程在 `web/mobile/`，核心在 `web/core/`。架构及数据接口见[手机端开发规范](../architecture/mobile-development.md)，已实现和已验证范围见[项目状态](../status.md)。

## 生成数据与启动 H5

```powershell
npm.cmd run mobile:data
npm.cmd run mobile:build:h5
npm.cmd run mobile:preview
```

`mobile:data` 从现役 Python 来源适配分别生成鱼类、作物、植物分类、采集品、装备、工匠、生产设备及动物／畜产品 JSON 与原生图标；构建不会自动补生成数据。H5 构建包含独立类型检查，读取当前数据，产物在 `.build/mobile/h5/`。

浏览器打开 <http://127.0.0.1:4173/>。服务只监听本机，按 `Ctrl+C` 停止。当前是已构建产物的静态预览，无热更新；修改页面、样式或 core 后重跑 H5 构建并刷新。修改数据生产逻辑或来源后，先重新生成数据，再构建需要查看的端。

## 在“我的”选择条件

H5与微信使用同一手机页面与规则。“我的”按Mod、事件、职业排列，职业名称与5／10级选择框横向展示。点击“Mod”或“事件”的整组标签进入对应选择页，开关即时保存，返回后外层只显示已选内容。Mod始终显示“原版”及当前已选缩写；非全选时显示“＋”，全选后隐藏加号，仍可点击标签修改。图鉴首页提供同一Mod标签入口，无额外标题，从首页进入后原路返回。事件未选时显示简短空状态，全部事件选中时同样隐藏加号。事件选择页只显示名称、说明图标和开关，点击名称后的“ⓘ”查看真实影响及所属Mod说明；查看说明不改变选择。关闭Mod保留事件选择，是否生效仍由原有条件判断。

对应路由为`pages/settings/index`、`pages/mods/index`与`pages/events/index`，两项选择页均属主包；H5使用页面返回按钮，微信使用原生返回。“本地偏好”和“资料说明”介绍区域已移除，当前合法职业、事件、Mod、查询与置顶继续在各端保存。

## 查看种植与植物资料

从图鉴分别进入作物、花、树或灌木。各目录独立保存查询与返回位置，共用原生实体置顶；年度花卉和作物关联使用唯一作物／种子详情，已收录采集品仍进入原采集品详情。草药不再单列分类或查询，原生草药成员与物品事实仍供已有详情、生产者和原料引用使用。植株与其产物分别查看，通过真实种苗和产物链接往返。当前偏好采用schema14／v14，植物只保存花、树、灌木三个查询，旧版选择不迁移。

作物、种子及相关年度种植列表的“种植设置”独立于“更多筛选”展开，肥料与临水选择即时保存；清空搜索和筛选保留种植设置。成熟时间与农业学家／肥料／临水只读标签同步刷新，只有当前种植规则实际受益时点亮，部分规则生效时另行说明。职业和事件仍仅在“我的”编辑；树与灌木详情分别显示自身生长规则，不套用年度作物加速。

这些页面随现有数据和双端构建命令生成，无需另启服务。数据身份、原生分类、场景矩阵及普通分包边界见[植物目录与种植设置](../architecture/mobile-development.md#植物目录与种植设置)。

## 查看花蜜资料

从图鉴“花蜜”进入独立风味列表。页面位于现有`artisan`普通分包的`artisan/pages/honey-list/index`与`artisan/pages/honey/index`，共用工匠载荷、图像、加载与失败重试，没有独立花蜜JSON或重复资产。列表与详情保留设备、蜜源／原料及工匠物品的原生关联；风味置顶与工匠商品置顶分别使用各自身份，花蜜查询不覆盖工匠查询。当前偏好采用schema14／v14，旧版选择不迁移，当前版合法选择正常保存。

只更新工匠与花蜜数据适配时执行：

```powershell
py -3.12 -B -X utf8 tools/export_mobile.py --artisan-only
```

该入口要求当前鱼类、作物、采集品标准资料的`profile/sourceId/gameVersion`与声明原生来源一致；从原生资产重新求值工匠生产者，并使用同源资料建立原料详情关联，不是直接修补生成JSON。输出`artisan.json`标准schema2与`artisan.packed.json`编码外壳schema1；后者继续作为两端唯一交付承载，解压后的标准数据按schema2严格解析。随后重建需要使用的端。

蜂蜜成员由原生`Category=-26`与`ContextTags`中的`honey_item`共同决定，不能按名称或ID前缀匹配。实际来源检查由`tests/model/test_mobile_artisan_export.py`覆盖；花蜜与工匠均消费同一已计算售价、恢复和生产条件。具体字段、范围和保存合同见[工匠与花蜜资料](../architecture/mobile-development.md#工匠物品的数据与生产条件)，当前构建和实际浏览器结果见项目状态。

## 查看设备资料

设备从图鉴“设备”进入，工匠详情的设备名称进入同一页面。只更新设备适配时，可执行 `py -3.12 -B -X utf8 tools/export_mobile.py --devices-only`，显式验证当前工匠资料与同一来源身份，生成 `devices.json` 和设备图标后重新构建。设备为普通 `devices` 分包，H5 按需请求 `static/data/devices.json`。定点实际产物检查为 `node tests/browser/check-mobile-devices.cjs`，注册 ID 为 `mobile-devices`，仅使用 iPhone 16 竖屏视口，当前结果见项目状态。

## 查看动物与畜产品

从图鉴分别进入动物和畜产品，两者使用同一`animals.json`，独立保存查询与返回位置。动物的产物链接和工匠原料引用进入同一畜产品详情，畜产品的生产动物链接返回对应动物资料。动物购买参考与畜产品四品质售价范围使用不同口径；职业、摩根等加工事件、熊的知识及古物鉴定指南只在“我的”选择。

只更新动物适配时执行`py -3.12 -B -X utf8 tools/export_mobile.py --animals-only`，该入口要求已存在同一`profile/sourceId/gameVersion`的当前工匠标准资料。它生成动物资料及图标，并更新工匠原料的畜产品详情类型元数据和压缩承载；保留现有工匠计算值及工匠所属图片路径或null，不将动物分包图标写入工匠引用。随后按需要重新构建H5与微信。

页面归普通`animals`分包：`animals/pages/list/index`、`animals/pages/animal/index`、`animals/pages/products/index`、`animals/pages/product/index`。H5按需读取`static/data/animals.json`，失败可独立重试；微信载荷与实体图像留在该分包。当前资料范围、字段单位与空值见[动物与畜产品合同](../architecture/mobile-development.md#动物与畜产品图鉴)，构建与浏览器实际验证结果以项目状态为准。

实际来源模型检查注册为`mobile-animals-data-model`，直接以同版原生动物、物品和现役工匠事实调用生产者，核对身份、产出关联、条件、真实价格与食用值，不以已生成的动物JSON自证。实际H5专项注册为`mobile-animals`，脚本为`tests/browser/check-mobile-animals.cjs`，只检查已批准的iPhone 16竖屏393×852视口。输入检查要求全部八域标准JSON及唯一工匠压缩承载，设备和动物资料不能漏过版本检查；按实际影响选择注册项，完整执行入口见[检查指南](testing.md)。

## 构建微信小程序

数据已生成后，设置当前 PowerShell 会话的 AppID 再构建。在微信开发者工具导入 `.build/mobile/weapp/`，其中包含生成的 `project.config.json`。本项目使用 AppID `wx07374f1aa5915cf4`，每次构建执行：

```powershell
$env:WECHAT_APP_ID = "wx07374f1aa5915cf4"
npm.cmd run mobile:build:weapp
```

导入时选择以上构建目录，核对 AppID、`compileType: miniprogram` 与 `miniprogramRoot: ./`。生成配置使用 `es6: false`、`minified: false`：目标语法转换和压缩已由 Taro 构建完成，开发者工具直接消费已构建文件。AppID 由构建会话写入生成配置；未设置环境变量时仍生成 `touristappid` 测试占位。后续重建也需要设置，不能依赖只在开发者工具中手动改过的生成配置。

使用开发者工具 CLI 自动打开或验证项目时，如果返回“服务端口已关闭”，由使用者在开发者工具的“设置 → 安全设置”中开启“服务端口”后再继续；也可以直接从工具的“导入”入口手动打开构建目录。开发者工具运行、真机运行和产物检查是不同证据，未实际执行的范围保持未验证；结构读回结果只声明自身检查范围，实际微信接入进度见[项目状态](../status.md)。

微信实际运行可先用开发者工具 CLI 的 `open --project <微信构建目录>` 打开项目，再用 `auto --project <微信构建目录> --auto-port <本机端口>` 启用自动化，由官方 `miniprogram-automator` 连接。这是可选的本机验收环境，安装及保留用途见[维护清单](../architecture/maintenance-inventory.md#依赖声明与保留条件)；不属于普通构建前置依赖。验收读取真实微信页面、控件、路由和本地保存结果，按实际范围记录 SDK、工具、基础库与模拟设备；模拟器的系统信息不能记作真机结果。微信详情使用原生导航返回，职业使用原生 Picker，与 H5 控件分别验证。Taro 页面错误边界可能把渲染异常转成空页面，验收同时读取实际内容和启动日志，不能只以未捕获异常为零判定成功；本次实际抽样见[微信运行回执](../../outputs/checks/current/mobile-wechat-runtime.json)。
<!-- docs-latest: ["../../outputs/checks/current/mobile-wechat-runtime.json"] -->

## 检查与输出

| 命令 | 前置条件与作用 |
| --- | --- |
| `npm run mobile:typecheck` | 当前数据已生成；运行 TypeScript 严格检查 |
| `npm run mobile:check` | 当前数据已生成；运行类型、ESLint、格式、core 与偏好测试 |
| `py -3.12 -B -X utf8 tools/checks/run_checks.py --mode mobile` | 当前数据和 H5／微信两端均已重建；检查数据、代码质量、双端产物及 H5 浏览器流程 |

完整检查自行启动临时 HTTP 服务，无须手动运行 preview。默认读取根目录 `node_modules/playwright` 和 `C:/Program Files/Google/Chrome/Application/chrome.exe`；可用 `--chrome`、`--playwright` 指定实际路径。统一检查中的手机模式不读取无关 PC 候选，也不能用 H5 检查代替微信运行。

共享设置与列表呈现的实际H5专项注册为`mobile-settings-presentation`，定点命令为`node tests/browser/check-mobile-settings-presentation.cjs`，读取同批H5并输出`mobile-settings-presentation-browser.json`。它按iPhone 16竖屏393×852验证首页／“我的”的Mod入口及原路返回、未选／单选／全选及加号规则、事件名称与按需说明、合法职业横排及保存恢复、共用星标的实际外观／触摸区和置顶交互，以及精简文案后仍保留的价格口径；不替代领域全套、微信运行或性能验收。参见[最新设置与列表专项](../../outputs/checks/current/mobile-settings-presentation-browser.json)，微信定点运行范围另见项目状态。
<!-- docs-latest: ["../../outputs/checks/current/mobile-settings-presentation-browser.json"] -->

鱼类详情的定向实际产物验收已注册为`mobile-fish-detail`，覆盖核心捕获属性、非魔法季节并集、地点展开／收起、横向原生地点卡、通用／特殊完整规则、只读职业明暗状态与四品质售价／恢复、共享原生图标、Mod范围、钓点返回与窄屏；可通过统一入口的`--only mobile-fish-detail`连同必要前置检查执行，报告为`mobile-fish-detail-browser.json`。同批前置检查已经通过且未受影响时，可直接运行`node tests/browser/check-mobile-fish-detail.cjs`定点复验，不重跑整套H5或将其记作完整手机验收。共用品质呈现或资源变化影响其他消费者时，另用`node tests/browser/check-mobile-h5.cjs --only-crops true`验证现役作物消费者，输出独立`mobile-crops-browser.json`。

采集品实际产物验收注册为`mobile-forage`，覆盖列表查询、所选Mod投影、置顶与返回、真实露水浆果详情、熊的知识与职业状态、失败重试和窄屏；定点命令为`node tests/browser/check-mobile-forage.cjs`，结果写入`mobile-forage-browser.json`。

独立种子列表及共用详情的实际产物验收注册为`mobile-seeds`；定点执行`node tests/browser/check-mobile-seeds.cjs`，输出`mobile-seeds-browser.json`，覆盖目录、查询、共享详情、置顶、职业、Mod、刷新恢复、失败重试与窄屏。它与既有种子详情／报价专项使用不同回执，不能用一个代替另一个的全部范围。种子页面与作物共用`crops.json`和crop普通分包，没有重复种子资料。

植物目录与种植设置的实际产物检查注册为`mobile-plants`，定点命令为`node tests/browser/check-mobile-plants.cjs`，结果写入`mobile-plants-browser.json`；覆盖花、树、灌木、草药独立入口退出、真实原生关联、独立查询、种植设置与生效标签、偏好恢复、失败重试及窄屏。保留的草药原生成员由植物模型检查核对，不保留旧列表的专项流程。新结构的作物与种子消费者也需按真实影响复核，不以植物专项代替其它领域的完整检查；实际完成状态仍见项目状态。

装备实际产物验收注册为`mobile-equipment`；定点执行`node tests/browser/check-mobile-equipment.cjs`，结果写入`mobile-equipment-browser.json`。验证分类、搜索、基础数值、获取条件、Mod、qualified原生ID置顶、当时四域冷启动偏好、返回与窄屏及装备资料失败隔离；不把基础装备查询扩张为最终角色伤害模拟。

饰品实际产物验收注册为`mobile-trinkets`；定点执行`node tests/browser/check-mobile-trinkets.cjs`，结果写入`mobile-trinkets-browser.json`。验证独立入口、完整重铸表和概率口径、鹦鹉等级效果与领取例外、真实来源及英语、共享详情／置顶、独立查询、当前偏好保存、窄屏及加载重试。饰品列表和装备分类消费同一`equipment.json`与唯一装备详情，沿用已有equipment普通分包，不生成重复饰品数据或独立加载器。

仅验收本批阅读调整时，`check-mobile-trinkets.cjs`与`check-mobile-plants.cjs`可各用`--focus readability`。前者检查精简的获取说明、重铸结果、使用机制及Mod钥饰，后者检查临水选项、来源标签和五种共用品质详情的窄屏布局。回执记录跳过的组。

工匠实际产物验收注册为`mobile-artisan`，定点命令为`node tests/browser/check-mobile-artisan.cjs`，结果写入`mobile-artisan-browser.json`。标准资料只作同批检查输入，浏览器实际加载`artisan.packed.json`；专项核对解码无损、原料与品质、每批数量／辅料／时间、事件与职业、独立Mod依赖、原料详情往返、工匠与既有查询偏好、未知输入、失败重试及窄屏。当前物品置顶使用包含畜产品的七个物品域完整就绪门；动物本体和设备身份各自独立校验，植物偏好仍由相应专项验证。对应实际来源模型为`tests/model/test_mobile_artisan_export.py`，不以当前生成JSON自作数值oracle。

种子参考页面与作物链路同属`--only-crops true`范围；只定位种子资料、报价、收获作物链接与往返流程时，可用`node tests/browser/check-mobile-h5.cjs --only-seeds true`，结果为`mobile-seed-browser.json`。同批已完成较大范围检查后，只按真实失败影响复验，不把专项结果标为完整手机验收。

H5首次打开作物、植物分类、采集品、装备、工匠、生产设备或动物／畜产品时分别读取同批静态 `static/data/crops.json`／`plants.json`／`forage.json`／`equipment.json`／`artisan.packed.json`／`devices.json`／`animals.json`，各自失败可以独立重试；微信页面、数据及实体图片分别位于普通分包 `crop/`／`plants/`／`forage/`／`equipment/`／`artisan/`／`devices/`／`animals/`，各领域共用的六个品质与指标图标归主包`static/assets/ui/detail/`。产物检查分别核对主包和分包大小与依赖方向，不以压缩体积代替包体读回。只修改检查脚本后按影响定点复验，不重复已通过且未受影响的数据和产物检查；质量复验结果写入 `mobile-quality.json`。

首页分类数量由`tools/mobile-catalogue-counts.ts`读取当前八域标准JSON，调用同一来源投影及默认列表查询生成`.build/mobile/data/catalogue-counts.json`。`tools/mobile.mjs build`和`check`在类型检查前自动生成，正常更新仍需先生成领域资料；不依赖先访问各模块，也不把实体大JSON放到首页。两端随首页／微信主包编译，现役全部Mod组合均覆盖。`mobile-catalogue-counts`注册检查读取真实H5，仅按iPhone 16竖屏393×852检查冷启动、各Mod数量、真实列表往返及领域失败隔离，结果为`mobile-catalogue-counts-browser.json`。

图鉴分类图标由构建直接读取已声明的`mobile-catalogue-icons-2026-11-08.json`，两端均输出`static/assets/ui/catalogue/`；微信随主包提供。首页无需先进入各分类，也不为图标预装载领域数据。只改分类图标或导航呈现时不必重导全部游戏资料，重建对应端即可；更新图标证据先按来源工具核实原生ID及矩形。定点实际产物检查为`node tests/browser/check-mobile-catalogue-icons.cjs`，注册ID`mobile-catalogue-icons`，结果为`mobile-catalogue-icons-browser.json`，覆盖冷启动全分类图标、按需装载、模块往返与失败、Mod切换和320／390四列布局。

| 位置 | 内容 |
| --- | --- |
| `.build/mobile/data/catalogue.json` | 当前原版和 Mod 的鱼类、钓点事实 |
| `.build/mobile/data/catalogue-counts.json` | 构建生成的首页分类数量，覆盖所选Mod组合；随首页提供 |
| `.build/mobile/data/crops.json` | 独立作物事实、种子关系、品质与用途 |
| `.build/mobile/data/plants.json` | 花／草药成员、年度种植摘要、木本生长与产物关系；已有实体链接共用详情 |
| `.build/mobile/data/forage.json` | 独立采集品事实、出现来源、品质、增益与用途 |
| `.build/mobile/data/equipment.json` | 独立装备基础属性、获取、效果及原生数值参考 |
| `.build/mobile/data/artisan.json` | schema2工匠标准事实，供检查使用；商品、原料、生产分支与已计算变体，花蜜成员及风味复用这些事实 |
| `.build/mobile/data/artisan.packed.json` | schema1编码外壳，两端唯一交付承载；gzip-base64解码、长度和gzip格式校验后进入schema2标准合同，不交付原文副本 |
| `.build/mobile/data/devices.json` | 生产设备、制作／获取与建造、运行及工匠关联事实 |
| `.build/mobile/data/animals.json` | 动物与畜产品同源事实、产出条件、事件变体、预计算品质售价与食用值 |
| `.build/mobile/static/assets/` | 导出的真实图标 |
| `.build/mobile/h5/` | H5 静态产物 |
| `.build/mobile/weapp/` | 微信产物及导入配置 |
| `outputs/checks/current/mobile-*.json` | 当前手机检查结果 |

依赖在根 `package.json` 和唯一 `package-lock.json` 锁定；手机子目录的 package.json 仅声明工程身份。升级依赖作为明确变更验证，不在普通构建时自动更新版本。实际工具版本可用 `node tools/mobile.mjs versions` 记录到当前工具链回执。
