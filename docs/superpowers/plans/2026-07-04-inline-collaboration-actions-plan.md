# Inline Collaboration Actions Plan

Date: 2026-07-04
Branch: `codex/feature-maintenance-20260704`
Status: Agent reviewed and approved

## 1. Goal

Simplify the project-card and project-progress collaboration buttons shown for:

- `认领项目负责人`
- `认领第一单位`
- `资助算力`
- `资助劳务`

The target behavior is to remove unnecessary user-side popovers/modals for `认领第一单位`, `资助算力`, and `资助劳务`, while preserving clear status feedback, admin review, auditability, and recovery after rejection.

This plan changes user-facing interaction semantics and admin approval semantics. If implemented, it must update `VERSION`, `CHANGELOG.md`, `AGENTS.md`, frontend package versions, tests, and release notes.

## 2. Current Code Baseline

### 2.1 User-Facing Buttons

Primary frontend file:

- `frontend/src/main.js`

Current functions and regions:

- `submitLeadClaim`, `openLeadClaimModal`, `submitLeadClaimModal`, `withdrawLeadClaim`
- `submitPaperClaim`, `openPaperClaimModal`, `submitPaperClaimModal`, `withdrawPaperClaim`
- `openSponsorModal`, `submitSponsorModal`, `withdrawSponsorRequest`
- `claimAvailability`, `leadClaimButtonLabel`, `paperClaimButtonLabel`
- `sponsorButtonLabel`, `canClickSponsor`, `sponsorButtonDisabledReason`
- Modal templates for `leadClaimModal`, `paperClaimModal`, and `sponsorModal`

Current behavior:

- Project leader claim opens a modal and submits `claim_type: "leader"`.
- Paper first-unit claim opens a modal, requires `claimed_unit_name`, then submits `claim_type: "paper_first_unit"`.
- Compute/labor sponsor buttons open a popover, collect `note`, and submit `sponsor_type: "compute"` or `sponsor_type: "labor_fee"`.
- Sponsor active states use button labels `管理资助算力` and `管理资助劳务`.

### 2.2 Backend Interaction APIs

Primary backend file:

- `api/ninja_api.py`

Current functions and regions:

- `claim_project`
- `sponsor_project`
- `admin_interaction_update_status`
- `me_interaction_withdraw`
- `claim_availability_for_type`
- `viewer_state`
- `interaction_payload`

Models:

- `interactions/models.py`
  - `ProjectClaimIntent`
  - `SponsorIntent`
  - `ClaimType`
  - `SponsorType`
  - `InteractionStatus`

Current backend behavior:

- `leader` and `paper_first_unit` claim types are in `REVIEW_REQUIRED_CLAIM_TYPES`.
- `paper_first_unit` currently requires `claimed_unit_name`.
- `leader` and `paper_first_unit` each allow at most one active slot per project, where active means `pending` or `approved`.
- `claim` pending records currently cannot be withdrawn for review-required claim types.
- `sponsor` pending and approved records can be withdrawn.
- Admin rejection for claim/sponsor currently requires non-empty `review_note`.

## 3. Target Product Behavior

### 3.1 Project Leader Claim

Keep the existing modal flow for project leader claim unless separately requested.

Change unavailable label:

- If the project leader slot is occupied by another user's `pending` or `approved` claim, show button text `已被认领`.
- Do not show `暂不认领` for this occupied-slot case.

Keep existing own-state behavior:

- Own `pending`: `项目负责人审批中`
- Own `approved`: `撤回项目负责人认领`
- Own `approved` can be withdrawn.
- Own `pending` remains non-withdrawable unless a later product decision changes it.

### 3.2 Paper First-Unit Claim

Remove the user-side modal.

Button states:

- No active own claim and available slot: `认领第一单位`
- Own `pending` or `approved`: `撤回认领第一单位`
- Slot occupied by another user: `已被认领`
- Stage/limit/credit unavailable: keep a concrete reason in tooltip/toast; avoid generic `暂不认领`.

Click behavior:

- Clicking `认领第一单位` immediately submits:

```json
{
  "claim_type": "paper_first_unit"
}
```

