# 审批页、第一单位认领与进行中项目展示更新执行方案

更新时间：2026-07-04

适用分支：`codex/feature-updates-20260704`

## 1. 背景与目标

当前管理员“申请审批”页的用户列只展示 UID，例如截图中的 `D00000005`，管理员难以快速判断申请人身份。现有认领规则还把“待处理”和“已通过”都视为占用认领席位，导致同一课题同一认领类型只允许一个待审申请，违背新需求。

本次需求目标：

- 管理员审批页展示申请人的用户名和邮箱，不再展示 UID。
- 论文第一单位认领和项目负责人认领允许多人提交待审申请；不按谁先提交谁获得。
- 同一课题同一认领类型最终只能有一个管理员审核通过的生效认领。
- 审批界面展示每个候选人的点击/申请时间，并按同课题同类型申请的时间顺序显示排名。
- 进行中的项目在相关列表中置顶，并使用区别于普通项目的视觉风格。
- 进行中项目显示交付日期，默认从项目启动日期起 2 个月。例如 2026-07-04 启动，交付日期为 2026-09-04。

## 2. 已核对的当前代码事实

### 2.1 审批接口与前端入口

- 后端审批列表接口在 `api/ninja_api.py` 的 `admin_interaction_list()`，当前返回 `interaction_payload()` 结果并按待处理优先、待处理创建时间升序排序。
- 审批动作在 `admin_interaction_update_status()`，当前只允许审批 `claim` 和 `sponsor`。
- 前端申请审批加载函数在 `frontend/src/main.js` 的 `loadAdminInteractions()`。
- 前端审批表模板在 `frontend/src/main.js` 的管理员 `interactions` tab，目前表头是“申请 / 用户 UID / 类型 / 状态 / 操作”。
- 前端审批上下文在 `reviewContextRowsForItem()`、`reviewContextSummary()`、`reviewContextLine()`、`loadReviewContext()`。

### 2.2 当前认领席位约束与新需求冲突

- `interactions/models.py` 中 `ProjectClaimIntent` 当前有：
  - `unique_project_claim_intent`：同一用户、同一课题、同一认领类型唯一。
  - `unique_active_review_claim_slot`：同一课题、同一认领类型，在 `pending` 或 `approved` 状态下只能有一条。
- `api/ninja_api.py` 的 `claim_project()` 当前在 `active_count == 1` 时返回 `409 claim_slot_occupied`，因此别人提交待审后，其他人无法再点击提交。
- `claim_availability_for_type()` 当前也把 pending/approved active slot 作为不可重复认领依据。
- 并发测试 `test_concurrent_leader_claim_allows_only_one_active_claim` 和 `test_concurrent_paper_first_unit_claim_allows_only_one_active_claim` 当前断言“两人并发只允许一人 201、一人 409”，需要随新规则改写。

### 2.3 项目启动与交付日期现状

- `Project` 当前没有独立的启动日期或交付日期字段，仅有 `stage`、`created_at`、`updated_at`。
- 管理员把项目推进到 `active` 的主路径在 `admin_project_update()`，当 `previous_stage != active` 且新阶段为 `active` 时会扣除参与积分。
- 公开课题列表排序在后端分页前完成，不能只在前端当前页内把进行中项目置顶，否则会出现跨页排序错误。
- 项目进度时间线已有 `ProjectProgressEntry`，但它不是可靠的结构化启动日期字段。
- 前端已有 `projectStageTone()`、`projectStartupLabel()`、`projectStartupText()`，但没有交付日期计算。
- `ProjectWriteRequest`、`project_import_payload()`、`projects/importing.normalize_project_item()`、内容备份导出/恢复当前都不知道启动日期和交付日期，新增字段必须全链路补齐。

## 3. 产品规则调整

### 3.1 认领规则

调整后规则：

