# 项目文档

这里按接手者的任务组织文档。先了解产品，再运行需要修改的端；历史计划和验收记录按明确用途查阅。

## 第一次接手

1. [项目首页](../README.md)：项目用途、各端入口和快速命令。
2. [产品范围](product.md)：功能地图、原版与 Mod、各端边界。
3. [当前状态](status.md)：已实现、已验收、已发布及尚未完成的内容。
4. [开发环境](development/setup.md)：依赖、来源数据和本机准备。
5. [系统架构](architecture/README.md)：数据如何成为 PC 手册和手机产物。

## 按任务阅读

| 要做的事 | 操作入口 | 需要理解的合同 |
| --- | --- | --- |
| 运行或修改 PC | [PC 开发](development/pc.md) | [源码职责](architecture/repository-layout.md)、[PC UI](architecture/ui-standards.md) |
| 运行或修改手机 | [手机开发](development/mobile.md) | [独立手机合同](architecture/mobile-development.md) |
| 修改数据来源或规则 | [数据生产](architecture/data-pipeline.md) | [来源工具](architecture/source-tools.md)、对应领域合同 |
| 修改实体详情 | [实体详情](architecture/entity-details.md) | [轻量描述](architecture/entity-descriptor.md)、[局部条件](architecture/conditional-detail-controls.md) |
| 修改状态或异步行为 | [全局条件](architecture/global-conditions.md) | [页面启动](architecture/page-startup.md)、对应端／领域状态 |
| 选择需要执行的检查 | [检查指南](development/testing.md) | 变更所属合同和真实产物范围 |
| 构建交付或发布 | [交付与发布](development/release.md) | [当前状态](status.md)、实际目标验收记录 |
| 清理失效文件 | [唯一清理流程](architecture/cleanup-execution.md#单一维护入口) | [文档退出规则](standards/documentation.md#内容退出与文件清理) |
| 写入或整理文档 | [文档维护规范](standards/documentation.md) | [执行约束](../AGENTS.md) |
| 找下一步工作 | [计划索引](plans/README.md) | [当前缺口](status.md#尚未关闭的工作) |
| 查询某次执行证据 | [验收索引](review/README.md) | 历史结果只证明原批次 |

## 如何判断文档效力

- 产品范围描述用户能力；status 维护当前实现和交付入口。
- 架构与规范描述正在采用的约束；计划说明尚未完成的工作。
- 验收记录描述实际执行及限制，不能替代现役合同。
- 旧共同手机呈现与独立 H5／微信是不同实现；不要互套运行状态或验收范围。
- 文档新增、原位更新、链接核验和清理均遵守[文档维护规范](standards/documentation.md)。