- Clicking `撤回认领第一单位` withdraws the user's own `pending` or `approved` first-unit claim.

Status hint behavior:

- Hover and keyboard focus on the button must show:
  - `审批中` for own `pending`
  - `审批通过` for own `approved`
  - concrete unavailable reason for slot/stage/credit/limit problems
- Do not rely on hover only: click/tap must still produce toast feedback for mobile.

Backend behavior:

- `paper_first_unit` no longer requires a user-entered `claimed_unit_name`.
- Final compatibility strategy:
  - Use `request.user.profile.organization.strip()` as `claimed_unit_name` when available.
  - Store an empty `claimed_unit_name` when the user's organization is empty.
  - Admin and personal-center displays must render an empty value as `未填写`, not block the request.
  - Keep the field and serializer for old records and admin display.
- `paper_first_unit` pending and approved records can be withdrawn.
- A rejected first-unit claim no longer occupies the project slot and the user button returns to `认领第一单位`.

### 3.3 Compute Sponsorship

Remove the user-side popover from the card/progress main flow.

Button states:

- No active own compute sponsor request: `资助算力`
- Own `pending` or `approved`: `撤回资助算力`
- Unavailable stage and no active own request: disabled/unavailable with concrete reason

Click behavior:

- Clicking `资助算力` immediately submits:

```json
{
  "sponsor_type": "compute"
}
```

- Clicking `撤回资助算力` withdraws the active compute sponsorship request.

Status hint behavior:

- Hover/focus shows `审批中` for pending and `审批通过` for approved.
- For approved sponsors, preserve the useful existing sponsor contact information by showing `审批通过` as the status heading and then the approved sponsor UID/微信 entries below it.
- For pending sponsors, show status only; no sponsor contact list is available.
- Tap/click on mobile must show clear toast feedback.

Backend behavior:

- `note` remains optional and can be omitted.
- Existing rejected/withdrawn record can be resubmitted and becomes `pending`.
- Rejected request does not count as active and button returns to `资助算力`.

### 3.4 Labor Sponsorship

Same as compute sponsorship, using:

```json
{
  "sponsor_type": "labor_fee"
}
```

Button states:

- No active own labor sponsor request: `资助劳务`
- Own `pending` or `approved`: `撤回资助劳务`

Rejected request returns the button to `资助劳务`.

### 3.5 Admin Review

Admin review remains in `申请审批`.

Change:

- Admin only needs to choose `通过` or `不通过`.
- Remove the claim/sponsor review modal from the primary approval path.
- Clicking `通过` immediately approves the pending request.
- Clicking `不通过` immediately rejects the pending request.
- `review_note` is no longer required and is not collected in the primary UI.
- If admin rejects a claim/sponsor request:
  - status becomes `rejected`
  - the request no longer occupies an active slot
  - the user-facing button returns to available state when other constraints pass

Keep:

- Review audit still records status, actor, object, previous state, new state, and request id.
- Existing API support for an optional `review_note` may remain for compatibility, but the main admin UI must not require or prompt for it.

## 4. UX and Accessibility Requirements

This plan uses `ui-ux-pro-max` guidance. The local skill search script was not executable in this install because the skill's `scripts` pointer did not resolve to an available `search.py`; therefore this plan applies the loaded skill rules directly.

Required UX constraints:

- Buttons must remain at least 44px high or preserve the current touch target size.
- Button text must not overflow at 320px, 360px, 390px, 768px, or 1440px widths.
- Do not rely on hover only; all hover/focus status messages must have click/tap toast equivalents.
- Focus states must remain visible and keyboard reachable.
- Disabled/unavailable states must be semantically clear through `disabled` or `aria-disabled` plus visual styling.
- Destructive actions, especially withdrawal, must provide clear feedback. If confirmation is removed for quick actions, the success toast must be explicit and reversible through re-submit where allowed.
- No new nested cards or modal layers should be introduced.

## 5. Implementation Plan

### Step 1: Backend Contract Updates

Files:

- `api/ninja_api.py`
- `interactions/forms.py` if form-level requirements need adjustment
- `api/tests.py`

Tasks:

