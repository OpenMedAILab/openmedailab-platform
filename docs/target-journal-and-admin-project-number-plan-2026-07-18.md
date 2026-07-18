# 目标期刊展示与课题管理编号优化实施计划

生成日期：2026-07-18
基准分支：`dev`（调研时 HEAD：`a057c65`）
文档状态：已完成独立校验，必须修订项已采纳
任务性质：实施计划，不包含本轮代码实现

## 1. 目标与产品口径

本次只完成两个用户可感知的小更新：

1. 每个课题必须有“目标期刊”。未填写或只填写空白字符时统一使用默认值 `医学3区`；手动填写后按去除首尾空白后的原文保存和展示。
2. 管理端“课题管理”列表将课题编号并入课题名称，统一显示为 `T0001: 课题名称`，移除名称下方单独显示编号的小字。

目标期刊在公开课题卡标题区域展示为：

```text
T0001: 课题名称                         目标期刊：医学3区
```

桌面端与课题标题同一视觉行、右对齐、红色强调。窄屏空间不足时允许在同一标题区域内换到下一行，但仍保持右对齐，不得发生横向滚动、遮挡或内容裁切。

## 2. 已确认的代码现状

### 2.1 目标期刊已有数据链路

当前仓库已经存在 `Project.target_venue`，不应新增 `target_journal`、`journal` 等同义字段：

- `projects/models.py:73`：`target_venue = models.CharField(max_length=255, blank=True)`，当前没有默认值。
- `projects/migrations/0010_project_project_progress_project_target_venue_and_more.py`：已创建该字段，历史数据允许空字符串。
- `api/ninja_api.py:243-260`：`ProjectWriteRequest` 已接收 `target_venue`。
- `api/ninja_api.py:5261-5318`：已有去首尾空白和 255 字符上限校验，但空值仍保存为空字符串。
- `projects/importing.py:133-163`：JSON、管理员和普通用户创建/更新最终都经过 `normalize_project_item()`。
- `api/serializers.py:147-177`：公开列表、详情、管理列表等共用的 `project_summary_payload()` 已返回 `target_venue`。
- `api/ninja_api.py:3719-3830` 与 `3916-3946`：内容备份导出/恢复已包含 `target_venue`，但恢复空值时仍写入空字符串。
- `frontend/src/projectJsonImport.js`：JSON 导入已允许 `target_venue`，并校验 255 字符上限。

结论：本次复用现有字段和 API，只补齐默认值、历史数据回填、表单提交与展示，不新增接口。

### 2.2 前端表单当前漏传目标期刊

`frontend/src/main.js` 中以下位置目前没有 `target_venue`：

- `emptyProjectForm()`：新增课题表单初始状态。
- `projectToForm()`：编辑课题时的字段回填。
- `projectFormPayload()`：管理员和普通用户共用的保存 payload。
- 管理员课题新增/编辑弹窗。
- 普通用户“我的上传”新增/编辑弹窗。

因此，即使后端已有字段，当前表单仍不能稳定手动维护该值。

### 2.3 公开课题卡标题

- `frontend/src/main.js:6597-6627`：公开课题卡标题目前只有 `projectCardTitle(project)`。
- `frontend/src/main.js:9224-9227`：`projectCardTitle()` 已统一输出 `T0001: 标题`。
- `frontend/src/styles.css:1160-1165`、`1269-1293`：已有标题换行和链接样式。
- `frontend/src/styles.css` 已有 `980px`、`640px`、`380px` 响应式断点。

目标期刊应在这一处公开课题卡标题区域新增，不恢复已移除的旧课题详情模块，也不新增第二套详情入口。

### 2.4 管理端课题编号

`frontend/src/main.js:7799-7812` 当前结构为：

```html
<strong>{{ project.title }}</strong>
<small>{{ topicCode(project) }}</small>
```

本次改为复用 `projectCardTitle(project)`，输出 `T0001: 课题名称`，并删除该单元格中的独立 `<small>` 编号。编号规则继续使用既有四位格式 `T0001`，不改数据库 `topic_id`，也不改搜索、排序和自动编号逻辑。

## 3. 设计规范

本节按 `ui-ux-pro-max` 的可访问性、视觉层级与响应式规则约束实现。

### 3.1 公开课题卡标题行

建议结构：

```html
<div class="project-title-row" data-testid="project-title-row">
  <h3>...现有课题标题链接...</h3>
  <span class="project-target-venue" data-testid="project-target-venue">
    目标期刊：{{ projectTargetVenue(project) }}
  </span>
</div>
```