- 同一用户对同一课题同一认领类型仍只能有一条记录，避免自己重复刷申请。
- 同一课题同一认领类型允许多个 `pending` 申请共存。
- 同一课题同一认领类型最多只能有一个 `approved` 生效认领。
- 管理员通过某个候选人时，后端只检查是否已经存在其他 `approved` 同席位记录；如果存在，返回稳定错误 `claim_slot_occupied`。
- 管理员通过一人后，其他同席位 pending 申请自动拒绝，无需管理员手动逐条拒绝；自动拒绝意见统一写入“已有候选人通过”。
- 前端认领按钮：若当前用户自己已经 pending，则仍显示审批中；若别人 pending 但无人 approved，则其他用户仍可提交。
- 若已有 approved 同类型认领，则其他用户不可再提交；原因提示为“该课题已有已通过的同类型认领”。

### 3.2 审批页信息展示

审批页用户列调整为“申请人”：

- 主行展示 `username`，没有用户名时回退“未命名用户”。
- 副行展示邮箱。
- 对于没有邮箱的历史用户，显示“邮箱未填写”。

审批页申请时间和排名：

- 新增列“申请时间 / 排名”。
- 时间使用现有 `formatAuditTime()` 风格展示到分钟。
- 排名按同课题同申请类型、同 subtype 的 `created_at ASC, id ASC` 计算。
- 文案示例：`第 2 位申请`、`2026/07/04 18:20`。
- 审批弹窗的上下文列表也展示用户名、邮箱、状态、申请时间和排名，不展示 UID。

### 3.3 进行中项目与交付日期

进行中项目置顶和风格：

- 公开课题列表、个人中心相关课题、管理员任务管理/课题列表中，`active` 项目应优先展示。
- 公开课题列表的 active 置顶必须在后端分页前完成，并明确各 sort 模式下的行为：
  - `recommended`：仍先保留本人相关课题优先级，再在同优先级内 active 置顶，然后按原推荐分数排序。
  - `updated`：active 置顶后按 `updated_at`。
  - `topic_id` / `latest`：active 置顶后按原编号方向。
  - `likes`：active 置顶后按原点赞关注分数。
- 进行中卡片不只靠蓝色 stage chip 区分，应增加更明显但克制的工作台风格，例如左侧强调条、浅绿色/青色状态带、`进行中` 徽标和交付日期。
- 不能只用颜色表达状态；必须同时有文字“进行中”和“交付日期”。

交付日期：

- 新增结构化字段 `started_at` 和 `delivery_due_date` 到 `Project`。
- 当管理员第一次把项目推进到 `active` 时：
  - 若 `started_at` 为空，写入当前日期。
  - 若 `delivery_due_date` 为空，写入 `started_at + 2 calendar months`。
- 示例：2026-07-04 启动，默认交付日期为 2026-09-04。
- 如果项目从 `active` 改为 `paused` 或其他阶段，不自动清空启动日期和交付日期。
- 如果未来再次恢复 `active`，默认不覆盖已有启动日期和交付日期，除非管理员显式编辑。
- 管理员可显式编辑 `started_at` 和 `delivery_due_date`，两者都进入审计；普通用户不可编辑这两个字段。
- 历史已处于 `active` 但日期为空的项目需要 backfill：`started_at` 默认使用最早的公开阶段/阶段变化进度记录日期，缺失时使用该项目最近一次进入 active 能追溯的 `updated_at` 日期，再缺失才使用迁移执行日；`delivery_due_date` 由 backfilled `started_at + 2 calendar months` 生成。

## 4. 实施方案

### 4.1 数据库模型与迁移

修改文件：

- `projects/models.py`
- `interactions/models.py`
- 新增对应 migrations

执行步骤：

1. 在 `Project` 增加字段：
   - `started_at = models.DateField(null=True, blank=True)`
   - `delivery_due_date = models.DateField(null=True, blank=True)`
2. 在 `Project.Meta.indexes` 增加适合排序的索引，例如 `models.Index(fields=["stage", "delivery_due_date"])`。
3. 将 `ProjectClaimIntent` 的条件唯一约束从 `pending + approved` 改为仅限制 `approved`：
   - 删除/替换 `unique_active_review_claim_slot`
   - 新约束建议命名 `unique_approved_review_claim_slot`
   - condition 为 `claim_type__in=[leader, paper_first_unit]` 且 `status=approved`
