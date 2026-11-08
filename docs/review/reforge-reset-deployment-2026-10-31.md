# 最新重铸资料与交互发布

> 类型：验收记录；适用：PC 单文件线上发布；状态：按原批次保留；执行结果见正文。

保留用途：最新重铸资料与交互发布的发布提交、线上读回与当时发布限制。文中的版本、数量、“当前”和命令只对应所述批次；项目现在的状态见[项目状态](../status.md)，现役规则从[架构入口](../architecture/README.md)查询。

2026-10-31用户明确要求部署后，发布已验收的24,776,252字节唯一index。GitHub连接与本机CLI均确认为girlskk，仓库girlskk/stardew-guide的owner.type为User，具有push权限；Pages维持legacy／main根目录，不涉及公司组织。

前置远端与本地HEAD均为74f088d03ed3f9416dc1d69f3ff0ef1f519a0dca。原暂存为空，仅暂存和提交index.html，新提交570318957dcd7a6a66a7117f543fed2f26ebb64b。暂存及提交blob均逐字节等正式index和完整基准；其它已有源码、配置、文档和未跟踪工作保留。本机gh不在PATH，沿现役Git credential配置找到其确切工具路径使用，没有另装工具或重新登录。

独立prePushGate实际在推送前通过，3.280秒，原生ls-remote确认远端仍为父提交；实读52保留／40JSON、12报告、两完整bundle gzip解压、12页装配／580资源绑定、料理6及战斗10四份实际载荷。完成、正式strict、cleanup为reforge-reset同批通过；425来源闭包沿同批after明确继承，不重新读取已删候选或526冻结副本，也不重建／重复功能性能。

使用原生Git HTTPS、HTTP1.1／Windows Schannel非强制HEAD:main推送，exit0。认证REST确认main为5703189；公开raw commit完整gzip解压24,776,252字节逐字节等本地，传输3,730,159字节／3.769秒。未修改Git全局设置；原生Git正常提交身份不构成额外文件hash准备。

[首次Pages运行41101176881](https://github.com/girlskk/stardew-guide/actions/runs/41101176881)的build成功、deploy被取消，2026-10-31 02:01:54（上海时间）结束，GitHub未提供具体取消原因。10:40:10调用rerun-failed-jobs，HTTP201接受；随后约8分钟仍无作业。普通cancel和官方force-cancel各一次均HTTP409，明确返回“Cannot cancel a workflow re-run that has not yet queued.”；查询接口同时仍显示queued，没有待批准部署请求。此为平台状态冲突，不称权限错误，也未更改设置或持续重复取消。

10:48:11通过[官方Pages构建接口](https://docs.github.com/en/rest/pages/pages#request-a-github-pages-build)请求发布同一main提交，无额外提交；[最终Pages运行41161605840](https://github.com/girlskk/stardew-guide/actions/runs/41161605840)的build、deploy、report-build-status全部成功，10:48:48结束，Pages最新build1328777549为built、commit5703189、error为空。原重试记录在最终读回时仍显示queued，取消接口不能终止；已成功上线的交付不依赖该记录，也不为清除记录修改仓库设置。

[规范网址](https://girlskk.github.io/stardew-guide/)与[版本网址](https://girlskk.github.io/stardew-guide/?v=5703189)均实际HTTP200／gzip，分别2.344／2.141秒，传输均3,833,345字节、解压均24,776,252字节；完整原字节均等正式index、功能基准及提交blob。远端main再次确认为570318957dcd7a6a66a7117f543fed2f26ebb64b。部署已完成，原本地验收数字及清理状态保持其执行身份。

本次没有创建缓存、截图、备份、恢复包或新hash机制；.build保持当前52比较文件。发布、独立门禁及本轮原本地功能记录分别见outputs/checks/current/deployment-validation.json、deployment-readiness.json及reforge-reset-completion.json。
