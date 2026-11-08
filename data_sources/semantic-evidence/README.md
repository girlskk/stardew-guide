# 游戏与 Mod 规则证据

当前清单登记规则核对所需的22份C#原文，按 `game/` 与 `mods/` 组织。目录名称说明用途；游戏和插件版本、稳定证据ID、具体用途及代码读取者见 `manifest.json`。R1原字节迁入的23份是历史事实；B47移除四季野生种子组合后，game.crop失去唯一消费者，从有效清单退出，`game/Crop.cs`物理文件已按本批统一清单删除。清单退出与实际删除分别记录，不把待清理文件计作有效证据，不升级快照或修改其余证据字节。

`runtime-verification` 的 Object、Utility 两份由生成代码读取，已有规则与固定校验继续执行；其余20份标记为 `manual-rule-reference`，用于所列规则的独立核对，不冒称构建直接读取。其中 `game.object-data-definition` 的 CreateFlavored* 构造与 `game.object` 的 GetObjectDisplayName 由料理纯规则及显示适配消费其已核实语义，定点测试通过公开证据适配按稳定ID核对相应原文；纯规则本身不读取C#文件。普通对象、茶苗制作材料及配方仍保留在真实资产输入中，不因组合查询功能退出而删除。

生产入口通过 `stardew_guide.data.semantic_evidence` 公开数据适配读取稳定ID，显式传入 SOURCE 根；当前兼容入口由 `guide_context` 提供。缺清单、未知ID或缺证据明确失败，不回退旧 audit/decompiled 目录。`STARDEW_GUIDE_DATA` 只选择主JSON快照，不能替代 SOURCE 下的本语义包和设备/木本补充来源。

原游戏与Mod来源文本继续只在本地保存，不作为Python/JavaScript源码执行。来源更新需在独立快照升级批次核对；结构迁移不得更改版本。规则消费者退役或有经验证的同版本替代证据后再删除对应项，不按采集日期判断用途。
