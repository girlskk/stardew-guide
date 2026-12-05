# 公共游戏数据

本目录保存当前已验收的原生事实、作者内容、规则证据和图像。每个稳定来源身份在其适用范围内只维护一份。路径按来源与用途组织，采集日期留在来源元数据，版本用于追溯与校验。平台、调用模块和个人存档不参与来源选择。

- `assets/manifest.json`：唯一原生资产索引、作者来源和明确条件。`game/`是原生游戏定义，`content/`是已核实内容定义，`mods/`保留作者内部相对路径及原生UniqueID。
- `evidence.json`：稳定证据ID、用途和真实消费者。完整成员IL只在`semantics/native-methods.json`保存，有限投影只引用完整签名。
- `icons/manifest.json`：qualified原生实体与派生图身份、真实变体和默认图像。调用端只生成自己的资源分包，不改变公共原图。
- `catalogues/`：真实适配器所需的显式来源选择。原生资产用`assetRef:{id,origin}`，不复制唯一资产索引中的物理路径。
- `facts/`、`locations/`、`localization/`、`textures/`：已核实结构化事实、地图关系、有限本地化和实际采集仍消费的纹理证据。

候选更新先在 `.build/` 暂存。同版本有限补采按原生 ID 融合，来源升级在稳定路径更新已核实的替换范围和引用。未知库存、随机数量、颜色及条件效果以候选、规则或未知表达。

维护合同和操作见[数据生产](../docs/architecture/data-pipeline.md)及[来源工具](../docs/architecture/source-tools.md)。本目录的完整原生资产及C#证据可能只在本地准备，Git清单不代表可以重新分发游戏数据。
