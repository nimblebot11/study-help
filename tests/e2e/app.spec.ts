import { expect, test, type Page } from "@playwright/test";

// The app runs in local mode here (no Supabase), so each test starts with an empty browser.
// The clock is pinned to Wednesday 16 Dec 2026, 10:00, so dates and charts are predictable.
const NOW = new Date(2026, 11, 16, 10, 0, 0);

function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  return errors;
}

async function addClass(page: Page, code: string, name: string, instructor = "") {
  // On phones the sidebar is replaced by a tab bar, so "Add class" lives on the home screen.
  const add = page.getByRole("button", { name: /add (your first )?class/i }).filter({ visible: true });
  if (!(await add.count())) await page.goto("/app");
  await add.first().click();
  const dialog = page.getByRole("dialog", { name: "Add a class" });
  await dialog.getByLabel("Course code").fill(code);
  await dialog.getByLabel("Class name").fill(name);
  if (instructor) await dialog.getByLabel("Instructor").fill(instructor);
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
}

async function addAssignment(page: Page, title: string, due: string, points?: number) {
  const form = page.locator("form", { has: page.getByRole("heading", { name: "Add an assignment or exam" }) });
  await form.getByLabel("Title").fill(title);
  await form.getByLabel("Due date").fill(due);
  if (points != null) await form.getByLabel("Points").fill(String(points));
  await form.getByRole("button", { name: "Add" }).click();
  await expect(page.getByRole("cell", { name: new RegExp(`^${title}`) })).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: NOW });
});

test("landing page invites sign-up", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("semester");
  await expect(page.getByRole("link", { name: /get started/i })).toBeVisible();
  expect(errors).toEqual([]);
});

test("in local mode the sign-in page goes straight to the app", async ({ page }) => {
  await page.goto("/login");
  await expect(page).toHaveURL(/\/app$/);
  await expect(page.getByRole("heading", { name: "Welcome" })).toBeVisible();
});

test("a new student sets up a class, assignments, grades and study time", async ({ page, isMobile }) => {
  const errors = watchErrors(page);
  await page.goto("/app");
  await expect(page.getByRole("heading", { name: "Welcome" })).toBeVisible();

  await addClass(page, "ACC 222", "Managerial Accounting", "David Jenkins");
  await expect(page.getByText("ACC 222 · David Jenkins")).toBeVisible();

  await addAssignment(page, "Exam 1", "2026-12-18", 100);
  await addAssignment(page, "HW 1", "2026-12-10", 20);
  await expect(page.getByRole("row", { name: /Exam 1/ }).getByText("Exam", { exact: true })).toBeVisible();
  await expect(page.getByRole("row", { name: /HW 1/ }).getByText("Overdue")).toBeVisible();

  // Grade HW 1: it becomes done and the class grade appears.
  const grade = page.getByLabel("Grade for HW 1");
  await grade.fill("18/20");
  await grade.press("Enter");
  await expect(page.getByLabel("Status of HW 1")).toHaveValue("done");
  const gradeCard = page.locator(".kpi").filter({ hasText: "Current grade" });
  await expect(gradeCard).toContainText("90%");
  await expect(gradeCard).toContainText("18 of 20 points");

  // A bad grade is explained, not saved.
  const g2 = page.getByLabel("Grade for Exam 1");
  await g2.fill("A-");
  await g2.press("Enter");
  await expect(page.getByText(/Type a grade like/)).toBeVisible();

  // Log study time by hand.
  await page.goto("/app/study");
  await page.getByLabel("Minutes").fill("90");
  await page.getByRole("button", { name: "Log time" }).click();
  await expect(page.getByRole("cell", { name: "Logged by hand" })).toBeVisible();

  // Home shows it all.
  await page.goto("/app");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Week of Dec 14");
  await expect(page.getByText("1.5 of 15 study hours this week")).toBeVisible();
  const coming = page.locator(".card", { has: page.getByRole("heading", { name: "Coming up" }) });
  await expect(coming.getByText("Exam 1")).toBeVisible();
  if (!isMobile) await expect(page.getByRole("link", { name: /Managerial Accounting/ })).toContainText("90%");

  // Everything survives a reload.
  await page.reload();
  await expect(page.getByText("1.5 of 15 study hours this week")).toBeVisible();
  expect(errors).toEqual([]);
});

test("stopwatch logs time, and very long sessions are confirmed first", async ({ page }) => {
  await page.goto("/app");
  await addClass(page, "ECO 301", "Intermediate Micro");
  await page.goto("/app/study");
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await page.clock.fastForward("25:00");
  await expect(page.getByRole("timer")).toHaveText("25:00");
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  await page.clock.fastForward("10:00");
  await expect(page.getByRole("timer")).toHaveText("25:00");
  await page.getByRole("button", { name: "Stop and log" }).click();
  await expect(page.getByRole("cell", { name: "Stopwatch" })).toBeVisible();
  await expect(page.getByRole("row", { name: /Stopwatch/ }).getByRole("cell", { name: "25", exact: true })).toBeVisible();

  // Left running for 5 hours: asks before logging, and lets the student fix it.
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await page.clock.fastForward("05:00:00");
  await page.getByRole("button", { name: "Stop and log" }).click();
  const dialog = page.getByRole("dialog", { name: "Log this session?" });
  await expect(dialog).toContainText("5 hours");
  await dialog.getByLabel("Minutes studied").fill("50");
  await dialog.getByRole("button", { name: "Log it" }).click();
  await expect(page.getByRole("cell", { name: "50", exact: true })).toBeVisible();
});

