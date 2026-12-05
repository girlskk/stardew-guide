# 根目录职责重组与验收

> 类型：实施与验收记录；适用：Python 管线、PC、core、手机及维护工具；状态：目录迁移、本地交付与清理完成；历史业务检查限制见正文。

## 本批范围

用户批准根 `pipeline/ + web/` 并列。原一级 Python 模块按数据、纯规则、渲染和生成阶段职责入包；PC 模块进入 `web/pc/{features,contracts,ui,platform,shell}`，core 与 mobile 独立。tools/tests/data_sources/.build 提升至仓库根，真实本地依赖进入 `.build/dependencies/`。当时的逐项移动清单 `outputs/checks/current/structure-migration-map.json` 已退出，目录切换结论见[迁移映射](../architecture/migration.md#已完成的目录切换)。

本批不升级来源、不改公式和产品覆盖，不增加旧路径转发。源码、构建入口、数据合同消费、输入清单及检查均须切到当前路径。当前 Git 原有未提交与暂存内容保留，不自动提交、推送或发布。

## 构建与检查

新入口完成 PC 两环境、各 12 个阶段的候选构建，输出 12 份独立报告；统一输入声明的 1,404 项实际文件验证通过。H5 与微信构建均通过，手机五组检查通过，其中包含 H5 的七组 Chrome 手机视口／触摸行为检查。H5 图鉴、鱼类详情与钓点详情截图已读回，未发现路径迁移造成的资源或排版问题。微信开发者工具、真机与实际 AppID 仍未具备，不记为平台运行通过。

quick 首轮 107 组通过、7 组失败。失败来自遗漏的目录引用、隔离 Python 子进程导入根和检查夹具的既有合同；修正后七组全部定点通过，未重跑其余已通过组。合计覆盖 114 组，无放宽生产验证器。当时的检查汇总 `outputs/checks/current/structure-migration-checks.json` 已退出。

旧、新 PC 的完整比较由一次性窄范围校验完成，常规 strict 检查未改宽：37 份业务模型逐字节相同；另一份 `modded/habitat-patches.json` 仅 28 个 source/root 字段的数据根路径变化。12 个完整页面与 12 份报告，在明确的导入、资源标识与来源路径替换后精确相同。外壳和全部脚本参与比较，144 个资源分别匹配现役源码与两个执行副本；故意修改真实价格或可见正文的负例均被拒绝。当时的 `outputs/checks/current/structure-migration-comparison.json` 已退出。以上接受前比较保留本批身份，基线推进后的自比不能替代它。

构建后恢复了设备来源 manifest 的四个 `capturedBy` 历史采集路径。该字段没有生产消费者、未进入模型或 HTML；当前 consumer 路径及声明输入再次校验通过，因此不重建产品。该修正保留原采集身份，不声称 manifest 原始字节未变。

## 浏览器范围与检查滞后

PC 详情及跨模块链路采用 Windows Chrome 156.0.8078.80，覆盖原版／Mod、file／HTTP 共 48 项，全部通过；12 页候选与构建输入绑定一致。未重复业务性能采样。

额外尝试的 `global-features.cjs` 实际 32 项通过、2 项失败；失败是 file／HTTP 同一加工矩阵定位。当前产品默认路线视图，比较矩阵分页渲染，旧用例未建立明确的视图与分页前置。`current-interactions.cjs` 实际通过 file／原版的完整载荷与工具条两项，随后因退役 `pigDays` 控件超时；后续场景及 HTTP 未执行，旧 `season` 预期也需按现役年度规划合同重写。原生实体属性没有重命名，不能用改路径或仅换控件名称掩盖业务用例变化。

两套脚本的 pageErrors、consoleErrors、failedRequests 均为零。本批采用已完成的精确产物比较、48 项路径相关详情及实际通过项证明目录迁移；剩余旧业务用例另在项目状态登记，不宣称两套完整通过。当时的 `outputs/checks/current/structure-migration-pc-browser.json` 与 `outputs/checks/current/structure-migration-pc-integration.json` 已退出，原始截图和临时运行空间亦已退出。

## 正式交付与保留输入

已使用现役 `publish_outputs` 交付候选的 15 个正式文件，并整组推进 4 个完整功能基准文件。正式根 index 最后替换，19 文件全部逐字节读回；两份 gzip 解压与本批完整 bundle 逐字节相等。覆盖台账与独立验证在该批改用当时的接受回执、构建根及正式 index，结果通过。数据覆盖缺口保持原状，本批没有扩大产品范围。当时的接受回执 `outputs/checks/current/structure-migration-delivery.json` 已退出。

本批当时保留 `.build/structure-migration/build` 中的 52 个文件，两环境各 19 份业务模型、完整 bundle 和 6 份报告。该批构建目录现已退出。旧 `.build/detail-completeness/build9` 完成接受前比较后退出，不再承担当前消费者；旧 review 的历史数字及执行身份不改写。手机、core、tooling、真实来源与 `.build/dependencies` 按消费者保留。

## 清理

使用唯一 schema3 清单及原生 Windows PowerShell 5.1 清理入口，完成 Plan、独立完整预检、Apply 与同进程独立后验。35 个精确目标内的 2,019 个临时文件全部退出，共 472,834,072 字节；52 个当前接受文件、29 个显式保护路径及 8 个内置保护路径均保留，无删除错误或剩余目标。

独立读者在同一进程内保存并比较 576 个实际文件的完整内容，包含接受输入、正式产物、完整基线、H5 与微信产物，296,003,129 字节全部保持一致；H5／微信文件集合、两份 gzip 完整解压、正式 index 和 12 报告读回均通过。该证明不扩大为并行更新的文档、机器汇总或整个来源目录的字节保持。当时的清理清单和前后复核回执已由后续同用途结果覆盖。原始诊断脚本、截图、浏览器临时目录与旧构建比较输入已退出。