1. Update `claim_project` so `ClaimType.PAPER_FIRST_UNIT` does not reject missing `claimed_unit_name`.
2. Default `claimed_unit_name` from `request.user.profile.organization` when present.
3. Update `me_interaction_withdraw` so `paper_first_unit` pending records are withdrawable.
4. Keep `leader` pending non-withdrawable.
5. Update `admin_interaction_update_status` so rejection does not require `review_note`.
6. Ensure rejected/withdrawn claim and sponsor records do not count as active for slot occupancy, `claim_availability_for_type`, `viewer_state`, primary button state, team fulfillment, or sponsor counts.
7. Preserve historical status-card grouping behavior unless the current code already filters it; this plan must not silently delete rejected/withdrawn history from admin or status views.
8. Preserve audit records for submit, withdraw, review approve, and review reject.

### Step 2: Frontend Action Refactor

Files:

- `frontend/src/main.js`
- `frontend/src/styles.css` only if needed for tooltip/status presentation
- `frontend/src/uiPlacement.test.js`

Tasks:

1. Replace `submitPaperClaim` path so it directly submits or withdraws without `openPaperClaimModal`.
2. Stop using `paperClaimModal` in the main flow. Remove the template only if no compatibility path needs it; otherwise leave unused only temporarily with tests proving it is not reachable from main buttons.
3. Replace `openSponsorModal` main-button path with direct submit/withdraw behavior for `compute` and `labor_fee`.
4. Remove active sponsor button labels `管理资助算力` and `管理资助劳务`.
5. Add status text helper:
   - pending -> `审批中`
   - approved -> `审批通过`
   - rejected/withdrawn/no request -> no status hint unless unavailable reason exists
6. For paper first-unit hover/focus, show only the current status or concrete unavailable reason; do not reopen the removed modal.
7. For compute/labor hover/focus, merge with existing sponsor contact-card behavior:
   - own pending request: show `审批中` only.
   - own approved request: show `审批通过` and keep the existing approved sponsor UID/微信 list below it.
   - other approved sponsors and no own active request: preserve existing UID/微信 sponsor contact list.
   - unavailable admin/stage state: show the concrete disabled reason.
8. Reuse or generalize existing tooltip/toast behavior so hover/focus and tap are both supported.
9. Update project card, project progress page, related-project card actions, and personal-center related-project action rows consistently.
10. Change leader occupied-slot label to `已被认领`.
11. Avoid the string `暂不认领` in the primary button label path.

### Step 3: Admin UI Review Simplification

Files:

- `frontend/src/main.js`
- `frontend/src/uiPlacement.test.js`
- `api/tests.py`

Tasks:

1. Remove the claim/sponsor review modal from the primary admin approval path.
2. Render only direct `通过` and `不通过` actions for pending leader, paper first-unit, compute sponsor, and labor sponsor requests.
3. `通过` calls `reviewAdminInteraction` immediately with `status: "approved"`.
4. `不通过` calls `reviewAdminInteraction` immediately with `status: "rejected"`.
5. Do not require, prompt for, or validate `review_note` in the primary admin UI.
6. Remove any frontend assumption that `review_note_required` appears for claim/sponsor rejection.
7. Ensure rejected requests leave the user-facing button in available state after refresh.

### Step 4: Personal Center Application Actions

Files:

- `frontend/src/main.js`
- `frontend/src/uiPlacement.test.js`
- `api/tests.py` if payload behavior is missing from backend coverage

Tasks:

1. Update `我的申请` rows for paper first-unit claims so pending and approved records use direct `撤回认领第一单位`.
2. Update rejected paper first-unit rows so resubmission uses the same no-modal direct submit path as project cards.
3. Update `我的申请` rows for compute/labor sponsorship so pending and approved records use direct `撤回资助算力` / `撤回资助劳务`.
4. Update rejected compute/labor sponsorship rows so resubmission uses direct submit without `sponsorModal`.
5. Keep project leader rejected-row retry on the existing leader modal path because leader claim remains out of scope for modal removal.
6. Preserve legacy non-main sponsorship types, such as `token`, in personal center/admin compatibility flows only.

### Step 5: Version and Documentation

Files:

