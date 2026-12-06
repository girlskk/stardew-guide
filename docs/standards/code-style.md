# 全项目代码书写与可读性规范

> 类型：规范；适用：PC、手机、共享核心、数据生产、工具、测试、配置和文档示例；状态：已批准，现役。

人工维护的源码首先要便于阅读、逐项核对和修改。压缩交给构建阶段。新写和修改的代码遵守本页，存量问题按影响范围整理。安装见[开发环境](../development/setup.md#代码书写工具)，执行见[检查指南](../development/testing.md#源码格式与可读性)，实际覆盖和欠项见[项目状态](../status.md)。手机与共享核心另遵守[代码与协作规范](coding.md)。

## 怎样选用规范

先保证语言语义、业务规则和[架构合同](../architecture/README.md)，再执行本页明确的项目选择。未特别规定的写法沿用对应社区惯例。具体排版交给锁定版本的工具，避免多个工具对同一处空格或断行给出相反要求。外部指南作为依据，升级工具或改变选项时一并审查输出差异。

| 范围 | 依据 | 空格缩进 | 目标列宽 | 项目执行方式 |
| --- | --- | ---: | ---: | --- |
| Python、类型存根 | [PEP 8](https://peps.python.org/pep-0008/)、[PEP 257](https://peps.python.org/pep-0257/)、[Black 风格](https://black.readthedocs.io/en/stable/the_black_code_style/current_style.html) | 4 | 88 | [Ruff](../../ruff.toml) 排版和静态检查 |
| JS、JSX、MJS、CJS | [Google JS](https://google.github.io/styleguide/jsguide.html)、[Airbnb](https://github.com/airbnb/javascript) | 2 | 80 | [Prettier](../../.prettierrc.json) 和 [ESLint](../../eslint.config.mjs) |
| TS、TSX、模块与类型声明 | [Google TS](https://google.github.io/styleguide/tsguide.html)、[React](https://react.dev/learn/conditional-rendering)、[typescript-eslint](https://typescript-eslint.io/users/what-about-formatting/) | 2 | 80 | 同 JS，适用范围另做类型和 Hooks 检查 |
| HTML、Python 和手机入口模板 | [HTML 标准](https://html.spec.whatwg.org/)、[Google HTML/CSS](https://google.github.io/styleguide/htmlcssguide.html) | 2 | 80 | 人工排版和[模板检查](../../tools/checks/check_template_style.py) |
| CSS、SCSS | 同上及 [Sass 嵌套](https://sass-lang.com/documentation/style-rules/#nesting) | 2 | 80 | Prettier 和 [Stylelint](../../stylelint.config.mjs) |
| PowerShell 脚本、模块、设置 | [社区指南](https://github.com/PoshCode/PowerShellPracticeAndStyle)、[微软解析说明](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.core/about/about_parsing) | 4 | 100 | [PSScriptAnalyzer 规则](../../tools/checks/PSScriptAnalyzerSettings.psd1) 和人工换行 |
| 人工维护 JSON | [RFC 8259](https://www.rfc-editor.org/rfc/rfc8259.html) | 2 | 80 | Prettier，严格 JSON 语法 |

列宽是排版目标。Python 选用 Ruff 默认 88，前端延续 Prettier 80，PowerShell 为长命令留出空间。数值是本项目选择。通用编辑设置见 [EditorConfig](../../.editorconfig)。保留有语义的空白、编码、BOM 和文件换行约定，遵守[资源文本约定](../../.gitattributes)，不全仓转换行尾。

## 必须做到

1. **逐行表达操作。** 每条独立语句单独书写。禁止手工压缩函数、循环、分支、回调和测试。多步操作完整展开。简单表达式、短回调、短数组和坐标可单行。即使未到目标宽度，也要拆开不同操作。
2. **让结构可见。** 父子层级一致缩进。参数、字段、条件、链式调用按语义断行。复杂业务映射逐项排列，展开的并列项通常各占一行，结束括号按语言规则对齐。不要用大段空格维持脆弱的列对齐。
3. **按阶段分段。** 用空行区分读取、筛选、计算、装配、更新等阶段，紧密相关的语句连续书写。避免每行都空一行。复杂判断用明确分支、命名条件或提前返回。提取前核对短路求值、空值保护和副作用。
4. **让公式可验算。** 区分单份、总计、单位时间、概率与倍率。用有含义的中间量表明成本、收入、取整时机和单位，保留精度及运算顺序。关联仍用原生 ID。公共接口注明条件、单位、空值和适用范围。注释解释规则来源、原因和特殊限制，随实现更新。
5. **保持职责清楚。** 函数名概括实际操作。按职责组织文件，跨层逻辑放回已有所有者。多处嵌套判断、长模板字符串和巨型回调即使自动排版通过也要复核。不要仅为缩短文件或函数拆出没有独立含义的包装。
6. **测试和工具同样执行。** 测试名称说明场景和预期，准备、操作、断言分段，独立断言分行，预期记录逐项可查。浏览器操作按交互顺序展开。内嵌脚本、模板片段、文档代码块按内容所属语言书写，同时保护宿主的转义和空白。

例如，下面的展示函数把多步操作和两个独立判断挤在一起，读者很难分别核对。

```js
function summary(row) { const profit = row.revenue - row.cost; return row.days > 0 ? row.enabled ? profit / row.days : null : null; }
```

若这些字段是普通数值和布尔事实，可以把不适用条件与计算分开。

```js
function profitPerDay(row) {
  if (!(row.days > 0) || !row.enabled) {
    return null;
  }

  const netProfit = row.revenue - row.cost;
  return netProfit / row.days;
}
```

## 各语言的书写选择

项目自写注释和 Python 文档字符串使用中文。注释要求适用于源码、模板、配置、测试和文档示例。代码标识符、工具指令、模板标记及必须逐字引用的内容保留原文。

- **Python** 使用 `snake_case` 函数和变量、`PascalCase` 类、`UPPER_SNAKE_CASE` 常量。标准库、第三方、项目导入分组，注意有副作用的导入顺序。模块级函数和类之间空两行，方法之间空一行。长条件和调用优先括号续行，复杂推导式改为清楚的循环。公共说明遵循 PEP 257，长注释自然分行。
- **JS 与 TS** 控制体加大括号，非空语句块展开。每次声明一个变量，优先 `const`，需重新赋值时用 `let`。变量和函数用 `camelCase`，类、类型、组件用 `PascalCase`。保留语句分号，双引号优先，合法多行尾逗号交给 Prettier。简单二选一可内联，避免嵌套三元。复杂类型、联合分支和记录按字段展开，重复的业务类型命名，简单局部值可推断。
- **React 与 Taro** 短标签可单行。复杂组件展开属性与子节点，多步骤事件使用命名处理函数。将复杂条件和文案准备移出 JSX，领域计算留在领域层。遵守 Hooks 顺序、订阅释放和状态所有权。
- **HTML** 块、列表和表格按节点层级展开，复杂标签逐属性排列。简单行内文本保留必要空白。核对 Python 占位符、手机入口插值、文本节点、转义、脚本内容和保留空白的元素。
- **CSS 与 SCSS** 每个独立规则块分段，并列选择器分行，每个声明独占一行并保留分号。复杂背景、网格、媒体查询按层次展开。新声明按布局、尺寸、文字、视觉和交互等职责组织。保留覆盖、回退、简写及层叠顺序。SCSS 尽量浅嵌套，核对编译后的选择器。
- **PowerShell** 使用完整命令名，函数采用 `Verb-Noun`。条件在括号内按项换行，管道按阶段分行，多参数调用优先用参数表展开，避免行尾反引号。保持参数绑定、错误处理和保护条件的执行顺序。由 Windows PowerShell 5.1 读取的含非 ASCII 字符的脚本使用带 BOM 的 UTF-8。
- **命令诊断输出** 直接在执行工具中查看一次性检索结果。PowerShell 中无需查看的输出写入 `$null` 或通过 `Out-Null` 丢弃。确需后续比较或验收的输出按[构建产物的归属](../architecture/repository-layout.md#构建产物的归属与生命周期)指定普通文件。重定向以及 `Set-Content`、`Out-File`、`Tee-Object` 等写文件命令的目标禁止使用 `CON`、`NUL` 等 Windows 设备名。
- **配置和文档** JSON 对象按字段展开，短数组可同行，不添加注释或尾逗号，不擅自重排记录。TOML、INI 按区段组织。Markdown 正文按语义分段，图表按节点和关系组织，遵守[文档维护规范](documentation.md)。

## 审查、例外与新增语言

超过 120 字符重点看，超过 200 的普通逻辑优先拆解。统一入口按 Unicode 字符计数提醒，另看中文等内容的实际显示宽度。控制嵌套超过三层时检查能否简化。以上是审查提示，不设机械的函数行数、文件长度或嵌套硬门槛。

不可合理拆分的原生 ID、URL、正则、精确文本、编码数据和固定测试样本可局部例外。需要抑制工具规则时限定最小范围，说明原因。生成页面、打包资料、依赖锁文件、第三方代码、原始证据和机器结果按各自合同维护。人工维护的源码即使生成单文件交付也要保持清晰。

新增语言或源码类型时，同批明确社区依据、排版参数、工具版本、实际检查入口、人工核对项及例外。工具无法解析的嵌入内容必须人工审查。纯排版与调整求值、职责或接口的重构分别核对。按影响重建并验证真实产物，格式检查不能代替功能验收。
