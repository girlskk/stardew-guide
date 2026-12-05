# 手机运行时、操作与性能分阶段验收

> 类型：交付与性能验收；适用：独立 H5、微信开发者工具模拟器及明确列出的 PC 候选；状态：各批功能通过，性能结论按采样范围保留。

本记录归并 2026 年 11 月 28 日至 12 月 2 日的操作审计、列表续显、压缩读取和运行时优化证据，供比较与追溯使用。数字保留原批次身份；当前交付见[项目状态](../status.md)，后续料理与恢复规划见[料理阶段验收](mobile-planning-2026-11-21.md#12-月-2-日料理搭配与恢复规划)。日期使用北京时间，回执字段中的 `Z` 为 UTC。

## 批次与产物边界

| 阶段 | 交付及检查边界 |
| --- | --- |
| 11 月 28 日操作与续显 | 当时微信 52 页、17 类图鉴、14 个规划入口。操作、参数和性能在各自回执所记产物上执行 |
| 11 月 29 日压缩读取 | 回执的产物时间为 11 月 28 日 18:01 UTC。移除运行时 CRC32 后单独测量解码、布局及入口行为 |
| 12 月 2 日运行时优化 | H5 最后构建为 `91170833-c9de-45e4-b8d1-c875dee4be97`，入口修改时间 13:34:04 UTC；微信对应产物修改时间 13:34:23 UTC。18 份资料，微信主包 822,483 字节，既有 14 个规划入口。前一轮控件检查与该阶段最后产物的遍历分别保留身份 |
| 12 月 2 日后续料理 | H5 构建为 `a030e3ca-ecea-4739-9a13-4c60b8a24695`，19 份资料、15 个规划入口、53 页，微信主包 838,083 字节；由独立料理定点验收记录，不继承本页旧产物的全路由或性能结论 |

上述构建身份属于本地静态交付，不表示线上部署。运行时阶段的 `mobile-artifacts.json` 在料理构建时已被覆盖，12 月 3 日又写入新一批产物结果。本页保留各阶段实际包体数字。已被覆盖的回执保留原摘要；能够匹配执行身份的结果继续就近绑定。

## 11 月 28 日操作、参数与列表续显

11 月 28 日在本节后述性能与参数修复之前，对当时微信产物完成 52 个已注册页面的操作审计。iPhone 16 模拟器（393 × 852，基础库 3.18.0）实际点开全部 17 类图鉴，复验全部 14 个规划入口。最终通过 76 项操作检查，包括图鉴筛选及关联详情、返回与置顶、我的 Mod／事件／职业、规划设置及代表性计算输入变更。最终结果无未通过的操作断言，模拟器日志未出现新增图片代理错误或脚本异常。原本地偏好已恢复并读回核对。微信操作审计（原回执 `outputs/checks/current/mobile-wechat-operation-audit.json` 已退出）

同日对九个可选 Mod 的全部 512 种选择组合核对双端产物，每端验证 17 类图鉴的 8,704 个计数，并读回图鉴与规划载荷。微信规划参数对当前分包资料完成六组共享规则核对，覆盖播种与期限、加工成本、钓鱼与鱼塘、饲养与史莱姆、料理搭配及装备比较。全组合计数和参数矩阵的证据来自实际产物和规则读回，代表性的页面操作另有模拟器记录。 原 `outputs/checks/current/mobile-mod-matrix.json` 和 `outputs/checks/current/mobile-wechat-planning-parameters.json` 已由 12 月 2 日执行覆盖；本段保留 11 月 28 日规则读回范围。

本批修复钓点收益的全局 Mod 参算范围，以及料理搭配最低时长输入的上限。微信模拟器和 H5 均复验仅启用 AM 的山区湖泊直卖期望从旧微信界面的 78 g／条修正为 87 g／条，页面内再选原版来源时计算值保持一致。料理超出可计算时长上限时显示无匹配组合，改回 0 后恢复原结果。微信另复验鱼竿浮标和料理权重、整项及品质排除，共四组通过。H5 原执行 `19885c02-c16e-4a5b-8460-18fb1d010278`，当时产物修改时间为 2026-11-28T12:26:02.473Z，同用途回执已由后续验收覆盖。微信参数操作复验（原回执 `outputs/checks/current/mobile-wechat-planning-boundaries.json` 已退出）

装备图鉴首批改为 36 张卡片，完整 Mod 检索仍覆盖 769 件。H5 在 Windows Chrome 158.0.8127.37 的 iPhone 16 视口通过 13 组，含完整集合搜索、滚动续显和打开后续卡片详情后恢复位置。微信在 iPhone 16 模拟器内容视口 393 × 672、基础库 3.18.0 下，全 Mod 各五次同法采样。打开装备图鉴到读到可查询卡片的墙钟中位数从 4,712 ms 降至 972 ms，搜索到单条结果从 512 ms 降至 98 ms，清空搜索恢复完整结果从 3,257 ms 降至 265 ms。计时含自动化通信和轮询。首次续显探测的自动化请求超时，随后在同一产物上单独复验，从 36 张追加到 72 张，打开详情返回后保留 72 张及原滚动位置。H5 装备原执行 `mobile-equipment-2026-11-28-continuation` 的回执已覆盖。微信对照原执行 `5ac86ec0-22c3-45d4-9ae4-234c2cf595ca` 的回执路径为 `outputs/checks/current/mobile-wechat-performance-comparison.json`，该回执已退出。

11 月 28 日启用全部九个 Mod，在微信开发者工具的 iPhone 16 模拟器（内容视口 393 × 672，基础库 3.18.0）对 17 个图鉴和 14 个规划入口分别执行改动前后的单次遍历，测量进入、搜索、清空、筛选和原生滚动。首次进入按会话内第一次观察到该入口计，共享包和文件缓存可能已经预热。其中 11 个入口在改动前后各重测三次。种子、作物、花、树、鱼类、采集品和工匠物品改为首批 36 张，计数和查询覆盖完整集合。三次测量的中位数中，种子可用时间由 2,415 降到 877 ms，鱼类清空搜索由 925 降到 231 ms，鱼类筛选由 794 降到 218 ms。七个图鉴均从 36 张追加到 72 张，打开第二批条目后返回位置及已加载批次均通过核对。该批对照于北京时间 23:29:02 完成，原回执路径为 `outputs/checks/current/mobile-wechat-route-perf-comparison.json`，该回执已退出。微信图鉴滚动续显原回执 `outputs/checks/current/mobile-wechat-route-perf-catalogues-after-continuation.json` 已退出。

作物与畜产品加工继续计算并排序完整路线集合，只将当前批次转成路线卡片。作物加工的 1,583 条路线在相同负载下可用时间中位数由 847 降到 385 ms，清空搜索由 274 降到 114 ms，输入“小麦”的搜索中位数由 64 升到 120 ms。料理搭配复用组合计算中的不变事实，采矿目标 54,212 条结果的生成时间中位数由 1,261 降到 803 ms，页面临时取消 SVE 由 822 降到 632 ms。该轮首次进入花蜜用约 2.4 秒。重建后 31 个入口均在 248 至 332 ms 到达各自的原生滚动目标，记录包括视口位置采样，帧率与真机另有验收范围。

11 月 28 日同批 H5 在 Windows Chrome 158.0.8127.37 的 iPhone 16 视口通过 35 组规划检查，作物加工从 30 增至 60 条且有序路线无重复。作物、种子、花与树、鱼类、采集品、工匠物品及首页计数通过对应定点检查。鱼类和采集品分别核对完整 Mod 的 155 和 94 个原生实体，以及继续滚动、详情返回和搜索。共享料理计算在 PC 候选产物通过原版及 Mod 的 file 和 HTTP 入口预设与时长检查。规划原回执 `outputs/checks/current/mobile-planning-browser.json`（同用途文件已由 12 月 2 日执行覆盖） · 作物（原回执 `outputs/checks/current/mobile-crops-continuation-browser.json` 已退出） · 种子原执行 `f91ee42b-28c4-4a1e-be15-2f17ae856e5c`（同用途回执已覆盖） · 花与树原执行 `c2b1aaf2-d810-4222-bb0e-c2fe59c005d0`（同用途回执已覆盖） · 鱼类原回执 `outputs/checks/current/mobile-fish-list-browser.json`（同用途文件已由 12 月 2 日执行覆盖） · 采集品原回执 `outputs/checks/current/mobile-forage-continuation-browser.json`（同用途文件已由 12 月 2 日执行覆盖） · 工匠物品（原回执 `outputs/checks/current/mobile-artisan-continuation-browser.json` 已退出） · 首页计数（原回执 `outputs/checks/current/mobile-catalogue-counts-continuation-browser.json` 已退出） · PC 候选配餐（原回执 `outputs/checks/current/cooking-pairing-performance-pc-browser.json` 已退出）

上方 PC 候选的 8 项预设及时长检查已由后续 PC 回归覆盖，原 `.build/mobile-route-performance-pc` 执行目录和候选已于 12 月 5 日退出。保留该批实际验收回执及记录。

## 11 月 29 日压缩读取与花蜜首开诊断

移除运行时 CRC32 前，花蜜分段诊断使用两个新模拟器会话和全部九个 Mod。花蜜先开用 2,708 ms，同会话重开用 826 ms。先开工匠物品时，工匠首开用 2,789 ms，随后花蜜用 904 ms。首次进入两者任一页都要解码 61,901,174 字节的共享 JSON，并校验原版和 Mod 两套资料。解码到 JSON 解析结束用 1,252 至 1,322 ms，随后领域校验约 345 ms。工匠先开样本中，解压后逐字节 CRC 校验约 882 ms。花蜜先开时查询 54 个结果约 11 ms。端到端时间包含自动化观察首批卡片的延迟。花蜜首开分段诊断（原回执 `outputs/checks/current/mobile-wechat-honey-open-diagnosis.json` 已退出）

11 月 29 日在共享解码器中移除运行时 CRC32 扫描并重建 H5 与微信。运行时继续检查 gzip 帧头、声明与实际解压长度、JSON 和领域资料，构建验收继续核对实际 gzip 与同批标准 JSON。在相同模拟设备和全 Mod 条件下，工匠首开的解码阶段由 1,252 降到 450 ms，页面结果由 2,789 降到 2,214 ms。花蜜首开两次的解码阶段用 472 至 505 ms，旧产物对应样本为 1,322 ms。花蜜结果可用的两次用时为 2,151 和 2,701 ms，旧产物对应样本为 2,708 ms。两端仍使用标准 gzip 资料。微信花蜜和工匠首开复测（原回执 `outputs/checks/current/mobile-wechat-honey-open-after-crc32.json` 已退出）

同一微信产物随后用两个新会话继续拆分花蜜首开。启用全部九个 Mod 时，导航至开始解码用 416 至 557 ms，其中等待工匠分包脚本注册用 393 至 531 ms。解码至 JSON 解析用 348 至 424 ms，领域校验至加载完成用 319 至 500 ms，加载完成至查询开始用 257 至 325 ms。查询生成 54 种用 11 至 12 ms，查询结束至原生选择器确认 54 张卡片完成布局用 288 至 311 ms，SDK 读回再晚约 38 ms。两次原生布局就绪时间约 1,640 和 2,128 ms。独立 Node 采样中，两次工匠资料 Mod 投影合计 51 至 54 ms。微信状态与调度区间整体计时，原生选择器采样以布局为就绪点。微信花蜜首开阶段回执（原回执 `outputs/checks/current/mobile-wechat-honey-open-stages.json` 已退出）

同批全 Mod 的实际页面回归覆盖 H5 的 11 种压缩资料和 12 个入口。微信覆盖 12 种压缩资料，其中花蜜和工匠共用资料，另复验料理、装备、怪物、怪物奖励、规划设置和 14 个规划入口。单元检查核对 CRC32 尾部位变化和解压长度异常的读取行为。双方产物检查及手机代码质量检查通过。H5 压缩资料（原回执 `outputs/checks/current/mobile-packed-loaders-h5.json` 已退出） · 微信图鉴（原回执 `outputs/checks/current/mobile-wechat-route-perf-catalogues-after-packed.json` 已退出） · 微信规划（原回执 `outputs/checks/current/mobile-wechat-route-perf-planning-after-packed.json` 已退出） · 微信怪物奖励及规划设置（原回执 `outputs/checks/current/mobile-wechat-packed-extra.json` 已退出）

## 12 月 2 日运行时阶段的构建与功能

默认手机导出对原版和完整 Mod 生产结构化输入，直接供图鉴和规划页使用。该运行时阶段的导出用时 265.2 秒，31 份原有 JSON 与 6,499 张 PNG 均与改前逐字节相同。新增鱼类压缩载荷 118,122 字节，还原后与原 1,153,444 字节的鱼类资料一致。首页只读 Mod 名单与预计算的数量表。双端独立读回 18 份资料，对九个 Mod 的全部 512 种组合、每端 8,704 个分类计数核对通过。微信主包由 1,796,842 字节减至 822,483 字节。 当次产物回执 `outputs/checks/current/mobile-artifacts.json`（已被后续料理构建覆盖） · Mod 组合（原路径 `outputs/checks/current/mobile-mod-matrix.json`，原执行 `b6377218-5e24-457b-b532-790fa54d28bb`，回执已覆盖）

运行时阶段首次 H5 产物的首页、鱼类和钓点列表、鱼详情、规划、花蜜、料理、怪物及通用战利品、工匠八套共 108 组通过。该阶段最后构建 `91170833-c9de-45e4-b8d1-c875dee4be97` 单独复验受影响的首页 5 项、鱼列表及钓点 13 项、鱼详情 10 项、采集 9 项、花蜜 9 项、规划 35 项及可信资料 13 个入口，全部通过。工匠冷重进后保留六项置顶与事件选择，schema 18 由正式产物读回。错误版本鱼资料被拒绝后手动重试成功，13 个入口、12 种压缩资料均可用。同阶段前一轮微信规划控件检查在 13:18 至 13:23 UTC 通过 14 个入口，含鱼塘在三个 Mod 组合下的材料与分组。独立读回微信实际分包的六组计算参数，包括 480 组播种与期限、21,640 组加工以及 512 种装备来源组合。 H5 首页数量（原路径 `outputs/checks/current/mobile-catalogue-counts-browser.json`，原执行 `mobile-h5-2026-12-02-home-final`，回执已覆盖） · H5 规划（原路径 `outputs/checks/current/mobile-planning-browser.json`，原执行 `mobile-h5-2026-12-02-planning-final`，回执已覆盖） · 规划控件（原路径 `outputs/checks/current/mobile-planning-wechat.json`，原执行 `7441edef-2c96-4d6d-901c-17fa3735b101`，回执已覆盖） · 规划参数（原路径 `outputs/checks/current/mobile-wechat-planning-parameters.json`，原执行 `95a02e5e-9990-4d99-9e64-f5ca7bfcd982`，回执已覆盖）

微信 iPhone 12/13 (Pro) 模拟器、基础库 3.18.0、九个 Mod，遍历 17 个图鉴和 14 个规划入口，完成各入口登记的输入、筛选与滚动操作。 H5 载荷与重试原执行 `41bb5b78-e570-4120-9b59-fa4faee67a7c`，同用途回执已覆盖。 · 微信图鉴遍历（原回执 `outputs/checks/current/mobile-wechat-route-perf-catalogues-sweep-runtime.json` 已退出） · 微信规划遍历（原回执 `outputs/checks/current/mobile-wechat-route-perf-planning-sweep-runtime.json` 已退出）

运行时阶段的 13:34 UTC 微信产物在 iPhone 16 模拟器（393 × 852）按原生精灵像素复验装备、设备、动物及畜产品。原版／SVE 共 8 个样本、16 处列表或详情图标通过。iPhone 12/13 (Pro) 全 Mod 花蜜首批 36 张，滚动续显至 54 张，从追加项详情返回后张数和第一张卡片的原生位置保持一致。 图标像素（原回执 `outputs/checks/current/mobile-catalogue-icons-wechat.json` 已退出） · 花蜜续显及返回（原回执 `outputs/checks/current/mobile-wechat-route-perf-catalogues-after-continuation-honey.json` 已退出）

## 12 月 2 日同法性能对照与未解边界

Windows Chrome 158、iPhone 16 仿真（CSS 视口 393 × 659）、本地 HTTP、九个 Mod。每个入口建三个新浏览器会话，从导航到首个可见记录的中位数，首页 128→94 ms，花蜜 952→625 ms，料理 415→274 ms，种植日历 225→179 ms，钓点收益 235→192 ms。首条原生记录身份与基线一致。花蜜从一次渲染 54 张改为首批 36 张，滚动续显其余记录。其余入口的首批数量与基线相同。料理搭配的采矿预设保留 54,212 条结果；切换时长排序 347→108 ms，切回得分排序 294→33 ms，两种顺序首批 30 个原生组合 ID 均与基线一致。 H5 改前（原回执 `outputs/checks/current/mobile-h5-runtime-before.json` 已退出） · H5 改后（原回执 `outputs/checks/current/mobile-h5-runtime-after.json` 已退出） · 排序改前（原回执 `outputs/checks/current/mobile-h5-meal-sort-before.json` 已退出） · 排序改后（原回执 `outputs/checks/current/mobile-h5-meal-sort-after.json` 已退出）

微信定量复测使用 iPhone 12/13 (Pro)、390 × 671 可用视口、基础库 3.18.0、完整九个 Mod 和原测试偏好，每页测三轮。首轮进入花蜜由 2,026 降至 1,796 ms；含一次初访与两次重开的进入中位数分别为花蜜 470→591、鱼类 508→1,632、料理 480→557、种植日历 383→489、钓点收益 388→463、料理搭配 381→395 ms。采矿预设生成 54,212 个组合的观察时间为 728→1,063 ms。结果与滚动目标均正确。计时包含导航、渲染、开发者工具通信和页面内容轮询，实际模拟器端到端回退仍需分别考察。 图鉴改前（原回执 `outputs/checks/current/mobile-wechat-route-perf-catalogues-baseline-project.json` 已退出） · 图鉴改后（原回执 `outputs/checks/current/mobile-wechat-route-perf-catalogues-after-project.json` 已退出） · 规划改前（原回执 `outputs/checks/current/mobile-wechat-route-perf-planning-baseline-project.json` 已退出） · 规划改后（原回执 `outputs/checks/current/mobile-wechat-route-perf-planning-after-project.json` 已退出）

同一运行时阶段产物随后对鱼列表做四次交错重开，分别在上次离开前保留春季筛选和清回全部季节。两种条件下 36 张卡片完成原生布局的中位数分别为 717 和 716 ms；四次宿主读取到 155 种的时间为 927–960 ms。该次没有复现前一轮的 1.6–2.0 秒，无法将长延迟归因于离开时的季节选择。该阶段 31 个入口的最终遍历与该项检查完成后均读回原用户偏好。 微信鱼列表重开分段（原回执 `outputs/checks/current/mobile-wechat-fish-reopen-stages.json` 已退出）

本页量化结果均属于所列旧产物与采样方法。H5 新会话的可用时间、微信含 IPC／轮询的墙钟时间及原生布局时间是不同测量，不能合并为统一帧率结论。微信部分入口的端到端回退原因尚未确定；鱼列表四次重开未复现长延迟，不构成回退已修复的结论。后续料理构建没有重复本页全路由遍历或量化性能采样。真机暂搁，帧率及全部合法 Mod／参数组合的交叉操作仍未由这些结果证明。
