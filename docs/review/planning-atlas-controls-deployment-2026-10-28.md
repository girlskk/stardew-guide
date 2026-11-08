# 统一手册与规划查询发布验收

> 类型：验收记录；适用：PC 单文件线上发布；状态：按原批次保留；执行结果见正文。

保留用途：统一手册与规划查询发布验收的发布提交、线上读回与当时发布限制。文中的版本、数量、“当前”和命令只对应所述批次；项目现在的状态见[项目状态](../status.md)，现役规则从[架构入口](../architecture/README.md)查询。

本页列出的 `outputs/checks/current/` 路径是当时输出位置；同名文件可能已被后续批次覆盖，不能据其现在的内容追认本批检查。

2026-10-28用户明确要求“部署”后，将已验收的完整手册原字节发布到个人girlskk/stardew-guide/main。GitHub插件与本机CLI均确认girlskk，owner.type=User；默认main，Pages为legacy、main根目录。前置e9f90ab30cd36997c3d252702129310fdd5197fc，提交74f088d03ed3f9416dc1d69f3ff0ef1f519a0dca只修改index.html，未暂存或提交其它源码、文档、配置与用户已有工作。

根代理发布前实读正式index24,719,054字节与完整基准一致，核验completion／current strict／cleanup同批完成；Git暂存及提交blob原字节等正式index，local HEAD与已fetch的origin/main一致。沿原生Git HTTPS、HTTP1.1及Windows Schannel执行非强制HEAD:main推送，exit0；推送后认证REST和GitHub插件均确认main为相同提交。

[Pages运行40608665236](https://github.com/girlskk/stardew-guide/actions/runs/40608665236)实际completed／success；最新Pages build为同一提交、built且error.message=null。规范网址及[版本网址](https://girlskk.github.io/stardew-guide/?v=74f088d)均HTTP200，完整gzip解压后24,719,054字节逐字节等正式index／完整基准／Gitblob；传输各3,804,687字节，实际完整读取分别3.242／2.980秒。只核本次线上HTTPS产物，不扩大浏览器、真机或性能承诺。

独立产物审计实际在提交和推送后完成，明确prePushGate=false，不冒称push前门禁；实际确认52物理保留／40JSON、12正式报告等保留输入、2gzip真实解压等完整bundle、12完整页面／装配等index展开及料理／战斗各2完整压缩模型。首次将strict.negativeCases整数误计为数组的只读消费者错误及修正简报保持；未将首次失败写成通过。263现役源及22语义／588料理／413战斗／猪证据沿用明确同批after身份，没有机械重读或访问已删候选／冻结源。

本次不重建、不重复已接受的72功能身份、28性能组和当前strict38模型／12页／12报告／26反例。没有新增临时文件、截图、备份包或hash机制；.build仍精确52份当前比较输入，根为work/.build/planning-atlas-controls/build2，下次接受批次整组替换。原生Git正常提交身份不构成额外文件哈希准备。

当前部署回执（当时输出：`outputs/checks/current/deployment-validation.json`）、独立产物核对（当时输出：`outputs/checks/current/deployment-readiness.json`）及本批完成记录（当时输出：`outputs/checks/current/planning-atlas-controls-completion.json`）分别保存实际发布、独立审计与后续部署身份。原本地功能／交付／清理见[实施验收](planning-atlas-controls-2026-10-28.md)，不改其原执行数字。
