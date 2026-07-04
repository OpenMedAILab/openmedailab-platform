# OpenMedAILab Mobile Responsive Remediation Plan

日期：2026-07-04

目标页面：公开课题库、项目进度页 `#/project/{id}`、讨论页、个人中心申请/任务页

当前结论：截图中的问题不能只按“一个元素横向溢出”处理。当前标准 Playwright 在 320/360/390 viewport 下未复现文档级 `scrollWidth` 溢出，但真实手机截图显示内容被右侧裁切、横向滚动条出现，并且项目页首屏信息密度过高。修复目标应同时覆盖“没有页面级横向滚动”和“手机端内容可达、可读、可操作”。

## 已读上下文

- `AGENTS.md`：重点参考 2.2、2.4、2.9，避免破坏课题卡、协作按钮、悬浮卡和响应式规则。
- `frontend/src/main.js`：项目卡片、项目进度页、讨论页和协作按钮模板。
- `frontend/src/styles.css`：侧栏/顶部栏、小屏媒体查询、项目状态卡、协作按钮、进度页布局。
- `frontend/e2e/project-core.spec.js`：现有移动端首页溢出测试、协作按钮和悬浮卡测试。
- `frontend/playwright.config.js`：已有 `mobile-320`、`mobile-360`、`mobile-390` 测试项目。

## 设计判断

OpenMedAILab 是面向医学科研协作的操作型产品，手机端不应做成营销式卡片堆叠，也不应要求用户依赖缩放来读内容。移动端应优先保证：

- 课题标题、阶段、组队状态、协作入口在纵向滚动中可预测出现。
- 操作按钮可触达，但不挤压正文阅读。
- 所有密集信息可折行、可收纳或在局部区域滚动，不产生页面级横向滚动。
- 悬浮卡、提示和状态信息不超出可视区域。

## 现象与证据

用户截图显示：

- 手机浏览时右侧内容被裁切，底部出现横向滚动条。
- 状态摘要中“招募/组队/启动”行在窄屏下仍显得横向拥挤。
- 组队角色 chip 和协作按钮在窄屏下难以完整浏览。
- 顶部导航卡片占据大量首屏高度，项目内容被推到下方。
- 用户反馈手机端无法通过放大缩小解决阅读问题。

本地只读测量结果：

- `#/project/2` 在 320/360/390 Playwright viewport 下，`document.documentElement.scrollWidth - window.innerWidth = 0`。
- 320 宽下 `.topbar` 高约 212px，`.project-progress-head` 高约 466px，`.project-progress-actions` 高约 364px。
- 320 宽下 7 个项目操作按钮全部变成单列，进展正文出现在约 1138px 之后，用户需要滑过约一屏半才看到核心进展内容。

这说明当前自动化测试没有覆盖真实截图中的组合风险：浏览器外壳/安全区、局部滚动条、首屏高度、按钮密度和内容可达性。

## 根因假设

1. 页面级宽度保护不足

- `body { min-width: 320px; }` 对 320 以下或带浏览器内边距/安全区的环境不友好。
- 部分组件虽然 `min-width: 0`，但嵌套按钮、chip、meta 行和文档行仍可能因内容或图标字体加载状态撑宽父级。

2. 小屏导航仍像桌面侧栏的压缩版

- `1040px` 以下将侧栏转为顶部卡片，但品牌、导航、版本、站点统计、登录/注册仍集中展示。
- 在 320 宽下顶部卡片约 212px，造成首屏主要展示导航而非课题内容。

3. 项目头部与摘要过长

- 项目进度页头部直接展示完整长标题和摘要。
- 320 宽下头部约 466px，协作按钮区再占约 364px，导致进展区后移。

4. 协作按钮移动端信息密度过高

- 7 个按钮在 `max-width: 380px` 下单列展示，虽然避免按钮文字溢出，但显著增加页面高度。
- “认领项目负责人/认领第一单位/资助算力/资助劳务”等长文案需要更明确的移动端布局策略。

5. 测试缺口

- 已有首页移动端横向溢出测试。
- 缺少项目进度页、讨论页、个人中心申请页在 320/360/390 下的页面级 overflow、局部 overflow、按钮可达性和首屏内容位置断言。

## 解决方案设计

### 阶段一：宽度和溢出基线

- 将全局移动端宽度策略改为“任何 viewport 都不撑出页面”，优先使用 `min-width: 0`、`max-width: 100%`、`overflow-wrap: anywhere`、`word-break` 的局部修复。
- 审计这些容器：`.app-shell`、`.topbar`、`.page`、`.section-head`、`.project-progress-page`、`.project-progress-actions`、`.project-role-chip-row`、`.project-card-footer`、`.project-document-admin-row`。
- 禁止用全局 `overflow-x: hidden` 掩盖问题；如果必须使用，只能用于明确不应横向滚动的局部容器，并保留测试定位真实宽度来源。

