# 综合图鉴与当前手册发布验收

> 类型：验收记录；适用：PC 单文件线上发布；状态：按原批次保留；执行结果见正文。

<!-- docs-evidence: {"../../outputs/checks/current/deployment-readiness.json":{"batch":"deployment-2026-11-06","recordedAt":"2026-11-06T14:16:47.541199+00:00","status":"passed"},"../../outputs/checks/current/deployment-validation.json":{"batch":"deployment-2026-11-06","startedAtUtc":"2026-11-06T14:18:04.615691+00:00","status":"passed","/commit":"57b22b1a08150b77d0ebf4713959e22fca5d958c","/startedAtUtc":"2026-11-06T14:18:04.615691+00:00"}} -->

保留用途：综合图鉴与当前手册发布验收的发布提交、线上读回与当时发布限制。文中的版本、数量、“当前”和命令只对应所述批次；项目现在的状态见[项目状态](../status.md)，现役规则从[架构入口](../architecture/README.md)查询。

可点击机器结果已核对其批次或构建归属；同名结果被后续覆盖时，应退出相应历史证据链接并保留原执行数字。普通代码路径只记录当时输出位置，不用后来同名结果追认本批检查。

2026-11-06，用户明确要求部署更新后的代码。本次将[综合图鉴与同批资料修复](comprehensive-catalogue-2026-11-06.md)已接受的 **28,965,105 字节**唯一 `index.html` 发布至个人仓库 `girlskk/stardew-guide`。当前提交为 [`57b22b1a08150b77d0ebf4713959e22fca5d958c`](https://github.com/girlskk/stardew-guide/commit/57b22b1a08150b77d0ebf4713959e22fca5d958c)，[规范网址](https://girlskk.github.io/stardew-guide/)与[版本网址](https://girlskk.github.io/stardew-guide/?v=57b22b1)均已完整读回，部署完成。

发布前，GitHub连接确认仓库owner.type为User且有push权限，本机认证账号为girlskk。Pages仍采用legacy、main分支根目录，未改发布设置。本地HEAD及远端main均为 `5f7ecb39f813636958f4e98ae9d249f95434cab6`。

发布门禁实读根index，与 `outputs/checks/current/functional-baseline/index.html` 全字节一致；独立只读复核确认接受目录 `work/.build/comprehensive-catalogue/build-accepted` 为52文件／40JSON／181,644,224字节，12正式报告逐字节等于接受报告。15正式输出及4基准长度匹配原交付回执；vanilla与modded的完整gzip分别真实解压为12,561,068及58,034,272字节，完整JSON等于对应bundle，未误将紧凑序列化与带空白raw JSON作字节比较。现役注册检查 `input-set`、`functional-content` 两项新执行通过，其余检查未选择。不重建、不重复原批次已经通过的浏览器及性能验收，不将其96功能／80性能样本记为本次新测。

原生 `git commit --only -- index.html` 只提交指定文件；新提交的changed-files实读仅index，提交blob、根index与功能基准完整字节相等。提交前后Git索引均628条，除index外627条逐项保持，其他Git状态保持。原生 `git push origin HEAD:main` 非强制推送成功，远端main读回为同一新提交。源码、配置和文档原有暂存及未提交工作未混入发布；发布后的指针文档仅在本地更新，不随index提交。

[Pages运行42232543467](https://github.com/girlskk/stardew-guide/actions/runs/42232543467)于2026-11-06 22:17:05创建、22:17:39完成（上海时间），build、deploy及report-build-status三个job均成功。Pages build1346500894状态为built，commit为 `57b22b1a08150b77d0ebf4713959e22fca5d958c`，错误为空。本次首跑成功，没有额外提交、重建请求或工作流修改。

完整线上读回采用现有系统HTTPS代理，保持证书验证。规范及版本网址均HTTP200／gzip，各实际传输4,968,350字节、解压28,965,105字节，分别耗时4.606及5.902秒。提交限定的raw网址HTTP200／gzip，传输4,850,696字节、解压同样28,965,105字节，耗时6.476秒。三份完整内容全部等于本地正式index、功能基准及提交blob。

读取过程中的网络问题单独记账：初次Python HTTPS查询因本机Python信任链校验失败停止；改用Windows证书验证的原生curl后，直接连接有一次状态查询reset、三次raw读取超时及一次规范网址读取超时。检查发现系统已有HTTPS代理，而原生curl默认未采用该配置；显式使用既有代理后，三份完整文件均正常读取。没有关闭证书验证、修改系统代理／Git全局设置或重新认证，不将传输失败记作权限或产品错误。

发布门禁、新执行两项检查和最终发布读回分别覆盖保存为 [deployment-readiness.json](../../outputs/checks/current/deployment-readiness.json)、deployment-checks.json（当时输出：`outputs/checks/current/deployment-checks.json`）[与deployment-validation.json](../../outputs/checks/current/deployment-validation.json)。当前52比较输入、原本地产品验收及已完成清理保持；不新增备份、恢复包、下载附件或hash机制。README、现役架构、迁移、维护清单、综合图鉴计划及review索引同步当前指针，仅执行适用的文档链接和Git状态核对。11-02发布记录继续作为原11-02计划引用的实际发布执行证据保留，其原始数字与失败／恢复身份不改写。