test("pomodoro logs a focus block and stops after the break", async ({ page }) => {
  await page.goto("/app");
  await addClass(page, "BLS 342", "Business Law");
  await page.goto("/app/study");
  await page.getByLabel("Mode").selectOption("pomodoro");
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await expect(page.getByRole("timer")).toHaveText("25:00");
  await page.clock.fastForward("25:01");
  await expect(page.getByText("Break · not logged")).toBeVisible();
  await expect(page.getByRole("cell", { name: "Pomodoro" })).toHaveCount(1);
  await page.clock.fastForward("05:00");
  await expect(page.getByRole("button", { name: "Start", exact: true })).toBeVisible();
  await expect(page.getByRole("cell", { name: "Pomodoro" })).toHaveCount(1);
});

test("semester dates drive the countdown and week number", async ({ page }) => {
  await page.goto("/app");
  await addClass(page, "ACC 222", "Accounting");
  await page.goto("/app/settings");
  await page.getByLabel("Name").fill("Ryan");
  await page.getByLabel("Semester starts").fill("2027-01-25");
  await page.getByLabel("Semester ends").fill("2027-05-14");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Settings saved.")).toBeVisible();
  await page.goto("/app");
  await expect(page.getByText("Semester starts Jan 25 · 40 days to go")).toBeVisible();

  // End before start is refused.
  await page.goto("/app/settings");
  await page.getByLabel("Semester ends").fill("2027-01-01");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("The semester can't end before it starts.")).toBeVisible();
});

test("calendar shows work on its day", async ({ page }) => {
  await page.goto("/app");
  await addClass(page, "ACC 222", "Accounting");
  await addAssignment(page, "Final exam", "2027-02-10", 100);
  await page.goto("/app/calendar");
  await page.getByRole("button", { name: "Next month" }).click();
  await page.getByRole("button", { name: "Next month" }).click();
  await expect(page.getByRole("heading", { name: "Feb 2027" })).toBeVisible();
  await expect(page.locator(".cal.big").getByText("Final exam")).toBeVisible();
});

test("editing and deleting a class", async ({ page }) => {
  await page.goto("/app");
  await addClass(page, "TMP 100", "Temporary");
  await addAssignment(page, "Quiz", "2026-12-20");
  await page.getByRole("button", { name: "Edit class" }).click();
  const dialog = page.getByRole("dialog", { name: "Edit class" });
  await dialog.getByLabel("Meets").fill("TR 1:15");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("TMP 100 · TR 1:15")).toBeVisible();

  await page.getByRole("button", { name: "Edit class" }).click();
  await page.getByRole("button", { name: "Delete class" }).click();
  await page.getByRole("button", { name: "Delete class and all its work?" }).click();
  await expect(page.getByRole("heading", { name: "Welcome" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Welcome" })).toBeVisible();
});

test("dialogs close with Escape and the Canvas link must be https", async ({ page }) => {
  await page.goto("/app");
  await page.getByRole("button", { name: /add your first class/i }).click();
  const dialog = page.getByRole("dialog", { name: "Add a class" });
  await dialog.getByLabel("Course code").fill("X 1");
  await dialog.getByLabel("Class name").fill("X");
  await dialog.getByLabel(/Canvas link/).fill("http://example.com");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeVisible(); // the browser's own url/https checks or ours keep it open
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});

test("no page scrolls sideways on a small phone", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto("/app");
  await addClass(page, "ACC 222", "Managerial Accounting");
  await addAssignment(page, "A very long assignment title that keeps going and going", "2026-12-18", 10);
  for (const path of ["/", "/login", "/app", "/app/study", "/app/calendar", "/app/settings"]) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    const width = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(width, `${path} is ${width}px wide`).toBeLessThanOrEqual(360);
  }
});

test("pages have their own titles, and dialogs keep keyboard focus inside", async ({ page, isMobile }) => {
  test.skip(isMobile, "keyboard test");
  await page.goto("/app/settings");
  await expect(page).toHaveTitle(/^Settings · /);
  await page.goto("/app");
  await expect(page).toHaveTitle(/^Welcome · /);
  const opener = page.getByRole("button", { name: /add (your first )?class/i }).first();
  await opener.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Add a class" });
  await expect(dialog).toBeVisible();
  for (let i = 0; i < 25; i++) {
    await page.keyboard.press("Tab");
    expect(await dialog.evaluate((d) => d.contains(document.activeElement))).toBe(true);
  }
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(opener).toBeFocused();
});

test("calendar days can be reached with the arrow keys", async ({ page, isMobile }) => {
  test.skip(isMobile, "keyboard test");
  await page.goto("/app/calendar");
  const today = page.getByRole("button", { name: /^Dec 16/ });
  await today.focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("button", { name: /^Dec 17/ })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("button", { name: /^Dec 31/ })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("button", { name: /^Jan 7/ })).toBeFocused();
  await expect(page.getByRole("heading", { name: "Jan 2027" })).toBeVisible();
});

test("phones get a bottom tab bar", async ({ page, isMobile }) => {
  test.skip(!isMobile, "phone layout");
  await page.goto("/app");
  const tabs = page.getByRole("navigation", { name: "Main" });
  await expect(tabs).toBeVisible();
  await tabs.getByRole("link", { name: "Calendar" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Calendar" })).toBeVisible();
  await expect(tabs.getByRole("link", { name: "Calendar" })).toHaveAttribute("aria-current", "page");
});
