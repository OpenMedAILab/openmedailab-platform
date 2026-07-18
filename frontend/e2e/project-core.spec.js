import { mkdirSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import {
  expectNoIntersection,
  expectWithinViewport,
  fixture,
  loginAs,
  repoRoot,
  resetE2EData,
  stubExternalFonts,
} from "./helpers.js";

const APPROVAL_SCREENSHOT_DIR = path.join(repoRoot(), "docs/qa/screenshots/approval-workflow-2026-06-19");
const TARGET_VENUE_SCREENSHOT_DIR = path.join(repoRoot(), "docs/qa/screenshots/target-journal-admin-number-2026-07-18");

test.beforeEach(async ({ context }) => {
  await stubExternalFonts(context);
  resetE2EData();
});

function projectCardByTitle(page, title) {
  return page.getByTestId("project-card").filter({ hasText: title }).first();
}

async function captureApprovalScreenshot(page, testInfo, fileName, projectName = "desktop-1440") {
  if (testInfo.project.name !== projectName) return;
  mkdirSync(APPROVAL_SCREENSHOT_DIR, { recursive: true });
  await page.screenshot({ path: path.join(APPROVAL_SCREENSHOT_DIR, fileName), fullPage: true });
}

async function ensureHomeLoaded(page) {
  await page.goto("/#/", { waitUntil: "domcontentloaded" });
  await page.getByTestId("project-card").first().waitFor();
}

async function expectPageNoHorizontalOverflow(page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(1);
}

async function expectLocalNoHorizontalOverflow(locator) {
  const overflow = await locator.evaluate((el) => el.scrollWidth - el.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
}

async function expectReachableWithinPage(page, locator) {
  await locator.scrollIntoViewIfNeeded();
  await expect(locator).toBeVisible();
  const box = await locator.boundingBox();
  const viewport = page.viewportSize();
  expect(box).not.toBeNull();
  expect(box.x).toBeGreaterThanOrEqual(-1);
  expect(box.x + box.width).toBeLessThanOrEqual(viewport.width + 1);
}

async function expectReadableContrast(locator, minimum = 4.5) {
  const contrast = await locator.evaluate((element) => {
    const parseRgb = (value) => {
      const match = String(value || "").match(/rgba?\(([^)]+)\)/i);
      if (!match) return null;
      const parts = match[1].split(",").map((part) => Number(part.trim()));
      return { r: parts[0], g: parts[1], b: parts[2], a: parts.length > 3 ? parts[3] : 1 };
    };
    const luminance = ({ r, g, b }) => {
      const channels = [r, g, b].map((channel) => {
        const normalized = channel / 255;
        return normalized <= 0.03928 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
    };
    const foreground = parseRgb(getComputedStyle(element).color);
    let background = null;
    for (let current = element; current && !background; current = current.parentElement) {
      const candidate = parseRgb(getComputedStyle(current).backgroundColor);
      if (candidate && candidate.a > 0.99) background = candidate;
    }
    background ||= { r: 255, g: 255, b: 255, a: 1 };
    const lighter = Math.max(luminance(foreground), luminance(background));
    const darker = Math.min(luminance(foreground), luminance(background));
    return (lighter + 0.05) / (darker + 0.05);
  });
  expect(contrast).toBeGreaterThanOrEqual(minimum);
}

test("home page has no horizontal overflow and mobile first screen exposes title and status", async ({ page }) => {
  await ensureHomeLoaded(page);
  await expectPageNoHorizontalOverflow(page);
  const firstCard = page.getByTestId("project-card").first();
  const firstTitle = firstCard.getByTestId("project-title-link").first();
  const firstStrip = firstCard.getByTestId("project-status-strip").first();
  await expect(firstTitle).toBeVisible();
  await expect(firstStrip).toBeVisible();
  const titleBox = await firstTitle.boundingBox();
  const stripBox = await firstStrip.boundingBox();
  expect(titleBox.y).toBeLessThan(page.viewportSize().height);
  expect(stripBox.y).toBeLessThan(page.viewportSize().height);
});

test("project target venue aligns responsively and admin titles include the project number", async ({ page }, testInfo) => {
  const data = fixture();
  await ensureHomeLoaded(page);
  await expectPageNoHorizontalOverflow(page);

  const defaultCard = projectCardByTitle(page, data.projects.public_title);
  const customCard = projectCardByTitle(page, data.projects.with_relations_title);
  const defaultVenue = defaultCard.getByTestId("project-target-venue");
  const customVenue = customCard.getByTestId("project-target-venue");
  await expect(defaultVenue).toHaveText("目标期刊：医学3区");
  await expect(customVenue).toHaveText(`目标期刊：${data.projects.with_relations_target_venue}`);
  await expect(defaultVenue).toHaveCSS("color", "rgb(180, 35, 24)");
  await expect(customVenue).toHaveCSS("color", "rgb(180, 35, 24)");
  await expectReadableContrast(defaultVenue);
  await expectReadableContrast(customVenue);

  for (const card of [defaultCard, customCard]) {
    await expectLocalNoHorizontalOverflow(card);
    await expectLocalNoHorizontalOverflow(card.getByTestId("project-title-row"));
  }

  const row = customCard.getByTestId("project-title-row");
  const title = customCard.getByTestId("project-title-link");
  const [rowBox, titleBox, venueBox] = await Promise.all([row.boundingBox(), title.boundingBox(), customVenue.boundingBox()]);
  const desktopLayout = ["desktop-1440", "narrow-960", "tablet-768"].includes(testInfo.project.name);
  if (desktopLayout) {
    expect(Math.abs(titleBox.y - venueBox.y)).toBeLessThanOrEqual(8);
    expect(venueBox.x - (titleBox.x + titleBox.width)).toBeGreaterThanOrEqual(16);
    expectNoIntersection(titleBox, venueBox);
  } else {
    expect(venueBox.y).toBeGreaterThanOrEqual(titleBox.y + titleBox.height - 1);
  }
  expect(Math.abs(rowBox.x + rowBox.width - (venueBox.x + venueBox.width))).toBeLessThanOrEqual(1);

  if (["desktop-1440", "mobile-390"].includes(testInfo.project.name)) {
    mkdirSync(TARGET_VENUE_SCREENSHOT_DIR, { recursive: true });
    await page.screenshot({
      path: path.join(TARGET_VENUE_SCREENSHOT_DIR, `project-target-venue-${testInfo.project.name}.png`),
      fullPage: true,
    });
  }

  if (testInfo.project.name === "desktop-1440") {
    await loginAs(page, data.users.admin, data.users.password);
    await page.goto("/#/admin");
    await page.getByRole("button", { name: "课题管理", exact: true }).click();
    const adminRow = page.getByTestId("admin-project-row").filter({ hasText: data.projects.public_title }).first();
    const adminTitle = adminRow.getByTestId("admin-project-title");
    await expect(adminRow).toBeVisible();
    await expect(adminTitle).toHaveText(`T${String(data.projects.public_topic_id).padStart(4, "0")}: ${data.projects.public_title}`);
    await expect(adminRow.locator("small").filter({ hasText: /^T9901$/ })).toHaveCount(0);
    await expectLocalNoHorizontalOverflow(adminTitle);
    await page.screenshot({
      path: path.join(TARGET_VENUE_SCREENSHOT_DIR, "admin-project-number-desktop-1440.png"),
      fullPage: true,
    });
  }
});

test("compact home project cards keep visible content inside the card", async ({ page }, testInfo) => {
  const isCompactProject = testInfo.project.name.startsWith("mobile-") || testInfo.project.name === "narrow-960";
  test.skip(!isCompactProject, "compact responsive contract");
  if (testInfo.project.name === "narrow-960") {
    const data = fixture();
    await loginAs(page, data.users.participant, data.users.password);
  }
  await ensureHomeLoaded(page);
  await expectPageNoHorizontalOverflow(page);

  const firstCard = page.getByTestId("project-card").first();
  await firstCard.scrollIntoViewIfNeeded();
  await expect(firstCard).toBeVisible();
  await expectLocalNoHorizontalOverflow(firstCard);
  await expectLocalNoHorizontalOverflow(firstCard.locator(".project-card-bottom"));
  await expectLocalNoHorizontalOverflow(firstCard.locator(".project-card-footer"));
  await expectLocalNoHorizontalOverflow(firstCard.locator(".project-card-footer .project-interaction-actions"));

  const cardBox = await firstCard.boundingBox();
  const compactLinks = firstCard.locator(".project-card-compact-links");
  await expect(compactLinks).toBeVisible();
  await expect(compactLinks.getByRole("link", { name: "交流区", exact: true })).toBeVisible();
  await expect(compactLinks.getByRole("link", { name: "项目进度", exact: true })).toBeVisible();
  await expectLocalNoHorizontalOverflow(compactLinks);

  const boundedContent = firstCard.locator(".project-title-link, .project-card-compact-links, .project-card-bottom, .project-status-row, .project-role-chip-row");
  const boundedCount = await boundedContent.count();
  expect(boundedCount).toBeGreaterThanOrEqual(4);
  for (let index = 0; index < boundedCount; index += 1) {
    const element = boundedContent.nth(index);
    const box = await element.boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(cardBox.x - 1);
    expect(box.x + box.width).toBeLessThanOrEqual(cardBox.x + cardBox.width + 1);
  }

  const footerButtons = firstCard.locator(".project-card-footer button, .project-card-footer a.ghost-button");
  const buttonCount = await footerButtons.count();
  expect(buttonCount).toBeGreaterThanOrEqual(7);
  const leftColumns = new Set();
  for (let index = 0; index < buttonCount; index += 1) {
    const control = footerButtons.nth(index);
    await control.scrollIntoViewIfNeeded();
    await expect(control).toBeVisible();
    const box = await control.boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(cardBox.x - 1);
    expect(box.x + box.width).toBeLessThanOrEqual(cardBox.x + cardBox.width + 1);
    leftColumns.add(Math.round(box.x));
  }
  expect(leftColumns.size).toBeGreaterThanOrEqual(2);

  const roleChips = firstCard.locator(".project-role-chip-row > span");
  const chipCount = await roleChips.count();
  expect(chipCount).toBeGreaterThanOrEqual(1);
  for (let index = 0; index < chipCount; index += 1) {
    const chip = roleChips.nth(index);
    const chipBox = await chip.boundingBox();
    expect(chipBox.x).toBeGreaterThanOrEqual(cardBox.x - 1);
    expect(chipBox.x + chipBox.width).toBeLessThanOrEqual(cardBox.x + cardBox.width + 1);
  }
});

test("mobile project detail keeps dense collaboration controls reachable", async ({ page }, testInfo) => {
  test.skip(!testInfo.project.name.startsWith("mobile-"), "mobile-specific responsive contract");
  const data = fixture();
  await page.goto(`/#/project/${data.projects.public_id}`);
  await page.locator(".project-progress-page").waitFor();
  await expectPageNoHorizontalOverflow(page);

  const viewport = page.viewportSize();
  const width = viewport.width;
  const actionHeightLimit = width <= 320 ? 280 : width <= 360 ? 250 : 220;

  const topbarBox = await page.locator(".topbar").boundingBox();
  expect(topbarBox.height).toBeLessThanOrEqual(170);

  const actions = page.locator(".project-progress-actions");
  const summary = page.locator(".project-progress-summary");
  const actionBox = await actions.boundingBox();
  const summaryBox = await summary.boundingBox();
  expect(actionBox.y).toBeLessThanOrEqual(620);
  expect(summaryBox.y).toBeLessThanOrEqual(980);
  expect(actionBox.height).toBeLessThanOrEqual(actionHeightLimit);

  const actionButtons = actions.locator("button");
  const buttonCount = await actionButtons.count();
  expect(buttonCount).toBeGreaterThanOrEqual(7);
  const buttonBoxes = [];
  for (let index = 0; index < buttonCount; index += 1) {
    const button = actionButtons.nth(index);
    await expectReachableWithinPage(page, button);
    buttonBoxes.push(await button.boundingBox());
  }
  const leftColumns = new Set(buttonBoxes.map((box) => Math.round(box.x)));
  expect(leftColumns.size).toBeGreaterThanOrEqual(2);

  for (const selector of [
    ".project-progress-head",
    ".project-progress-actions",
    ".project-progress-summary",
    ".project-progress-documents",
    ".project-progress-timeline",
  ]) {
    const locator = page.locator(selector);
    await expectReachableWithinPage(page, locator);
    await expectLocalNoHorizontalOverflow(locator);
  }
});

test("mobile discussion and dashboard work areas avoid horizontal clipping", async ({ page }, testInfo) => {
  test.skip(!testInfo.project.name.startsWith("mobile-"), "mobile-specific responsive contract");
  const data = fixture();

  await page.goto(`/#/project/${data.projects.public_id}/discussion`);
  await page.locator(".project-discussion-page").waitFor();
  await expectPageNoHorizontalOverflow(page);
  for (const selector of [".project-discussion-head", ".discussion-stream-panel"]) {
    const locator = page.locator(selector);
    await expectReachableWithinPage(page, locator);
    await expectLocalNoHorizontalOverflow(locator);
  }

  await loginAs(page, data.users.claimant, data.users.password);
  await page.goto("/#/dashboard");
  await page.getByRole("button", { name: "我的申请", exact: true }).click();
  await expect(page.getByTestId("my-application-card").first()).toBeVisible();
  await expectPageNoHorizontalOverflow(page);
  await expectReachableWithinPage(page, page.getByTestId("my-application-card").first());
  await expectLocalNoHorizontalOverflow(page.getByTestId("my-application-card").first());

  await loginAs(page, data.users.participant, data.users.password);
  await page.goto("/#/dashboard");
  await page.getByRole("button", { name: "我的任务", exact: true }).click();
  await expect(page.getByTestId("my-task-card").first()).toBeVisible();
  await expectPageNoHorizontalOverflow(page);
  await expectReachableWithinPage(page, page.getByTestId("my-task-card").first());
  await expectLocalNoHorizontalOverflow(page.getByTestId("my-task-card").first());
});

test("relationship badge geometry and hover strip match product requirement", async ({ page, isMobile }) => {
  const data = fixture();
  await loginAs(page, data.users.participant, data.users.password);
  await ensureHomeLoaded(page);
  const card = projectCardByTitle(page, data.projects.with_relations_title);
  await card.scrollIntoViewIfNeeded();
  await expect(card).toBeVisible();

  const ribbon = card.getByTestId("relation-corner-ribbon");
  const relationChip = card.getByTestId("my-relation-chip").first();
  const topicChip = card.getByTestId("project-topic-chip").first();
  const metaRow = card.getByTestId("project-meta-row");
  const title = card.getByTestId("project-title-link");
  const main = card.getByTestId("project-card-body");
  const bottom = card.locator(".project-card-bottom");
  const footer = card.locator(".project-card-footer");
  for (const locator of [ribbon, relationChip, topicChip, metaRow, title]) {
    await expect(locator).toBeVisible();
  }
  const expectedTitle = `T${String(data.projects.with_relations_topic_id).padStart(4, "0")}: ${data.projects.with_relations_title}`;
  await expect(title).toHaveText(expectedTitle);
  const overfilledRole = card.locator(".team-role-chip.overfilled").filter({ hasText: /学生.*2\/1/ }).first();
  await expect(overfilledRole).toBeVisible();
  await expect(overfilledRole).not.toContainText("超额");

  const rb = await ribbon.boundingBox();
  const rel = await relationChip.boundingBox();
  const topic = await topicChip.boundingBox();
  const row = await metaRow.boundingBox();
  const titleBox = await title.boundingBox();
  const cardBox = await card.boundingBox();
  const mainBox = await main.boundingBox();
  const bottomBox = await bottom.boundingBox();
  const footerBox = await footer.boundingBox();
  const firstChipOffset = rel.x - cardBox.x;
  expectNoIntersection(rel, topic);
  expectNoIntersection(topic, titleBox);
  expect(firstChipOffset).toBeGreaterThanOrEqual(isMobile ? 64 : 68);
  expect(firstChipOffset).toBeLessThanOrEqual(isMobile ? 82 : 84);
  if (Math.abs(rel.y - topic.y) <= 1) {
    expect(rel.x + rel.width).toBeLessThanOrEqual(topic.x - 8);
  }
  expect(titleBox.x - cardBox.x).toBeGreaterThanOrEqual(isMobile ? 14 : 16);
  expect(titleBox.x - cardBox.x).toBeLessThanOrEqual(isMobile ? 28 : 34);
  expect(firstChipOffset - (titleBox.x - cardBox.x)).toBeGreaterThanOrEqual(isMobile ? 40 : 44);
  expect(Math.abs(mainBox.x - titleBox.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(bottomBox.x - titleBox.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(footerBox.x - titleBox.x)).toBeLessThanOrEqual(1);
  expect(row.y).toBeGreaterThanOrEqual(rb.y + rb.height * 0.35);

  if (!isMobile) {
    await card.hover();
    const stripColor = await card.evaluate((el) => {
      const strip = el.querySelector("[data-testid='project-status-strip']");
      const style = strip ? getComputedStyle(strip) : getComputedStyle(el, "::before");
      return `${style.backgroundColor} ${style.backgroundImage}`;
    });
    expect(stripColor).toMatch(/rgb\((21[0-9]|22[0-9]|23[0-9]|24[0-9]),\s*(15[0-9]|16[0-9]|17[0-9]|18[0-9]),\s*(2[0-9]|3[0-9]|4[0-9]|5[0-9]|6[0-9]|7[0-9]|8[0-9])\)|#d4a017|#f4b400|gold/i);
  }
});

test("participation adds the corner ribbon immediately without shifting card content", async ({ page, isMobile }) => {
  const data = fixture();
  await loginAs(page, data.users.participant, data.users.password);
  await ensureHomeLoaded(page);
  const card = projectCardByTitle(page, data.projects.public_title);
  await card.scrollIntoViewIfNeeded();
  await expect(card.getByTestId("relation-corner-ribbon")).toHaveCount(0);

  const title = card.getByTestId("project-title-link");
  const main = card.getByTestId("project-card-body");
  const bottom = card.locator(".project-card-bottom");
  const footer = card.locator(".project-card-footer");
  const beforeTitleBox = await title.boundingBox();
  const beforeCardBox = await card.boundingBox();
  expect(beforeTitleBox.x - beforeCardBox.x).toBeGreaterThanOrEqual(isMobile ? 14 : 16);
  expect(beforeTitleBox.x - beforeCardBox.x).toBeLessThanOrEqual(isMobile ? 28 : 34);

  await card.getByRole("button", { name: /^参与$/ }).click();
  const participationDialog = page.getByRole("dialog", { name: "参与课题" });
  await expect(participationDialog).toBeVisible();
  await participationDialog.getByLabel(/论文署名意向/).selectOption("contribution");
  await Promise.all([
    page.waitForResponse((response) => response.url().includes(`/api/projects/${data.projects.public_id}/interest/`) && response.request().method() === "POST"),
    participationDialog.getByRole("button", { name: /确认参与/ }).click(),
  ]);

  const ribbon = card.getByTestId("relation-corner-ribbon");
  expect(await ribbon.count()).toBe(1);
  await expect(ribbon).toContainText("我已参与");
  await card.scrollIntoViewIfNeeded();
  const afterTitleBox = await title.boundingBox();
  const afterCardBox = await card.boundingBox();
  const afterMainBox = await main.boundingBox();
  const afterBottomBox = await bottom.boundingBox();
  const afterFooterBox = await footer.boundingBox();
  const afterFirstChip = await card.locator("[data-testid='project-meta-row'] > span").first().boundingBox();
  expect(afterTitleBox.x - afterCardBox.x).toBeGreaterThanOrEqual(isMobile ? 14 : 16);
  expect(afterTitleBox.x - afterCardBox.x).toBeLessThanOrEqual(isMobile ? 28 : 34);
  expect(afterFirstChip.x - afterCardBox.x).toBeGreaterThanOrEqual(isMobile ? 64 : 68);
  expect(afterFirstChip.x - afterCardBox.x).toBeLessThanOrEqual(isMobile ? 82 : 84);
  expect((afterFirstChip.x - afterCardBox.x) - (afterTitleBox.x - afterCardBox.x)).toBeGreaterThanOrEqual(isMobile ? 40 : 44);
  expect(Math.abs(afterMainBox.x - afterTitleBox.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(afterBottomBox.x - afterTitleBox.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(afterFooterBox.x - afterTitleBox.x)).toBeLessThanOrEqual(1);
});

test("project detail runs a real collaboration CTA flow", async ({ page }) => {
  const data = fixture();
  await page.goto(`/#/project/${data.projects.public_id}`);
  await page.getByRole("button", { name: /点赞/ }).click();
  await expect(page.getByRole("status")).toContainText(/请先登录|登录/);

  await loginAs(page, data.users.participant, data.users.password);
  await page.goto(`/#/project/${data.projects.public_id}`);
  await page.getByRole("button", { name: /点赞/ }).click();
  await expect(page.getByRole("status")).toContainText(/已点赞|点赞成功|评分/);
  await page.getByRole("button", { name: /关注/ }).click();
  await expect(page.getByRole("status")).toContainText(/已关注|关注/);

  await page.getByRole("button", { name: /^参与$/ }).click();
  const participationDialog = page.getByRole("dialog", { name: "参与课题" });
  await expect(participationDialog).toBeVisible();
  await participationDialog.getByLabel(/论文署名意向/).selectOption("contribution");
  await participationDialog.getByRole("button", { name: /确认参与/ }).click();
  await expect(page.getByRole("status")).toContainText(/已参与|参与/);
  await expect(page.getByRole("button", { name: /取消参与|已参与/ })).toBeVisible();

  const detailActions = page.locator(".project-progress-actions");
  await detailActions.getByRole("button", { name: /^资助算力$/ }).click();
  await expect(page.getByRole("status")).toContainText(/资助算力.*提交|资助意向/);
  await expect(detailActions.getByRole("button", { name: /撤回资助算力/ })).toBeVisible();
  await detailActions.getByRole("button", { name: /^资助劳务$/ }).click();
  await expect(page.getByRole("status")).toContainText(/资助劳务.*提交|资助意向/);
  await expect(detailActions.getByRole("button", { name: /撤回资助劳务/ })).toBeVisible();
});

test("claim reason tooltip and sponsor contact card stay within viewport", async ({ page, isMobile }) => {
  const data = fixture();
  await loginAs(page, data.users.claimant, data.users.password);
  await page.goto(`/#/project/${data.projects.claim_occupied_id}`);
  const leaderButton = page.getByRole("button", { name: /已被认领|认领项目负责人|审批中/ }).first();
  await expect(leaderButton).toHaveAttribute("aria-disabled", "true");
  if (isMobile) {
    await leaderButton.evaluate((element) => element.click());
    await expect(page.getByRole("status")).toContainText(/已有|阶段|审批中|积分|认领/);
  } else {
    await leaderButton.hover();
    const tooltip = page.getByTestId("claim-reason-tooltip");
    await expect(tooltip).toContainText(/已有|阶段|审批中|积分|认领/);
    await expectWithinViewport(page, tooltip);
    await leaderButton.focus();
    await expect(tooltip).toBeVisible();
  }

  await ensureHomeLoaded(page);
  const card = projectCardByTitle(page, data.projects.with_relations_title);
  await card.scrollIntoViewIfNeeded();
  await card.locator(".contact-hover-trigger").last().hover();
  const contactCard = page.getByTestId("floating-contact-card");
  await expect(contactCard).toBeVisible();
  await expectWithinViewport(page, contactCard);

  const sponsorButton = card.getByRole("button", { name: /资助算力|撤回资助算力|资助劳务|撤回资助劳务/ }).first();
  await sponsorButton.scrollIntoViewIfNeeded();
  await expect(sponsorButton).toBeVisible();
  await sponsorButton.hover();
  const sponsorContactCard = page.getByTestId("floating-contact-card");
  await expect(sponsorContactCard).toBeVisible();
  await expect(sponsorContactCard).toContainText(/资助|审批通过|UID|未填写/);
  await expectWithinViewport(page, sponsorContactCard);
});

test("pending approval labels do not overflow", async ({ page }) => {
  const data = fixture();
  await loginAs(page, data.users.claimant, data.users.password);
  await page.goto(`/#/project/${data.projects.claim_pending_id}`);
  for (const name of [/项目负责人审批中/, /撤回认领第一单位/]) {
    const button = page.getByRole("button", { name }).first();
    await expect(button).toBeVisible();
    const overflow = await button.evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  }
});

test("approval workflow direct review handles compute sponsor flow", async ({ page }, testInfo) => {
  const data = fixture();
  await loginAs(page, data.users.sponsor, data.users.password);
  await page.goto(`/#/project/${data.projects.public_id}`);
  const detailActions = page.locator(".project-progress-actions");
  await detailActions.getByRole("button", { name: /^资助算力$/ }).click();
  await expect(page.getByRole("status")).toContainText(/资助算力.*提交|资助意向/);
  await expect(detailActions.getByRole("button", { name: /撤回资助算力/ })).toBeVisible();

  await page.goto("/#/dashboard");
  await page.getByRole("button", { name: "我的申请", exact: true }).click();
  await expect(page.getByText(/资助算力/).first()).toBeVisible();
  await captureApprovalScreenshot(page, testInfo, "my-applications-compute-pending.png");

  await loginAs(page, data.users.admin, data.users.password);
  await page.goto("/#/admin");
  await page.getByRole("button", { name: "申请审批", exact: true }).click();
  const sponsorGroup = page.getByTestId("admin-sponsor-group").filter({ hasText: /算力|资助算力/ }).first();
  await expect(sponsorGroup).toBeVisible();
  await captureApprovalScreenshot(page, testInfo, "admin-approval-compute-group.png");
  await sponsorGroup.getByRole("button", { name: "通过", exact: true }).click();
  await expect(page.getByTestId("admin-review-modal")).toHaveCount(0);
  await expect(page.getByRole("status")).toContainText(/已通过|审批/);

  await loginAs(page, data.users.sponsor, data.users.password);
  await page.goto("/#/dashboard");
  await page.getByRole("button", { name: "我的申请", exact: true }).click();
  await expect(page.getByText(/已通过|资助算力/).first()).toBeVisible();
  await captureApprovalScreenshot(page, testInfo, "my-applications-compute-approved.png");

  await page.goto(`/#/project/${data.projects.public_id}`);
  const updatedDetailActions = page.locator(".project-progress-actions");
  const approvedButton = updatedDetailActions.getByRole("button", { name: /撤回资助算力/ });
  await approvedButton.hover();
  await expect(page.getByTestId("floating-contact-card")).toContainText(/审批通过|资助算力/);
  await approvedButton.click();
  await expect(page.getByRole("status")).toContainText(/已撤回资助算力|已撤回资助/);

  await page.goto("/#/dashboard");
  await page.getByRole("button", { name: "我的申请", exact: true }).click();
  await expect(page.getByText(/资助算力/).first()).toBeVisible();
  await expect(page.getByText(/已撤回/).first()).toBeVisible();
});

test("my applications rejected quick actions resubmit directly to pending", async ({ page }) => {
  const data = fixture();
  await loginAs(page, data.users.claimant, data.users.password);
  await page.goto("/#/dashboard");
  await page.getByRole("button", { name: "我的申请", exact: true }).click();
  const rejectedClaimCard = page.getByTestId("my-application-card").filter({ hasText: data.projects.rejected_application_title }).filter({ hasText: /项目负责人|认领项目负责人/ }).first();
  await expect(rejectedClaimCard).toContainText("请补充项目负责人职责说明");
  await rejectedClaimCard.getByRole("button", { name: /重新提交申请/ }).click();
  const leadDialog = page.getByRole("dialog", { name: "认领项目负责人" });
  await expect(leadDialog).toBeVisible();
  await expect(leadDialog.getByText("上次审核意见：请补充项目负责人职责说明")).toBeVisible();
  await expect(leadDialog.getByLabel("负责人职责说明")).toHaveValue("E2E rejected leader message");
  await leadDialog.getByRole("button", { name: "提交审核" }).click();
  await expect(leadDialog).toBeHidden();
  await expect(rejectedClaimCard).toContainText(/待处理|审批中/);
  await expect(rejectedClaimCard).not.toContainText("请补充项目负责人职责说明");
  await expect(rejectedClaimCard.getByRole("button", { name: "查看课题" })).toBeVisible();

  const rejectedPaperCard = page.getByTestId("my-application-card").filter({ hasText: data.projects.rejected_application_title }).filter({ hasText: /第一单位|论文第一单位/ }).first();
  await expect(rejectedPaperCard).toContainText("请补充第一单位认领依据");
  await rejectedPaperCard.getByRole("button", { name: /重新认领第一单位/ }).click();
  await expect(page.getByRole("dialog", { name: /论文第一单位/ })).toHaveCount(0);
  await expect(rejectedPaperCard).toContainText(/待处理|审批中/);
  await expect(rejectedPaperCard).not.toContainText("请补充第一单位认领依据");
  await expect(rejectedPaperCard.getByRole("button", { name: /撤回认领第一单位/ })).toBeVisible();

  await loginAs(page, data.users.sponsor, data.users.password);
  await page.goto("/#/dashboard");
  await page.getByRole("button", { name: "我的申请", exact: true }).click();
  const rejectedSponsorCard = page.getByTestId("my-application-card").filter({ hasText: data.projects.rejected_application_title }).filter({ hasText: /资助算力/ }).first();
  await expect(rejectedSponsorCard).toContainText("请补充算力额度和周期");
  await rejectedSponsorCard.getByRole("button", { name: /重新提交资助算力/ }).click();
  await expect(page.getByTestId("sponsor-popover")).toHaveCount(0);
  await expect(rejectedSponsorCard).toContainText(/待处理|审批中/);
  await expect(rejectedSponsorCard).not.toContainText("请补充算力额度和周期");
  await expect(rejectedSponsorCard.getByRole("button", { name: "撤回资助算力" })).toBeVisible();

  const rejectedTokenCard = page.getByTestId("my-application-card").filter({ hasText: data.projects.rejected_application_title }).filter({ hasText: /资助 token/ }).first();
  await expect(rejectedTokenCard).toContainText("请补充 token 额度和周期");
  await expect(rejectedTokenCard.getByRole("button", { name: "查看课题" })).toBeVisible();
  await expect(rejectedTokenCard.getByRole("button", { name: /重新提交资助/ })).toHaveCount(0);
});
