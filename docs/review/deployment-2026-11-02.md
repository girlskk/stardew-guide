# 当前手册发布验收

> 类型：验收记录；适用：PC 单文件线上发布；状态：按原批次保留；执行结果见正文。

保留用途：当前手册发布验收的发布提交、线上读回与当时发布限制。文中的版本、数量、“当前”和命令只对应所述批次；项目现在的状态见[项目状态](../status.md)，现役规则从[架构入口](../architecture/README.md)查询。

可点击机器结果已核对其批次或构建归属；同名结果被后续覆盖时，应退出相应历史证据链接并保留原执行数字。普通代码路径只记录当时输出位置，不用后来同名结果追认本批检查。

2026-11-02用户明确要求部署后，将已验收的28,042,650字节唯一 `index.html` 发布到个人仓库 `girlskk/stardew-guide`。GitHub连接和本机CLI均确认账号 `girlskk`，仓库owner.type为User并具有push权限；Pages保持legacy、main分支根目录，不涉及公司组织。线上版本为 [`5f7ecb3`](https://github.com/girlskk/stardew-guide/commit/5f7ecb39f813636958f4e98ae9d249f95434cab6)。

产品依据为[综合图鉴前置修复验收](catalogue-prerequisites-2026-11-01.md)，不改变该批本地执行身份。本次发布门禁实读正式index并确认与完整功能基准全字节一致，同时核对52保留输入／40JSON、12报告和两完整bundle。gzip保存的是紧凑JSON，解压后的完整JSON数据与保留bundle一致；它与带空白的raw JSON不是同一字节序列。门禁曾误用原字节断言，在提交前停止，修正检查消费者后通过；没有修改产品或基准。本次不重建，不重复已通过的产品、浏览器或性能检查，不把原72浏览器组及8组40性能样本记为本次新测。

提交前本地HEAD和远端main均为 `570318957dcd7a6a66a7117f543fed2f26ebb64b`。原生 `git commit --only -- index.html` 只提交指定文件，新提交为 `5f7ecb39f813636958f4e98ae9d249f95434cab6`。提交blob与正式index和功能基准全字节相等。Git索引提交前后均为628条记录，其中index条目更新为新blob，其余627条逐项全字节保持；其他Git状态不变，没有将源码、配置或文档工作一并提交。

原生Git连接曾发生connection reset及连接超时；随后HTTP1.1／Windows Schannel推送也因连接重置失败。未将传输失败称为权限问题，也未改Git全局设置或重新登录。通过认证GitHub Git Data API上传同一blob、tree和commit，其原生对象身份均与本地提交一致；保留原生author／committer信息。main更新以预期父提交 `570318957dcd7a6a66a7117f543fed2f26ebb64b` 和 `force:false` 校验通过，确认更新时远端仍以该提交为父；更新后远端main读回为 `5f7ecb39f813636958f4e98ae9d249f95434cab6`。公开raw commit实际HTTP200／gzip，传输4,725,491字节、解压28,042,650字节，完整内容等于本地正式index、功能基准及提交blob。

[首个Pages运行41332862465](https://github.com/girlskk/stardew-guide/actions/runs/41332862465)于2026-11-02 01:43:29（上海时间）以failure结束，没有产生jobs或check-runs。CLI给出笼统workflow-file提示，但仓库采用平台生成的legacy Pages流程，GitHub没有提供可核实的具体失败原因；没有据此修改项目工作流。查询时Git、API、Actions和Pages状态正常，没有待批准部署。随后通过官方 `POST repos/girlskk/stardew-guide/pages/builds` 为同一main提交请求一次重建，没有额外提交或Pages设置变更。

[最终Pages运行41333023862](https://github.com/girlskk/stardew-guide/actions/runs/41333023862)于2026-11-02 01:44:42创建、01:45:09完成，build、deploy和report-build-status均成功。Pages build1332821130状态为built，commit为 `5f7ecb39f813636958f4e98ae9d249f95434cab6`，错误信息为空。首跑失败和同提交重建成功分别保留实际执行身份。

[规范网址](https://girlskk.github.io/stardew-guide/)和[版本网址](https://girlskk.github.io/stardew-guide/?v=5f7ecb3)均实际HTTP200／gzip，耗时分别4.323秒和6.868秒；各传输4,841,144字节、解压28,042,650字节。两份完整线上原字节均等于本地正式index、功能基准和本地提交blob，部署完成。

发布门禁和线上读回分别记录在deployment-readiness.json（当时输出：`outputs/checks/current/deployment-readiness.json`）及deployment-validation.json（当时输出：`outputs/checks/current/deployment-validation.json`）。当前52比较输入、原本地验收和清理状态保持；本次不创建备份、恢复包、截图或新hash机制。发布后的README、架构当前指针和本记录只做文档链接核对，不触发产品重建，也不随本次index提交发布。

两份通用部署回执现已由 deployment-2026-11-06 覆盖；原路径只作本次历史发布追溯，本文不引用后来回执证明 11 月 2 日的执行。