### 阶段二：移动端顶部导航压缩

- 640px 以下将顶部栏改为紧凑工作区：
  - 品牌行、主导航、账号区减少垂直间距。
  - 登录/注册按钮在小屏下使用两列或紧凑横排。
  - 版本和站点统计压缩为一行，不单独占用过多高度。
- 保留首页和常见问答入口，不改变路由。
- 管理员和登录用户仍能进入个人中心、管理端和积分入口。

### 阶段三：项目进度页移动端信息架构

- 640px 以下对项目头部做移动端专门排版：
  - `eyebrow`、标题、摘要全部允许自然折行，但摘要限制为可读高度，必要时使用“展开更多”或更短摘要展示。
  - 头部动作“返回课题库/进入讨论区/查看PDF/下载PDF”改为紧凑操作组，避免撑高。
- 让阶段/资助/启动状态在项目头部附近以 chip 形式出现，减少重复阅读成本。

### 阶段四：协作按钮移动端重排

- 380px 以下不直接退化成 7 个全宽按钮的长列表。
- 推荐移动端布局：
  - 点赞、关注、参与保持首行 3 个轻量按钮。
  - 认领项目负责人、认领第一单位、资助算力、资助劳务进入 2 列网格；极窄环境仍可变 1 列，但需明确验收。
  - 长状态文案允许两行，但按钮高度稳定，不因审批中/撤回状态产生横跳。
- 不恢复弹窗，不改变协作业务逻辑。

### 阶段五：状态摘要和 chip 可读性

- 项目卡和项目进度页的组队 chip 在 360 以下应优先折行；长 label 使用更稳的断行策略。
- “招募/组队/启动”行保持 label + 内容结构，但内容列必须 `min-width: 0`，长文字不得撑宽。
- 若角色 chip 太多，只允许 chip 区局部纵向扩展，不允许页面横向滚动。

### 阶段六：测试补齐

新增或扩展 E2E：

- `project detail mobile has no horizontal overflow and core actions are reachable`
- `project discussion mobile has no horizontal overflow`
- `dashboard applications mobile has no horizontal overflow`
- `dashboard tasks mobile has no horizontal overflow`
- `mobile project header does not push progress summary beyond accepted threshold`

辅助断言：

- `document.documentElement.scrollWidth - window.innerWidth <= 1`
- 所有 `.project-progress-actions button` 的 `right <= window.innerWidth + 1`
- `.project-progress-layout`、`.project-role-chip-row`、`.project-document-admin-row` 不产生自身横向滚动，除非该组件被显式设计为局部横向滚动并有可见滚动 affordance。
- 对关键元素执行 `scrollIntoViewIfNeeded()` 后，必须满足可见且 `left >= -1`、`right <= viewport.width + 1`，不能只断言页面可纵向滚动。

## 严格验收标准

1. 页面级横向滚动

- 在 `mobile-320`、`mobile-360`、`mobile-390` 下访问：
  - `/#/`
  - `/#/project/{public_project_id}`
  - `/#/project/{public_project_id}/discussion`
  - `/#/dashboard` 的“我的申请”页
  - `/#/dashboard` 的“我的任务”页
- 每个页面必须满足：`document.documentElement.scrollWidth - window.innerWidth <= 1`。
- 每个页面还必须检查主内容容器、首个卡片/表单行、主要按钮组的 `scrollWidth - clientWidth <= 1`，避免页面级 overflow 正常但局部内容被裁切。

2. 内容可达性

- 项目进度页 320 宽下，标题、阶段/资助/启动状态、协作按钮组和“课题进展”卡片都能通过纵向滚动访问。
- 任一主要按钮不被右侧裁切，按钮 `boundingBox.right <= viewport.width + 1`。
- 组队 chip 不被右侧裁切，chip 文案可完整读到或自然换行。
- 自动化断言必须对以下元素执行 `scrollIntoViewIfNeeded()` 后再检查：
  - `.project-progress-head`
  - `.project-progress-actions`
  - `.project-progress-summary`
  - `.project-progress-documents`
  - `.project-progress-timeline`
  - 讨论页主输入区或登录提示
  - 个人中心“我的申请”首个申请卡
  - 个人中心“我的任务”首个任务卡
- 上述元素必须 `toBeVisible()`，且 `boundingBox.left >= -1`、`boundingBox.right <= viewport.width + 1`。
- 关键容器不得通过父级 `overflow: hidden` 或 `overflow: clip` 截掉可操作内容；若局部使用裁切，必须有独立测试证明按钮和正文仍可访问。

