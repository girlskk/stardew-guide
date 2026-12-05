# 手机获取方式、详情与图标分批验收

> 类型：验收记录；适用：独立 H5 与微信小程序；状态：已完成。

本记录保留共用获取卡片、加工结果、装备评分及采集条件修正，以及随后设备运行事实和品质图标的独立复验。各节数字属于自己的执行批次；当前产物和验收入口见[项目状态](../status.md)。

## 数据与界面变化

2026-11-20 种子、树、动物、设备和装备获取方式采用共用卡片。种子报价按原生条件合并等价出售季节，非商店渠道沿用同一风格。花目录可单独筛选种植与采集，采集详情突出实际生成区域和附加条件，补齐地点名。木本 schema3 输出结构化渠道，采收横划卡等高且说明归并。白鸡大鸡蛋最低友谊合成候选和特殊产物两个门槛，实际为200点。设备保留独立运行事实，每批耗材随加工规则。近战参考评分按原生普通命中的期望伤害，暴击计入伤害，评分行图标打开说明。

工匠成品风味随每批投入，食用增益按实际产出品质切换，费什肯桃子蜂蜜移除等效品质选择。补齐基础腌鱼籽食用和42条烟熏奶酪熟成报价。仍有 6 条坚果奶酪风味熟成分支由不同原生基础价合流，缺少确定单值，保留已知恢复数据与未知价格。现役数据和呈现合同见[手机开发规范](../architecture/mobile-development.md)。

## 双端构建和运行抽样

重新导出资料并构建H5和微信。最终实物核验6份WXSS原生编译、31页面注册、两端资源和各包2MiB预算均通过。微信开发者工具2.02.2609250／基础库3.18.0在iPhone 16（393×852）完成7次页面读回，含首页、种子列表、咖啡豆、鸡、评分和产油机，错误0。实际H5在Windows Chrome157.0.8103.79按同一尺寸完成种子与花2组、采集1组、木本5组、动物1组、花蜜8组、工匠3组、设备7组、装备13组、饰品9组，页面错误0。补齐FTM矩形语法后重新导出及构建，复验受影响的采集页面及最终微信产物，其余同批通过组维持各自运行身份。类型、ESLint、格式、100项core、14项偏好及45项检查入口合同通过。Python种子作物24、采集12、动物4、植物9和工匠14项通过。

各专项保留原执行身份。种子与花（原路径 `outputs/checks/current/mobile-seeds-browser.json`，原执行 `mobile-seeds-flower-2026-11-20-acquisition`，回执已覆盖）、采集条件（原路径 `outputs/checks/current/mobile-forage-browser.json`，原执行 `mobile-forage-2026-11-20-rule-differences-final`，回执已覆盖）、树灌木原回执 `outputs/checks/current/mobile-plants-browser.json`（执行 `mobile-woody-detail-2026-11-20`，同用途文件已覆盖）、动物原回执 `outputs/checks/current/mobile-animals-browser.json`（执行 `mobile-animal-detail-2026-11-20`，同用途文件已覆盖）、花蜜（原执行 `mobile-honey-2026-11-20-input-effects`，同用途回执已覆盖）、工匠原回执 `outputs/checks/current/mobile-artisan-browser.json`（执行 `mobile-artisan-2026-11-20-flavor-effects-final`，同用途文件已覆盖）、设备（原执行 `mobile-devices-2026-11-20-acquisition`，同用途回执已覆盖）、装备（原执行 `mobile-equipment-2026-11-20-expectation`，同用途回执已覆盖）、饰品（原执行 `mobile-trinkets-2026-11-20-acquisition`，同用途回执已覆盖）。

H5 共 9 份专项、49 组，部分组使用补齐采集条件前已达到接受标准的同批输入。微信是模拟器上的 7 次页面读回，覆盖六个页面或入口，其中首页读回两次。真机、完整微信场景矩阵和性能尚待验证。微信模拟器原执行 `mobile-wechat-2026-11-20-detail-smoke` 的回执路径为 `outputs/checks/current/mobile-wechat-runtime.json`，同用途文件已由后续设置页检查覆盖。质量回执原执行 `fdcdfa7c-177c-4b2f-9a96-51553bab0b35` 原路径为 `outputs/checks/current/mobile-quality.json`，同用途文件已由后续设置页检查覆盖。双端产物读回原路径为 `outputs/checks/current/mobile-artifacts.json`。查看同用途最新回执请使用[项目状态](../status.md)。

## 获取卡片布局与种子成本复验