4. 保留 `unique_project_claim_intent`，同一用户不可重复提交同一课题同一类型。
5. 数据迁移策略：
   - 旧数据如已存在多个 pending，在新约束下合法。
   - 旧数据如异常存在多个 approved，同迁移前需检查；若发现冲突，迁移应失败并提示人工处理，不能静默丢弃。
   - 历史 active 项目的 `started_at` 和 `delivery_due_date` 按 3.3 的 backfill 规则补齐。
6. 迁移前增加数据检查：
   - 同 project + claim_type 下 approved 数量大于 1 时终止迁移。
   - 输出冲突 project id、claim_type、claim ids，便于人工处理。

### 4.2 后端提交认领逻辑

修改文件：

- `api/ninja_api.py`

执行步骤：

1. 调整 `active_claim_slot_queryset()` 语义，或新增：
   - `pending_claim_slot_queryset(project, claim_type)`
   - `approved_claim_slot_queryset(project, claim_type)`
2. 在 `claim_availability_for_type()` 中：
   - 自己 pending：返回 `action=pending`。
   - 自己 approved：返回 `action=withdraw`。
   - 别人 pending：不再阻塞提交。
   - 别人 approved：阻塞提交，返回 `slot_occupied`。
3. 在 `claim_project()` 中：
   - `requires_review` 类型只阻止“自己已有 pending/approved”。
   - 不再因为别人 pending 返回 `claim_slot_occupied`。
   - 若别人 approved，仍返回 `409 claim_slot_occupied`。
4. 保留积分、并行课题数、阶段限制、平台管理员限制、资料完善守门。
5. 维持所有失败路径审计，不能吞掉数据库唯一约束错误。
6. 改写错误文案：别人 pending 不再提示“席位占用”；只有别人 approved 时才提示席位占用。

### 4.3 后端审批逻辑

修改文件：

- `api/ninja_api.py`

执行步骤：

1. `admin_interaction_update_status()` 通过 claim 时，仅查询同 project + claim_type 的其他 `approved` 记录。
2. 如果已存在 approved，同步返回：
   - HTTP 409
   - code: `claim_slot_occupied`
   - message: “该认领席位已有审核通过者，不能再通过其他申请。”
3. 通过成功后，同 project + claim_type + subtype 的其他 pending 自动改为 `rejected`，并写入审核意见“已有候选人通过”。
4. 审批失败、通过、拒绝和自动拒绝都继续写 `interaction.review` 审计；自动拒绝记录需能追溯到触发通过的管理员和 request_id。
5. 并发审批场景下依靠 `select_for_update()` 和 DB 唯一约束兜底，保证最终只有一个 approved。
6. `admin_interaction_update_status()` 需要包进 `run_with_database_lock_retry()`，并捕获 `IntegrityError` / 数据库锁异常：
   - 唯一约束冲突转为稳定 `409 claim_slot_occupied`。
   - 数据库锁重试耗尽转为稳定 `409 database_busy`。
   - 两类失败都写 failed audit，不能向用户暴露原始异常，也不能变成 500。
7. 审批页在通过成功后刷新列表，其他同席位申请应显示为“不通过”或等价 rejected 状态，并展示审核意见“已有候选人通过”。

### 4.4 后端 payload 扩展

修改文件：

- `api/ninja_api.py`
- `api/serializers.py`

执行步骤：

1. 不直接无条件扩展通用 `interaction_payload()`，避免把邮箱带入撤回响应、审计快照或未来复用路径。
2. 新增 `admin_interaction_payload()`，或给 `interaction_payload()` 增加显式 `include_private_user=True` 参数，只在 `/api/admin/interactions/` 中启用。
3. 当前 `user` 只有 `{ uid }`；审批接口可返回 admin-only user payload，例如：
     ```json
     {
       "uid": "D00000005",
       "username": "doctor_a",
       "email": "doctor_a@example.com",
       "display_name": "张医生"
     }
     ```
   前端只展示 `username/display_name` 和 `email`；`uid` 仅保留为后台数据、排障信息或搜索字段，不在审批页面直接展示。该字段只用于 `/api/admin/interactions/`，不要污染公开状态卡、公开列表、公开详情、公开进度页、状态卡、个人撤回响应或审计摘要。
4. 为 claim 类型增加审批辅助字段：
   - `application_rank`
   - `same_slot_pending_count`
   - `same_slot_total_count`
   - `created_at_timestamp`
   - `has_approved_same_slot`
   - `approved_same_slot_user` 仅管理员接口可返回，不进入公开 payload。