3. 首屏友好性

- 320 宽下 `.topbar` 高度目标不超过 170px。
- 320 宽下项目页从页面顶部到 `.project-progress-actions` 顶部不超过 620px。
- 320 宽下项目页从页面顶部到 `.project-progress-summary` 顶部不超过 980px。
- 若因真实长标题超过阈值，需要对摘要做折叠或缩短，而不是让头部无限撑高。

4. 交互兼容

- 点赞、关注、参与、认领项目负责人、认领第一单位、资助算力、资助劳务按钮在移动端均可点击或显示正确禁用提示。
- 第一单位和资助仍不弹旧弹窗。
- 悬浮/聚焦状态在移动端不超出 viewport；点击禁用按钮仍使用 toast 或靠近按钮提示。
- 协作按钮布局阈值必须写死，不能退回当前 7 个全宽单列按钮：
  - 390 宽：`.project-progress-actions` 至少 2 列，按钮组高度不超过 220px。
  - 360 宽：`.project-progress-actions` 至少 2 列，按钮组高度不超过 250px。
  - 320 宽：允许最后一个按钮单独占一行，但整体必须至少 2 列排布，按钮组高度不超过 280px。
  - 任何宽度下 7 个协作按钮不得全部变成单列全宽列表。

5. 视觉约束

- 不引入新的营销页、浮夸 hero 或大面积装饰背景。
- 不使用全局隐藏 overflow 掩盖不可达内容。
- 不让按钮文字重叠、裁切或挤出按钮。
- 保留现有设计系统的 8px 左右圆角、语义色和紧凑操作风格。

6. 回归测试

- `node --check frontend/src/main.js`
- `node --test frontend/src/uiPlacement.test.js`
- `cd frontend && npx playwright test e2e/project-core.spec.js --project=mobile-320 --project=mobile-360 --project=mobile-390`
- 如改动影响全站布局，再运行 `./scripts/qa_full.sh`。

## 实施顺序

1. 补 E2E 失败用例，先让项目进度页和讨论页移动端断言可复现问题或锁住现状。
2. 修 CSS 宽度基线和移动端 topbar 高度。
3. 调整项目进度页 header、按钮组、状态摘要的 640/380 breakpoint。
4. 调整讨论页和个人中心中复用的密集行布局。
5. 运行移动端 Playwright，检查截图和 DOM 指标。
6. 更新 `AGENTS.md` 的 2.9 响应式规则和本计划的验收结果。

## 风险与边界

- 不改后端 API、不改认领/资助/参与业务流。
- 不改变桌面端现有布局，除非同一 CSS 变量或共享组件必须调整。
- 不删除已有测试；新增测试应覆盖移动端核心路径。
- 若真实手机仍出现浏览器级缩放限制，需要单独检查外层 WebView 或部署 HTML 的 viewport 注入；当前 `frontend/index.html` 未设置 `user-scalable=no`。

## Agent 复审清单

复审 agent 需要确认：

- 计划覆盖了用户截图中的右侧裁切、不可读、不可缩放体验问题。
- 计划没有误把“Playwright 无 overflow”当成无需修复。
- 验收标准足够具体，可转化为自动化测试。
- 没有恢复旧弹窗或改变协作业务逻辑。
- 计划覆盖项目详情页以外的同类移动端风险页面。

## 执行结果

执行日期：2026-07-04

落地内容：

- 手机端顶部栏进一步压缩，320px 宽度下项目进度页顶部栏高度进入 170px 验收阈值。
- 首页课题卡底部协作按钮和 PDF 操作在 320/360/390 下保持卡片内换行，不再被 `.project-card` 内部裁切。
- 项目进度页和卡片协作按钮在 320/360/390 下保持两列排布，不再退回 7 个全宽单列按钮。
- 项目头部摘要在手机端做高度控制，项目进度内容更早进入可视路径。
- 讨论页、项目进度页、个人中心“我的申请”和“我的任务”补齐无横向裁切 E2E 验收。
- 资助/组队/创建者联系人悬浮卡增加渲染后真实尺寸重定位，避免悬浮层遮挡触发按钮导致点击撤回失败。

已通过验收：

- `node --check frontend/src/main.js`
- `node --test frontend/src/uiPlacement.test.js`
- `cd frontend && npx playwright test e2e/project-core.spec.js --project=mobile-320 --project=mobile-360 --project=mobile-390`
- `cd frontend && npx playwright test e2e/project-core.spec.js --grep "mobile home project cards|mobile project detail|mobile discussion" --project=mobile-320 --project=mobile-360 --project=mobile-390`
