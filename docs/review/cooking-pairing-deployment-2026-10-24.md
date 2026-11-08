# 当前手册发布验收

> 类型：验收记录；适用：PC 单文件线上发布；状态：按原批次保留；执行结果见正文。

保留用途：当前手册发布验收的发布提交、线上读回与当时发布限制。文中的版本、数量、“当前”和命令只对应所述批次；项目现在的状态见[项目状态](../status.md)，现役规则从[架构入口](../architecture/README.md)查询。

本页列出的 `outputs/checks/current/` 路径是当时输出位置；同名文件可能已被后续批次覆盖，不能据其现在的内容追认本批检查。

2026-10-24用户明确要求“部署”后，将已验收的搭配详情、职业说明、设备标签及此前累计功能按原字节发布到个人girlskk/stardew-guide/main。已登录账号girlskk，仓库owner.type=User、默认main、Pages来源main根目录均实际确认。仅index.html提交05c118b1b36badf36f9f46a4e2bfbca3f4b5d003，其余已有未提交／未跟踪工作保留。

部署前独立只读审计通过：正式index23,554,658字节与完整功能基准一致；本批master、strict725（104.962秒）、cleanup身份一致；实际.build精确50份／38JSON与retained清单相同，15正式输出读回、12报告等保留输入、两gzip实际解压等完整bundle，5共同definition展开的10完整页及元数据等保留bundle。沿用已接受功能和性能，不重建、不重跑完整检查，不虚读已删除候选或冻结源。

沿原生Git HTTPS HTTP1.1／Windows Schannel执行非强制HEAD:main推送，ead0332推进至05c118b，exit0。暂存与提交均独立确认只有index，Git提交内容逐字节等正式文件及基准。推送后的原生ls-remote只读请求发生curl28连接重置；后续认证REST git/ref/heads/main明确返回同一05c118b提交，远端发布状态不依赖该失败读取。

[Pages运行40096197412](https://github.com/girlskk/stardew-guide/actions/runs/40096197412)completed/success，legacy Pages最新build为同一commit且built，无build错误。规范网址及[版本网址](https://girlskk.github.io/stardew-guide/?v=05c118b)均HTTP200，实际gzip解压23,554,658字节全部等本地正式、Git提交和基准；两次传输各3,099,345字节，读取分别2.977／3.020秒。只做当前线上HTTPS完整字节核对，不新增浏览器／真机或性能承诺。

结果覆盖当前部署记录（当时输出：`outputs/checks/current/deployment-validation.json`），并写入本批主台账（当时输出：`outputs/checks/current/cooking-pairing-presentation-validation.json`）的后续publication。没有新临时文件或构建缓存；.build继续精确保留本批50份比较输入，下次相关接受批次整组替换。原本地实现、功能与清理见[本批UI验收](cooking-pairing-presentation-2026-10-24.md)。