- `VERSION`
- `CHANGELOG.md`
- `frontend/package.json`
- `frontend/package-lock.json`
- `AGENTS.md`
- This plan document, if implementation details change

Recommended version:

- `1.4.0`

Reason:

- This is a user-visible interaction change and an admin approval semantic change.

Required `AGENTS.md` updates if implementation proceeds:

1. Paper first-unit no longer requires a user-entered `claimed_unit_name`; backend defaults it from profile organization when present and displays empty values as `未填写`.
2. Paper first-unit pending and approved records are both withdrawable from user-facing flows.
3. Compute/labor main sponsor actions no longer open a popover and no longer use `管理资助算力` / `管理资助劳务`.
4. Admin claim/sponsor rejection no longer requires `review_note` in the primary UI or API contract.
5. Admin approval UI uses direct `通过` / `不通过` actions for claim/sponsor requests.
6. Sponsor hover/focus keeps approved UID/微信 display while adding `审批中` / `审批通过` status text.

### Step 6: Cleanup

After tests pass:

1. Remove unreachable paper-claim modal code if confirmed no compatibility path needs it.
2. Remove unreachable sponsor popover code for quick sponsor types if no other page uses it.
3. Keep legacy token sponsorship compatibility in personal center/admin flows only.
4. Confirm no stale tests require `更多资助类型`, `管理资助算力`, `管理资助劳务`, or `review_note_required` for rejection.

## 6. Test Plan

### 6.1 Backend Tests

Add or update tests in `api/tests.py`.

Required assertions:

1. Paper first-unit claim can be submitted without `claimed_unit_name`.
2. Paper first-unit claim stores `claimed_unit_name` from profile organization when available.
3. Paper first-unit claim can be submitted with empty `claimed_unit_name` when organization is empty, and serializers/admin-facing payloads render that empty value as `未填写` where displayed.
4. Paper first-unit pending claim can be withdrawn.
5. Paper first-unit approved claim can be withdrawn.
6. Leader pending claim still cannot be withdrawn, unless product scope changes.
7. Leader slot occupied by another pending/approved claim returns `claim_availability.leader.reason_code == "slot_occupied"`.
8. Admin can reject claim without `review_note`.
9. Admin can reject sponsor without `review_note`.
10. Rejected first-unit claim no longer occupies the first-unit slot.
11. Rejected sponsor does not count as active and does not count toward approved sponsor stats.
12. Compute sponsor can be submitted with empty or omitted `note`.
13. Labor sponsor can be submitted with empty or omitted `note`.
14. Compute/labor pending and approved sponsor records can be withdrawn.
15. Rejected/withdrawn compute/labor sponsor can be resubmitted and becomes `pending`.
16. All submit/review/withdraw writes produce audit logs.
17. Rejected/withdrawn records are excluded from active slot, `viewer_state`, primary button state, team fulfillment, and sponsor count calculations.
18. Status-card or admin history payloads continue to expose historical rejected/withdrawn rows if current code intentionally exposes them.

### 6.2 Frontend Unit Tests

Add or update tests in `frontend/src/uiPlacement.test.js` and related files.

Required assertions:

1. `paperClaimButtonLabel` active state returns `撤回认领第一单位` for pending and approved.
2. `paperClaimButtonLabel` does not return `第一单位认领审批中`.
3. Main first-unit action does not call or open `paperClaimModal`.
4. `sponsorButtonLabel(project, "compute")` active state returns `撤回资助算力`.
5. `sponsorButtonLabel(project, "labor_fee")` active state returns `撤回资助劳务`.
6. Source no longer contains primary labels `管理资助算力` or `管理资助劳务`.
7. Main compute/labor sponsor actions do not open `sponsorModal`.
8. Hover/focus status helper contains `审批中` and `审批通过`.
9. Leader occupied-slot label path returns `已被认领`.
10. Primary claim button label logic does not use `暂不认领`.
11. Admin review UI invokes approve/reject directly without opening a claim/sponsor review modal.
12. Admin review UI no longer blocks rejection without review note.
13. Personal-center paper first-unit pending/approved rows withdraw directly and rejected rows resubmit directly without `paperClaimModal`.
14. Personal-center compute/labor pending/approved rows withdraw directly and rejected rows resubmit directly without `sponsorModal`.
15. Approved compute/labor hover/focus renders both `审批通过` and the approved sponsor UID/微信 list.