布局要求：

- 桌面与平板宽度下采用“左侧标题占剩余空间、右侧期刊限宽”的两列布局。
- 标题与期刊按文字基线或等价的顶部容差对齐，形成截图要求的同一视觉行。
- 期刊右边缘与课题卡正文右边缘对齐，标题与期刊之间至少保留 16px 间距。
- 期刊允许换行，最长 255 字符时不得撑破卡片。
- `640px` 以下改为一列：标题在上，目标期刊在下且右对齐；不得为了强行同一物理行而压缩标题或制造横向滚动。
- 不使用绝对定位，避免与创建者、点赞/关注统计、关系角标发生遮挡。
- 不改变标题链接的点击区域、路由和键盘焦点样式。

视觉要求：

- 文案必须包含“目标期刊：”，不能只用红色表达语义。
- 使用语义色变量，例如新增 `--target-venue: #b42318`；该颜色对白底对比度约为 `6.57:1`。不直接使用当前 `--red: #ef4444`，因为后者对白底约为 `3.76:1`，不足以承载小号正文。
- 正常文字与白色背景对比度必须不低于 WCAG AA `4.5:1`。
- 建议字号 14px、字重 700-800；视觉权重低于 20px 的课题标题，但明显高于摘要正文。

### 3.2 管理端课题名称单元格

- 直接显示 `{{ projectCardTitle(project) }}`。
- 使用一个 `<strong>` 承载完整文本，不再渲染独立编号 `<small>`。
- 保留现有自动换行；长编号/长标题不得覆盖主题、阶段、状态或操作列。
- 手机端表格转单列卡片时，完整名称仍是该行第一段主要信息。
- 不调整“任务管理”列表中的独立编号列；该页面不在本次截图需求范围内。

## 4. 严格实施步骤

### 阶段 A：统一默认值语义与数据迁移

#### A1. 定义单一后端默认值

修改 `projects/models.py`：

- 定义可复用常量 `DEFAULT_TARGET_VENUE = "医学3区"`。
- 将 `Project.target_venue` 的模型默认值设为该常量，继续保留 `max_length=255`。
- 提供统一的规范化函数或等价单点逻辑：`None`、空字符串、全空白字符串均返回 `医学3区`；非空值去除首尾空白后原样返回；规范化后超过 255 字符时抛出明确的领域校验错误。

约束：

- 不把 `医学3区` 写散到多个后端函数。
- 不增加新字段，不改变 `target_venue` 的 API 名称。
- 手动填写的中英文、分区、期刊全名均允许，只执行去首尾空白和 255 字符限制。

#### A2. 新增 schema/data migration

在 `projects/migrations/` 新增 `0017_project_target_venue_default.py`（以当前最新 `0016` 为依赖）：

- `AlterField`：写入模型默认值 `医学3区`。
- `RunPython`：将历史 `target_venue` 为 `NULL`（防御性）、空字符串或全空白字符串的课题回填为 `医学3区`。
- 已有非空自定义值必须保持不变。
- 数据回填反向迁移使用 no-op；不得把值为 `医学3区` 的记录全部清空，因为无法区分默认生成和用户手动填写。
- 迁移中的回填函数必须自包含，不能导入未来可能变化的运行时代码；通过 Python `strip()` 识别空格、Tab、换行和 Unicode 空白。

部署前必须备份数据库。迁移完成后验证空/空白记录数量为 0。

#### A3. 覆盖所有写入入口

修改 `projects/importing.py`、`api/ninja_api.py`：

- `normalize_project_item()` 使用统一规范化与长度校验逻辑，保证管理员创建、普通用户创建、JSON 导入、`import_project_bundle` 管理命令和更新行为一致。
- `validate_admin_project_payload()` 调用统一 helper，并把长度异常翻译为稳定字段错误；不得再维护第二套默认值/长度逻辑。
- 内容备份恢复同样调用统一 helper：缺失、空或全空白写入 `医学3区`，超长值返回明确恢复错误，不依赖数据库截断或数据库原始异常。
- PATCH 未携带 `target_venue` 时必须保留原值；只有显式传空/空白时才回到默认值。
- 超过 255 字符必须返回稳定 `422 validation_error`，并显式传入 `errors={"target_venue": [message]}`，保证 `error.details.target_venue` 与顶层 `errors.target_venue` 双写。
- 管理员/普通用户创建和更新的失败继续写原有 failed audit；管理员 JSON 导入在校验汇总阶段提前失败时也必须补 failed audit，避免导入失败绕过审计。