获取卡片按渠道标题和左右两列组织，H5 在 iPhone 16 核对 7 个种子、动物、设备和装备详情示例。剑与魔法的 9 种年度种子以德鲁伊精华展示每粒制作成本；对应种子专项为 3 组，分别覆盖商店／交换／非商店渠道、制作材料成本及花类获取筛选。 获取卡片布局（原回执 `outputs/checks/current/mobile-acquisition-layout-browser.json` 已退出） · 种子获取与成本（原回执 `outputs/checks/current/mobile-seeds-acquisition-browser.json` 已退出）

## 11 月 21 日设备运行事实与品质图标复验

两套有效来源的标准设备配方均为每次制作一件，界面省去默认件数及与获取区重复的来源。烘干机、熏鱼机按实际渠道展示，补入蘑菇洞和河边农场的设备实物。核实蘑菇树桩四天周期、下雨加速、附近树木对产量和品质的影响，修正咖啡机、蜂房及铁砧的加工说明。

H5 使用 Windows Chrome 157.0.8103.79，在 iPhone 16 393 × 852 视口完成设备专项 11 组，页面错误 0。双端产物重建后的当次微信检查为 40 页、10 份 WXSS 原生编译、主包及 12 个普通分包满足上限。这里的 40 页／12 分包是设备批次实物，不代表后续料理、怪物和规划入口全部接入后的数量。 设备 H5 原回执 `outputs/checks/current/mobile-devices-browser.json`（执行 `mobile-devices-2026-11-21-schedules`，同用途文件已覆盖）。

当次 `outputs/checks/current/mobile-artifacts.json` 已由后续构建覆盖，原 40 页／10 份 WXSS／12 分包数字只保留在本节；最新产物见[项目状态](../status.md#产品与验收)。

微信开发者工具在基础库 3.18.0 的 iPhone 16 393 × 852 模拟器读回五种设备及玫瑰仙子蜂蜜详情，6 页均通过，运行错误 0。蜂蜜四列图标顶边对齐，尺寸均为 33 × 33 像素。 设备与蜂蜜微信运行验收（原回执 `outputs/checks/current/mobile-wechat-runtime.json` 已退出）

共用品质表对齐图标，不受各列附注高度影响。H5 花蜜专项 9 组通过，页面错误 0；玫瑰仙子蜂蜜、蛋黄酱和齐瓜的四列图标实测同高、等宽、同顶边。原回执 `outputs/checks/current/mobile-honey-browser.json` 的执行 ID 为 `mobile-honey-2026-11-21-quality-icon-alignment-final`，同用途文件已覆盖。
## 11 月 27 日植物种植复验

11 月 27 日同批 H5 的植物种植定点 4 组通过，覆盖十种肥料、稻的 16 个组合，以及作物、种子和年度花卉经统一齿轮修改肥料后的联动。植物种植定点（原路径 `outputs/checks/current/mobile-plants-browser.json`，原执行 `b51de8eb-95fc-43f8-a2c1-9b5412f3ebf3`，回执已覆盖）

## 11 月 28 日原生图标复验与旧缓存退出

11 月 28 日将装备、动物、畜产品和设备图标统一为 Base64URL 文件名并重建两端。双端产物逐图核对 1,336 张装备、79 张动物／畜产品和 93 张设备图标的路径、原生尺寸和像素证据。H5 在 Windows Chrome 158.0.8127.37 的 iPhone 16 视口通过装备 13 组、动物与畜产品 9 组、设备 11 组，页面错误为 0。微信 iPhone 16 模拟器（393 × 852，基础库 3.18.0）以原版和仅启用 SVE 的 8 个样本核对列表和详情，共 16 处图标的原生尺寸及渲染像素通过，自动化记录错误为 0。装备当次执行 `mobile-equipment-2026-11-28-native-icons` 的同用途回执已覆盖。H5 动物与畜产品（原路径 `outputs/checks/current/mobile-animals-browser.json`，原执行 `mobile-animals-2026-11-28-native-icons-resume`，回执已覆盖） · H5 设备（原路径 `outputs/checks/current/mobile-devices-browser.json`，原执行 `mobile-devices-2026-11-28-native-icons`，回执已覆盖） · 微信原回执 `outputs/checks/current/mobile-catalogue-icons-wechat.json`（同用途文件已由 12 月 2 日复验覆盖；此处只保留 11 月 28 日执行数字）

同日手机导出缓存清理退出 1,538 张已替换图标，共 420,365 字节。原清理回执路径为 `outputs/checks/current/cleanup-verification.json`，同用途文件已由后续批次覆盖；本节保留原执行范围与数字，不以 12 月 2 日临时材料清理的结果证明这次图标退出。
