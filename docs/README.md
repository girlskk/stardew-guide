# 项目文档

先选你现在要做的事。产品范围、当前进度、操作步骤和历次执行都有各自的入口。

## 第一次接手

- 想直接打开手册或运行预览，去[项目首页](../README.md#产品入口)。首次构建先看[环境与来源准备](development/setup.md)。
- 想了解各端能做什么，去[产品范围](product.md)。想确认哪些已实现、验收或发布，去[当前状态](status.md)。
- 想知道接下来具体有什么工作，直接看[尚未关闭的工作](status.md#尚未关闭的工作)。专题的实施范围和完成条件见[现行计划](plans/README.md#现行计划)。

## 按任务阅读

| 要做的事 | 操作入口 | 需要理解的合同 |
| --- | --- | --- |
| 编写、格式化或审查任意语言的代码 | [全项目书写规范](standards/code-style.md) | [工具安装](development/setup.md#代码书写工具)、[运行检查](development/testing.md#源码格式与可读性) |
| 按功能定位数据、计算或页面 | [按功能找源码](architecture/repository-layout.md#按功能找源码) | [领域与公共合同](architecture/README.md#领域与公共合同索引) |
| 运行或修改 PC | [PC 开发](development/pc.md) | [PC 运行时](architecture/pc-runtime.md)、[PC UI](architecture/ui-standards.md) |
| 运行或修改手机 | [手机开发](development/mobile.md) | [独立手机合同](architecture/mobile-development.md) |
| 修改数据来源或规则 | [数据生产](architecture/data-pipeline.md) | [来源工具](architecture/source-tools.md)、对应领域合同 |
| 修改实体详情 | [实体详情](architecture/entity-details.md) | [轻量描述](architecture/entity-descriptor.md)、[局部条件](architecture/conditional-detail-controls.md) |
| 修改状态或异步行为 | [全局条件](architecture/global-conditions.md) | [页面启动](architecture/page-startup.md)、对应端／领域状态 |
| 新增、移动或退出测试 | [测试组织与维护规范](standards/test-organization.md) | 变更所属合同、实际执行入口与产物范围 |
| 选择需要执行的检查 | [检查指南](development/testing.md) | [测试分层和交付要求](standards/test-organization.md) |
| 构建交付或发布 | [交付与发布](development/release.md) | [当前状态](status.md)、实际目标验收记录 |
| 决定构建输出、检查回执和临时夹具放在哪里 | [构建产物的归属与生命周期](architecture/repository-layout.md#构建产物的归属与生命周期) | [维护清单](architecture/maintenance-inventory.md) |
| 清理失效文件或空来源目录 | [唯一清理流程](architecture/cleanup-execution.md#单一维护入口) | [文档退出规则](standards/documentation.md#内容退出与文件清理) |
| 写入或整理文档 | [文档维护规范](standards/documentation.md) | [执行约束](../AGENTS.md) |

## 追溯历史

- 查过去为什么采用某个方案、当时的范围或性能预算，去[历史计划与决策](plans/README.md#历史计划与决策)。
- 查某批实际构建、验收、发布或清理，去[验收与审查记录](review/README.md)。每份记录对应当时的输入、产物和验证范围。
- 查今天采用的接口、规则或生命周期，去[系统架构](architecture/README.md)及对应领域合同。