无需修改 `api/serializers.py` 的响应结构，只需验证所有相关 payload 继续返回非空 `target_venue`。

#### A4. 更新导入契约

修改 `projects/contracts.py`：

- 字段仍为选填。
- 标签/说明改为“目标期刊（选填，留空默认为医学3区，255字以内）”。
- JSON 示例至少包含一个自定义期刊值；省略字段的示例应明确会采用 `医学3区`。

### 阶段 B：补齐管理员与普通用户表单

修改 `frontend/src/main.js`：

- 定义前端常量 `DEFAULT_TARGET_VENUE = "医学3区"`，仅用于表单初值和展示防御性兜底。
- `emptyProjectForm()` 增加 `target_venue: DEFAULT_TARGET_VENUE`。
- `projectToForm()` 增加 `target_venue: project.target_venue?.trim() || DEFAULT_TARGET_VENUE`。
- `projectFormPayload()` 增加规范化后的 `target_venue`。
- 管理员新增/编辑弹窗增加可见 `<label>`、输入框、`maxlength="255"` 和辅助文案“留空将使用医学3区”。
- 普通用户“我的上传”新增/编辑弹窗增加相同字段和文案。
- 字段建议与“Title（中文）/Title（英文）”相邻，属于课题基本信息，不放入 PDF 管理区。
- 辅助文案使用固定 `id`，输入框通过 `aria-describedby` 关联，确保键盘和读屏用户能获得默认值说明。

前端允许用户清空；`projectFormPayload()` 统一发送 `String(form.target_venue || "").trim()`。空字符串由后端规范化为默认值，后端仍是最终事实来源。编辑后再次打开弹窗时必须回显实际保存值。

### 阶段 C：公开课题卡展示目标期刊

修改 `frontend/src/main.js`：

- 增加纯函数 `projectTargetVenue(project)`，返回去首尾空白后的自定义值，否则返回 `医学3区`。
- 将 `projectTargetVenue` 加入 Vue `setup()` 返回对象，确保模板可以调用；静态测试必须验证该暴露关系。
- 将现有标题 `<h3>` 包装进 `.project-title-row`。
- 在同一标题区域加入 `目标期刊：{{ projectTargetVenue(project) }}`。
- 添加稳定测试钩子 `data-testid="project-title-row"` 和 `data-testid="project-target-venue"`。
- 不改变 `projectCardTitle()`，继续输出 `T0001: 标题`。

修改 `frontend/src/styles.css`：

- 增加语义色变量和 `.project-title-row`、`.project-target-venue` 样式。
- 明确 `min-width: 0`、`overflow-wrap: anywhere`、右对齐和响应式单列规则。
- 在现有 `640px` 媒体查询中处理紧凑布局；在 `380px` 下确认 320/360 宽度无溢出。
- 保留标题链接 hover/focus-visible 行为。

### 阶段 D：管理端课题编号并入名称

修改 `frontend/src/main.js` 管理端课题表格：

- 将 `<strong>{{ project.title }}</strong>` 改为 `<strong class="admin-project-title" data-testid="admin-project-title">{{ projectCardTitle(project) }}</strong>`。
- 删除紧随其后的 `<small>{{ topicCode(project) }}</small>`。
- 为表格行增加稳定测试钩子（如 `data-testid="admin-project-row"`），方便 E2E 精确定位。

修改 `frontend/src/styles.css`：

- 如现有样式不足，为 `.admin-project-title` 补齐 `overflow-wrap: anywhere` 和合适行高。
- 不改变表格列数、批量选择、阶段下拉、状态和操作按钮布局。

### 阶段 E：发布信息与系统基准

按根目录 `AGENTS.md` 的现行规则，该改动包含数据库迁移和用户可感知功能，需要：

- `VERSION`：按“用户可感知新功能”规则从 `1.5.0` 升至下一次版本，计划值为 `1.6.0`。
- `frontend/package.json`、`frontend/package-lock.json`：同步更新根版本和 lockfile 根 package 版本为 `1.6.0`，满足 `scripts/check_release_version.py`。
- `CHANGELOG.md`：记录目标期刊默认值/展示、历史数据回填和管理端编号布局调整。
- `AGENTS.md`：在课题模型、用户/管理员课题写入、公开课题卡 UI、测试矩阵和当前版本处补充新规则。
- `/api/meta/` 和前端版本弹窗继续通过现有版本读取链路自动展示新版本，不新增版本 API。

