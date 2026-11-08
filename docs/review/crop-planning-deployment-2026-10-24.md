# 五模块版本发布验收

> 类型：验收记录；适用：PC 单文件线上发布；状态：按原批次保留；执行结果见正文。

保留用途：五模块版本发布验收的发布提交、线上读回与当时发布限制。文中的版本、数量、“当前”和命令只对应所述批次；项目现在的状态见[项目状态](../status.md)，现役规则从[架构入口](../architecture/README.md)查询。

本页列出的 `outputs/checks/current/` 路径是当时输出位置；同名文件可能已被后续批次覆盖，不能据其现在的内容追认本批检查。

2026-10-24用户明确要求部署后，将[种植收益与独立加工模块](../plans/crop-planning-clarity.md)及同批筛选／规划分组的已验收正式index发布至个人girlskk/stardew-guide/main。owner.type=User；仅index提交ead03327a2dd2b3701e6b1602b2b2fc57006ce7d，其余本地未提交工作保留。

部署前独立审计通过：index42,000,711字节等当前功能基准，保留build物理精确75文件／57JSON，18正式报告与3gzip完整读回一致。最新crop-planning总账及559严格负控对应同一实际产物。沿用已接受功能与性能证据，没有重建或重跑，也没有假读已删除候选或651冻结副本。

首次官方Git Data blob接口以HTTP422拒绝过大输入，远端main未变；改用原生Git HTTPS的HTTP1.1／Schannel非强制推送，同一本地提交成功，前序失败仍保留在部署总账。没有修改产品字节、全局设置、策略或ACL。

[Pages运行40000870137](https://github.com/girlskk/stardew-guide/actions/runs/40000870137)成功。规范网址及[版本网址](https://girlskk.github.io/stardew-guide/?v=ead0332)均HTTP200，gzip实际解压42,000,711字节逐字节等本地正式、Git提交和基准；传输6,246,848字节。本次只做线上HTTPS完整文件核对，不新增线上浏览器／手机真机或性能承诺。

当前结果覆盖部署记录（当时输出：`outputs/checks/current/deployment-validation.json`），并更新本批总账（当时输出已退出：`outputs/checks/current/crop-planning-validation.json`）的后续publication与当前发布标记。无新临时文件需要清理，.build仍为原75份下一相关批次比较输入；退出条件保持下一接受批次整组替换，不成为产品运行或旧设置兼容路径。
