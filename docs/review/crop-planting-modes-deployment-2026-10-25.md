# 作物种植模式发布验收

> 类型：验收记录；适用：PC 单文件线上发布；状态：按原批次保留；执行结果见正文。

保留用途：作物种植模式发布验收的发布提交、线上读回与当时发布限制。文中的版本、数量、“当前”和命令只对应所述批次；项目现在的状态见[项目状态](../status.md)，现役规则从[架构入口](../architecture/README.md)查询。

本页列出的 `outputs/checks/current/` 路径是当时输出位置；同名文件可能已被后续批次覆盖，不能据其现在的内容追认本批检查。

2026-10-25用户明确要求“部署”后，将已验收的每季新种／跨季连续种植、明确日期含义及此前累计功能按原字节发布到个人girlskk/stardew-guide/main。登录girlskk、仓库owner.type=User、默认main及Pages来源main根目录均实际确认。仅index.html提交e9f90ab30cd36997c3d252702129310fdd5197fc，其他原有未提交／未跟踪源码、文档和配置保留。

部署前独立只读审计10.973秒通过：正式index23,556,200字节逐字节等完整基准；master、strict725与cleanup身份一致；.build物理精确50份／38JSON，等retained清单。15正式输出实读、12报告等保留输入、两gzip实际解压等完整bundle；从实际index的540片段及5共同definition展开10完整页，等保留bundle；来源与结构元数据实际计数一致。沿用已接受功能和性能，不重建或重跑完整套件，不读取已删除候选／冻结源。

原生Git沿HTTPS HTTP1.1／Windows Schannel执行非强制HEAD:main推送，05c118b推进至e9f90ab，exit0。暂存和提交独立确认只有index，Git blob逐字节等正式及基准。认证REST git/ref/heads/main返回同一完整提交。

[Pages运行40127805536](https://github.com/girlskk/stardew-guide/actions/runs/40127805536)completed/success；legacy Pages最新build为同一提交且built，无build错误。规范网址及[版本网址](https://girlskk.github.io/stardew-guide/?v=e9f90ab)均HTTP200，实际gzip解压23,556,200字节全部等本地正式、Git及基准；传输各3,099,863字节，完整读取分别2.324／2.095秒。只做本次线上HTTPS完整字节核对，不新增真机、浏览器或性能承诺。

结果覆盖当前部署记录（当时输出：`outputs/checks/current/deployment-validation.json`），并写入本批主台账（当时输出：`outputs/checks/current/crop-planting-modes-validation.json`）的后续onlineDeployment。没有新增临时文件或构建缓存，.build继续精确保留work/.build/crop-planting-modes/build2的50份比较输入，下次相关接受批次整组替换。本地实现和验收见[种植模式验收](crop-planting-modes-2026-10-24.md)；2026-10-24原功能与清理保持原执行身份。