## 5. 文件级改动清单

| 文件 | 计划改动 | 必须性 |
| --- | --- | --- |
| `projects/models.py` | 默认值常量、字段默认值、统一规范化逻辑 | 必改 |
| `projects/migrations/0017_project_target_venue_default.py` | AlterField + 历史空值回填 | 必改 |
| `projects/importing.py` | 所有创建/更新/导入入口统一默认语义 | 必改 |
| `projects/management/commands/import_project_bundle.py` | 核验其直接调用统一 helper；一般无需重复实现 | 核验 |
| `projects/contracts.py` | JSON 契约、说明和示例 | 必改 |
| `api/ninja_api.py` | 写入校验、备份恢复空值处理 | 必改 |
| `api/serializers.py` | 只核验已有字段继续返回，不预期改结构 | 核验 |
| `frontend/src/main.js` | 两类表单、公开卡片标题行、管理表格编号 | 必改 |
| `frontend/src/styles.css` | 标题行、红色语义文本、响应式与管理名称换行 | 必改 |
| `api/management/commands/seed_e2e_data.py` | 一个默认期刊、一个自定义期刊的稳定 E2E 数据 | 必改 |
| `api/tests.py` | API 创建/更新/列表/恢复行为测试 | 必改 |
| `projects/tests.py` | 模型默认值与规范化测试 | 必改 |
| `frontend/src/uiPlacement.test.js` | DOM 结构、样式和编号去重断言 | 必改 |
| `frontend/src/projectJsonImport.test.js` | 自定义值、缺失值和 255 字符边界 | 必改 |
| `frontend/e2e/project-core.spec.js` | 卡片布局与默认/自定义显示 | 必改 |
| `frontend/e2e/accessibility.spec.js` | 当前无 axe 依赖；只核验现有焦点/语义检查不回归 | 核验/按需改 |
| `VERSION`、`frontend/package.json`、`frontend/package-lock.json`、`CHANGELOG.md`、`AGENTS.md` | 发布与系统基准同步 | 必改 |

不应新增 `frontend/src/api.js` 方法，也不应新增数据库表或同义 API。

## 6. 验收标准

### 6.1 数据与接口验收

- 新建课题省略 `target_venue`：数据库和响应均为 `医学3区`。
- 新建课题传 `"   "`：数据库和响应均为 `医学3区`。
- 新建/编辑课题传 `"  npj Digital Medicine  "`：保存和响应为 `npj Digital Medicine`。
- PATCH 不携带 `target_venue`：原有自定义值不变。
- PATCH 显式传空字符串：值恢复为 `医学3区`。
- 传入 256 个字符：返回 `422 validation_error`，`error.details.target_venue` 与顶层 `errors.target_venue` 内容一致，不写入数据库，并保留失败审计。
- 迁移后历史空值/全空白值全部为 `医学3区`；历史自定义值逐字保持不变。
- 管理员 API、普通用户 API、公开列表、公开详情、项目进度、管理列表都返回相同的非空 `target_venue`。
- JSON 导入缺失/空目标期刊时使用默认值，自定义值保持不变。
- 内容备份导出保留值；恢复旧备份中的缺失/空值时使用默认值。
- 创建/编辑继续复用原有审计动作，不增加重复审计记录。

### 6.2 管理员与普通用户表单验收

- 两个新增课题弹窗打开时，目标期刊输入框默认显示 `医学3区`。
- 编辑历史/现有课题时，输入框回显数据库实际值。
- 手动输入自定义值保存成功，关闭并重新打开弹窗后仍显示该值。
- 清空并保存后，再次打开显示 `医学3区`。
- 输入框有可见 label、255 字符限制和默认值辅助文案；不能只用 placeholder 充当 label。

### 6.3 公开课题卡视觉验收

- `1440×1000`、约 `960px` 窄桌面和 `768×1000`：目标期刊与标题处于同一视觉行，目标期刊右对齐，右边缘与卡片正文一致。
- 默认值显示完整文案 `目标期刊：医学3区`。
- 自定义值按保存内容显示，不被默认值覆盖。
- 目标期刊是可读的深红色，计算对比度不低于 `4.5:1`。
- 标题、目标期刊之间无重叠；与点赞/关注、创建者、关系角标无重叠。
- `390×844`、`360×740`、`320×740`：空间不足时目标期刊可换到标题下方并保持右对齐；页面和课题卡均无横向滚动。
- 255 字符目标期刊可多行换行，不裁切、不溢出卡片。
- 标题链接的点击、键盘焦点、进入 `#/project/{id}` 行为保持不变。