5. 排名必须后端统一计算，不能依赖当前页或前端 `page_size=100` 的局部上下文。计算范围限定同 project + type + subtype，按 `created_at ASC, id ASC`。
6. `q` 搜索需纳入 `user__email__icontains`，保持 `user` 参数和 `q` 参数能力一致。
7. 扩展 `project_summary_payload()`：
   - `started_at`
   - `delivery_due_date`
   - 可选 `delivery_due_label` 不建议后端生成；前端按日期本地化展示即可。

### 4.5 项目启动日期和交付日期写入

修改文件：

- `api/ninja_api.py`
- 可选新增小工具函数到同文件或合适 services 模块

执行步骤：

1. 新增 `add_calendar_months(date, months)`，避免简单加 60 天导致 7 月 4 日变 9 月 2 日。
2. 在 `admin_project_update()` 中，当项目首次进入 `active` 时调用：
   - `started_at = timezone.localdate()`
   - `delivery_due_date = add_calendar_months(started_at, 2)`
3. 在批量设置阶段和批量归档相关路径中，同样处理首次进入 `active` 的项目。
4. 项目创建/编辑 payload 支持管理员显式设置或清空 `started_at`、`delivery_due_date`，但普通用户不可随意把草稿项目设置为 active，也不可编辑这两个日期字段。
5. `ProjectWriteRequest`、`validate_admin_project_payload()`、`project_import_payload()`、`projects/importing.py`、内容备份导出/恢复 manifest 和 restore 逻辑都要带上新字段。
6. 审计日志 after payload 应包含 started/due 字段。

### 4.6 前端审批页

修改文件：

- `frontend/src/main.js`
- `frontend/src/styles.css`
- `frontend/src/uiPlacement.test.js`
- 可能新增/更新 `frontend/src/api.test.js`

执行步骤：

1. 把审批表头从“用户 UID”改为“申请人”。
2. 新增列“申请时间 / 排名”，调整 `.interaction-table` 专属 grid，不影响所有 `.admin-table`。
3. 新增辅助函数：
   - `adminApplicantName(item)`
   - `adminApplicantEmail(item)`
   - `adminApplicationRankText(item)`
   - `adminApplicationTimeText(item)`
4. `reviewContextLine()` 改为展示“排名 + 用户名 + 邮箱 + 状态 + 审核意见”。
5. 搜索框 placeholder 改为“搜索课题、用户名或邮箱”；如后端仍支持 UID 搜索，也不在前端提示中强调 UID。
6. 保持按钮最小高度、键盘焦点、移动端表格横向滚动，不让邮箱长文本撑破布局。

### 4.7 前端进行中项目置顶与视觉

修改文件：

- `frontend/src/main.js`
- `frontend/src/styles.css`
- `frontend/src/uiPlacement.test.js`

执行步骤：

1. 列表排序：
   - 公开课题列表必须由后端分页前排序实现 active 置顶。
   - 管理端课题列表如使用后端分页，也应通过后端排序或筛选组合实现；前端只能用于已完整拉取列表的本地排序，例如当前任务管理 `fetchAllAdminProjects()` 汇总后的排序。
   - 前端兜底排序不能作为公开列表验收依据。
2. 新增辅助函数：
   - `projectDeliveryDate(project)`
   - `projectDeliveryText(project)`
   - `isActiveProject(project)`
3. 卡片/表格显示：
   - 公开课题卡：在 stage chip 附近显示“交付日期：2026年9月4日”。
   - 个人中心相关课题：显示交付日期。
   - 管理员任务管理和课题管理：显示交付日期，进行中行加 `active-project-row`。
4. 样式：
   - `.project-card--active` 使用独立左侧强调条或顶部状态带。
   - `.project-stage-chip.stage-active` 风格加强，但不使用一整屏高饱和颜色。
   - 添加文字标签，避免只靠颜色区分。

### 4.8 文档与版本

修改文件：

- `AGENTS.md`
- `VERSION`
- `CHANGELOG.md`

执行步骤：