### 6.3 Browser Acceptance

Use desktop and mobile viewports:

- `1440x1000`
- `768x1000`
- `390x844`
- `360x740`
- `320x740`

Required manual/E2E checks:

1. User opens public project card at desktop width.
2. Clicking `认领第一单位` submits immediately, no modal appears, toast confirms submission.
3. First-unit button changes to `撤回认领第一单位`.
4. Hover/focus on first-unit button shows `审批中`.
5. Admin approves first-unit claim.
6. User refreshes card/progress page; button remains `撤回认领第一单位`; hover/focus shows `审批通过`.
7. User clicks `撤回认领第一单位`; button returns to `认领第一单位`.
8. If first-unit claim is rejected, user sees `认领第一单位` again.
9. Clicking `资助算力` submits immediately, no popover appears.
10. `资助算力` becomes `撤回资助算力`; hover/focus shows `审批中`.
11. Admin approves compute sponsorship; hover/focus shows `审批通过`.
12. Approved compute hover/focus still shows the existing approved sponsor UID/微信 list under the `审批通过` status.
13. Clicking `撤回资助算力` returns button to `资助算力`.
14. Repeat the same path for `资助劳务`.
15. Admin clicks `不通过` for a pending first-unit or sponsor request; no modal appears, no note is required, and the user button returns to `认领第一单位` / `资助算力` / `资助劳务` after refresh.
16. In `我的申请`, pending/approved first-unit and compute/labor rows withdraw directly; rejected rows resubmit directly without opening removed modals.
17. If leader slot is occupied by another active claim, user sees `已被认领`.
18. At `320x740`, all action buttons fit without text overlap or horizontal page scroll.
19. Keyboard tab order reaches all four buttons; focus status hint appears without mouse.

### 6.4 Required Commands

Run before final handoff:

```bash
conda run -n openmedailab python manage.py check
conda run -n openmedailab python manage.py test
node --test frontend/src/*.test.js
node --check frontend/src/main.js
git diff --check
```

Final gate:

```bash
./scripts/qa_full.sh
```

If any command is unavailable, record the exact reason and substitute the closest AGENTS-approved command only when appropriate.

## 7. Risks and Fixed Decisions

### 7.1 Confirmed Decisions From User Request

- Paper first-unit claim no longer needs a modal.
- Compute and labor sponsorship no longer need popovers.
- Admin rejection does not require review note and does not open a claim/sponsor review modal in the primary UI.
- Rejection returns the button to available state.
- Leader occupied-slot text should be `已被认领`, not `暂不认领`.

### 7.2 Fixed Implementation Decisions

Paper first-unit `claimed_unit_name` strategy:

- Default to `request.user.profile.organization` when present.
- Allow empty when absent.
- Keep the database field and serializer for historical compatibility and admin display.
- Render empty display values as `未填写` where the UI exposes the unit name.

Sponsor hover/focus strategy:

- Own pending sponsor request shows `审批中`.
- Own approved sponsor request shows `审批通过` plus the existing approved sponsor UID/微信 list.
- Other approved sponsors remain visible through the existing UID/微信 contact-card pattern when there is no own active request.

Admin review strategy:

- Primary admin UI has only direct `通过` / `不通过` actions for claim/sponsor requests.
- Optional `review_note` may remain accepted by the backend for compatibility, but it is not required and is not prompted in the primary UI.

## 8. Agent Review Checklist

The reviewing agent must verify:

1. The plan accurately reflects current code behavior.
2. The plan satisfies the user's requested behavior.
3. Backend changes are scoped to existing APIs where possible.
4. Frontend changes avoid inaccessible hover-only interactions.
5. Admin rejection without required note does not break error contract tests.
6. Version/documentation updates are correctly required.
7. Acceptance criteria are strict enough to catch regressions in card, progress page, admin review, and mobile layouts.

Review status: approved by agent `019f2b13-7c60-7ce3-b249-f9630d93002c` on 2026-07-04. The reviewing agent confirmed this plan can enter implementation.