### 6.4 管理端课题编号验收

- “课题管理”每行主标题显示 `T0001: 课题名称`。
- 课题名称下方不再出现独立 `T0001` 小字。
- 四位编号格式、自动编号、搜索编号和后端排序行为不变。
- 长标题可以换行，主题、阶段、状态和操作按钮仍可见、可点击。
- 手机端单列布局中不出现孤立编号小字或页面级横向滚动。
- “任务管理”等非本次范围列表保持原状。

## 7. 测试标准

### 7.1 后端自动化测试

在 `projects/tests.py` 新增模型/规范化测试：

1. `Project` 未传目标期刊时默认 `医学3区`。
2. 规范化函数将 `None`、`""`、全空白转为默认值。
3. 自定义值只去除首尾空白，不改变内部字符。
4. 数据迁移测试覆盖历史空值回填和自定义值保留；采用 `MigrationExecutor` 时使用 `TransactionTestCase`，从 `0016` 迁入 `0017`，并在清理阶段迁回当前最新状态，避免污染后续测试。

在 `api/tests.py` 扩展课题 API 测试：

1. 管理员创建：省略、空白、自定义、超长四种情况。
2. 普通用户创建：省略和自定义两种情况。
3. 管理员/普通用户 PATCH：省略字段保留旧值，显式空值恢复默认值。
4. 公开和管理列表 payload 均返回目标期刊。
5. JSON 导入缺失/空/自定义三种情况。
6. `import_project_bundle` 管理命令覆盖缺失/空白、自定义和超长值，超长值不得依赖数据库异常。
7. 备份恢复旧格式缺失值后得到默认值，自定义值可往返，超长值返回明确错误。
8. 失败写入保留稳定错误结构和失败审计，包含管理员 JSON 导入的校验早退路径。

### 7.2 前端静态/单元测试

更新 `frontend/src/uiPlacement.test.js`：

- 断言存在 `projectTargetVenue()` 及默认值兜底。
- 断言 `projectTargetVenue` 已由 `setup()` 返回给模板。
- 断言公开卡片存在 `.project-title-row`、`.project-target-venue` 和两个 `data-testid`。
- 断言目标期刊文案包含“目标期刊：”。
- 断言标题行采用两列自适应布局，`640px` 以下转一列且目标期刊右对齐。
- 断言目标期刊使用满足对比度的语义色，而不是仅使用 `#ef4444`。
- 断言管理表格使用 `projectCardTitle(project)`。
- 断言管理表格课题单元格不再包含 `<small>{{ topicCode(project) }}</small>`。
- 保留现有“旧详情模块不得出现 `目标期刊/会议`”负向保护；新需求使用精确文案 `目标期刊：`，另加正向断言，两者不冲突。

更新 `frontend/src/projectJsonImport.test.js`：

- 保留自定义目标期刊和 256 字符失败测试。
- 增加缺失字段/空白字段的预期，明确前端预览值与后端最终默认行为。

### 7.3 Playwright 浏览器验收

更新 E2E seed：

- 至少一个公开课题真正省略 `target_venue`，用于验证模型默认值和 UI 默认显示。
- 至少一个公开课题显式传入自定义长目标期刊。

在 `frontend/e2e/project-core.spec.js` 增加：

1. 默认课题卡显示 `目标期刊：医学3区`。
2. 自定义课题卡显示自定义值。
3. `desktop-1440`、`narrow-960`、`tablet-768` 下期刊位于标题右侧：标题和期刊顶部差不超过 8px，标题右缘到期刊左缘至少 16px，期刊右缘与标题区域右缘误差不超过 1px，双方包围盒不相交。
4. `mobile-320/360/390` 下期刊位于标题下方：`venue.top >= title.bottom`，期刊右缘与标题区域右缘误差不超过 1px，期刊可见并位于卡片内。
5. 页面、课题卡和标题行均使用现有标准断言 `scrollWidth - clientWidth <= 1`，不得出现横向溢出。
6. 读取目标期刊的 computed 文字色，并沿祖先向上解析第一个非透明有效背景色（固定白底 seed 卡片可作为兜底）后计算对比度，结果不低于 `4.5:1`；不能把透明背景直接当作白色。
7. 管理员登录进入“课题管理”，行标题精确为 `T9901: E2E_...`，且该单元格内无独立编号 `<small>`。
8. 截图只在 `desktop-1440` 与 `mobile-390` 项目生成，输出到 `docs/qa/screenshots/target-journal-admin-number-2026-07-18/`，人工核对与用户标注位置一致，避免六个 viewport 重复覆盖。