1. 更新 `AGENTS.md`：
   - 2.4 认领规则：pending 不占最终席位，approved 才生效。
   - 2.6 审批页展示规则：用户名、邮箱、申请时间、排名；审批页面不再展示 UID。
   - 3.3 项目生命周期：进入 active 记录启动日期和默认交付日期。
   - 5.2 Project 增加 `started_at`、`delivery_due_date`。
   - 2.2 公开课题列表排序：明确 active 置顶是否适用于所有 sort，以及必须后端分页前完成。
   - 2.8/5.5 隐私边界：管理员审批接口可返回用户名/邮箱，公开 payload 和审计摘要不得泄露邮箱。
   - 2.6/2.7 内容备份恢复：备份 ZIP 应包含新日期字段。
2. 本需求涉及用户可感知行为、数据库迁移、API payload 变更，应提升次版本号。
3. 在 `CHANGELOG.md` 增加对应条目。

## 5. 测试方案

### 5.1 后端测试

修改文件：

- `api/tests.py`
- `interactions/tests.py` 如已有对应覆盖则同步

必须覆盖：

1. 两个不同用户可对同一课题同一 `paper_first_unit` 提交 pending，均返回 201。
2. 两个不同用户可对同一课题同一 `leader` 提交 pending，均返回 201。
3. 同一用户重复提交同一课题同一认领类型仍返回 `claim_already_active` 或按既有语义更新，不得生成第二条。
4. 管理员通过其中一个申请后，同席位其他 pending 自动变为 `rejected`，审核意见为“已有候选人通过”。
5. 并发审批两个 pending 时，最终只有一个 approved；另一个要么被自动 rejected，要么返回 409 或稳定业务错误，不能 500。
6. `/api/admin/interactions/` 返回申请人 username/email、申请时间、排名；审批页所需 payload 不要求展示 UID。
7. 搜索 user/q 支持 username、email；后端可保留 uid 搜索用于兼容和排障。
8. 首次进入 active 自动写入 `started_at` 和 `delivery_due_date`，2026-07-04 启动得到 2026-09-04。
9. 已有 `delivery_due_date` 时再次切 active 不覆盖。
10. 批量设置 active 同样写入日期。
11. 公开课题列表 active 置顶在后端分页前完成：构造超过一页数据时，active 项目仍出现在第一页。
12. 历史 active 项目迁移或 backfill 后有 `started_at` 和 `delivery_due_date`。
13. 内容备份导出包含 started/due 字段，恢复后字段一致。
14. 公开列表、公开详情、公开进度页和状态卡不返回申请人邮箱。
15. 管理员审批列表旧的“不返回用户名/邮箱”断言改为“仅管理员审批接口返回用户名/邮箱，公开接口不返回”。

### 5.2 前端单元测试

修改文件：

- `frontend/src/uiPlacement.test.js`
- `frontend/src/api.test.js`

必须覆盖：

1. 审批页表头包含“申请人”和“申请时间 / 排名”，不再出现“用户 UID”。
2. 审批行展示 username、email，不展示 UID。
3. 搜索 placeholder 包含用户名、邮箱，不提示 UID。
4. 审批上下文包含申请排名和申请时间。
5. 进行中项目有 `project-card--active` 或等价 class。
6. `stage-active` 不只是普通蓝色 chip，另有文字和结构化交付日期展示。
7. 小屏媒体查询保证审批表最小宽度和横向滚动不裁切操作按钮。
8. 至少补一个数据样例渲染测试，验证长邮箱、用户名、排名、申请时间和交付日期在模板中共同出现，并断言审批申请人展示区域不出现 UID。

### 5.3 浏览器验收

按 AGENTS.md 要求补充：

1. 管理员进入“申请审批”，看到同一课题多个论文第一单位候选人。
2. 每个候选人显示用户名、邮箱、申请时间和排名，不显示 UID。
3. 管理员通过其中一人后，其他同席位待处理候选人自动变为“不通过”，审核意见显示“已有候选人通过”。
4. 管理员无需手动拒绝这些同席位候选人。
5. 普通用户 A 提交第一单位后，普通用户 B 仍能提交第一单位申请，B 看到自己处于审批中。
6. 公开课题库、个人中心、管理端任务管理中，进行中项目置顶。
7. 进行中项目显示交付日期，例如 2026-07-04 启动显示 2026年9月4日。
8. 320/360/390 宽度下审批页、项目卡、个人中心无页面级横向滚动；表格内部横向滚动可接受。

## 6. 风险与注意事项

- 这是数据库和生命周期规则变更，不应只改前端。
- 当前文档中的“每个席位同课题只能有 1 个 active 记录”把 pending 和 approved 都视为 active，必须同步修正。
- 审批页显示邮箱属于管理员权限内信息，必须限制在 admin API，不得进入公开状态卡、匿名列表或悬浮卡。
- `delivery_due_date = started_at + 2 calendar months` 必须按自然月计算，不能简单加 60 天。
- 批量阶段变更也可能启动项目，不能漏掉。
- 如果历史数据已有多个 approved 同席位，迁移前必须人工处理或写检查命令，不能让唯一约束迁移失败后才暴露给用户。
- 进行中项目置顶若在后端分页后前端排序，只能保证当前页内置顶；公开列表必须后端分页前完成。
- 申请排名如果在前端按当前页计算，会受分页和筛选影响；必须由后端基于完整同槽位候选集计算。
- `interaction_payload()` 是通用函数，私有用户字段必须 opt-in，不能默认扩散。

## 7. 建议实施顺序

1. 数据模型和迁移：Project 日期字段、Claim approved-only 唯一约束。
2. 后端 claim 提交和审批逻辑，先让新规则在 API 层成立。
3. 后端 payload 扩展，补齐申请人信息、申请时间、排名、交付日期字段。
4. 后端分页前 active 置顶、日期字段导入导出/备份恢复、历史 backfill。
5. 后端测试改写并通过。
6. 前端审批页展示和上下文改造。
7. 前端进行中项目置顶、风格和交付日期展示。
8. 前端测试和浏览器验收。
9. 更新 `AGENTS.md`、`VERSION`、`CHANGELOG.md`。

## 8. 验收标准

本需求完成时必须满足：

- 同一课题同一第一单位认领允许至少 2 个不同用户同时 pending。
- 同一课题同一第一单位认领最终最多 1 个 approved，由管理员决定，不由提交先后决定。
- 管理员审批页能直接看到申请人用户名、邮箱，不展示 UID。
- 管理员通过一个候选人后，其他同席位 pending 申请自动拒绝，拒绝意见为“已有候选人通过”。
- 管理员审批页能看到申请时间和同课题同类型排名。
- 审批排序仍保持 pending 优先；pending 内部可按申请时间升序。
- 进行中项目在关键列表中置顶，并具有区别于普通项目的视觉样式；公开列表置顶必须后端分页前生效。
- 进行中项目显示交付日期；默认交付日期为启动日期后 2 个自然月。
- 历史 active 项目也有可展示的交付日期。
- 所有新增或修改写路径有审计。
- API 错误结构稳定，冲突使用明确业务 code。
- 公开 API 不泄露邮箱。
- 内容备份导出/恢复保留启动日期和交付日期。
- 后端 `python manage.py test`、前端 `node --test frontend/src/*.test.js`、`node --check frontend/src/main.js`、`git diff --check` 通过。

## 9. 子 Agent 审核记录

子 agent 已审核初稿，结论为“需修改”。本版已纳入其必须修改项：

- active 置顶必须后端分页前实现，不能只做前端当前页兜底。
- Project 日期字段必须覆盖 write request、导入、备份导出/恢复和历史 active backfill。
- 并发审批必须捕获 `IntegrityError` 和数据库锁，转稳定业务错误并写 failed audit。
- 申请人用户名/邮箱必须 admin-only opt-in，不能默认扩展通用 payload。
- AGENTS.md 更新范围需包含排序、隐私边界、新字段和备份恢复。
- 测试需补 active 跨页置顶、历史 active 日期、备份恢复日期、公开接口不泄露邮箱。

修订后已交由同一子 agent 复审，结论为“通过”。复审确认方案已补齐后端分页前置顶、日期字段全链路、历史回填、并发审批稳定错误、管理员专属私有用户 payload、AGENTS.md 更新范围、隐私边界和可执行测试验收。