### 7.4 必跑命令

开发完成后必须全部执行：

```bash
.venv/bin/python manage.py check
.venv/bin/python manage.py makemigrations --check --dry-run
.venv/bin/python manage.py test accounts api projects interactions credits
node --check frontend/src/main.js
node --test frontend/src/*.test.js
cd frontend && npm run build && npm run test:e2e
cd .. && git diff --check
python scripts/check_release_version.py
./scripts/qa_full.sh
```

说明：`./scripts/qa_full.sh` 与上面的分项命令有重复，但它是最终门禁，不能因分项已通过而省略。任何环境缺失或命令未执行都必须在交付报告中逐项写明，不能表述为“全部通过”。

## 8. 实施顺序与提交门禁

1. 先完成模型常量、规范化逻辑和迁移。
2. 补后端测试并确认历史数据迁移语义。
3. 补齐前端两个表单和 payload，再验证 API 往返。
4. 实现公开卡片标题行与管理表格编号。
5. 补前端静态测试和 Playwright 几何/响应式测试。
6. 更新版本、变更日志与 `AGENTS.md`。
7. 运行完整门禁；失败项必须修复或明确阻塞原因。

进入下一阶段前的最低门禁：

- A 阶段结束：迁移和后端定向测试通过。
- B 阶段结束：管理员/普通用户创建与编辑往返通过。
- C/D 阶段结束：静态测试和 1440/768/390/360/320 视觉检查通过。
- 合并前：`./scripts/qa_full.sh` 全通过，数据库迁移已在测试副本执行。

## 9. 回滚与风险控制

### 9.1 风险

- 历史空值回填会改变现有数据，且无法区分“系统默认医学3区”和“用户手动填写医学3区”。
- `project_summary_payload()` 被多个公开、管理和个人中心接口复用，必须防止默认逻辑导致非预期覆盖自定义值。
- 公开卡片已有关系角标、统计和创建者区域；绝对定位会提高遮挡风险，因此本计划禁止对目标期刊使用绝对定位。
- 当前前端是单文件 SPA，源码正则测试容易出现过宽断言，需要同时用 Playwright 验证真实 DOM 和几何位置。

### 9.2 回滚

- 上线前备份数据库。
- UI 和表单改动可通过回退前端提交恢复。
- 模型默认值和规范化逻辑可回退，但已回填的 `医学3区` 数据保留，不执行自动清空。
- 如新布局造成线上溢出，可先回退 `.project-title-row` 为上下布局，仍保留目标期刊文本和数据，不回滚数据库迁移。

## 10. 明确不做

- 不新增目标期刊表、期刊字典、下拉枚举或分区校验。
- 不修改课题编号生成规则和四位补零格式。
- 不修改公开卡片顶部已有 `T0001` chip；本次只处理标题行目标期刊和管理列表编号小字。
- 不修改“任务管理”独立编号列。
- 不新增 API，不修改权限、课题生命周期或协作流程。
- 不恢复旧课题详情页中的“目标期刊/会议”区块。

## 11. 独立校验记录

校验方式：由独立子 agent 只读核对用户截图、根目录 `AGENTS.md`、当前 `dev` 代码与本文档，未修改任何文件。

- 校验结论：初稿“需修订”；上述修订全部纳入后再次交由同一子 agent 复核，最终结论为“通过”。
- 已采纳的必须修订：补齐前端版本文件；补 `setup()` 暴露与管理标题 class；强制字段错误双写和 JSON 导入失败审计；统一导入/恢复长度校验；固定表单空值提交语义并关联辅助文案；量化桌面/移动几何、溢出与有效背景对比度测试；迁移号明确为 `0017` 并收紧迁移测试清理。
- 已确认无误：复用 `Project.target_venue`；公开卡片插入位置准确；管理端变更仅限课题管理单元格；四位编号规则、API、权限和生命周期均不改变；`1.6.0` 次版本判断符合项目基准。
