/**
 * Regression checks for the 20 Dec 2026 organizer QA report (local demo seed only).
 * Writes test data (sponsor, agenda item, speaker, phase) into the LOCAL database.
 */
import fs from "node:fs";
import { test, expect, type Page } from "@playwright/test";
import {
  AUTH_STATE_PATH,
  DEMO_HACKATHON_EVENT_ID,
  DEMO_ORGANIZER_ID,
  DEMO_SUMMIT_EVENT_ID,
} from "./helpers/demo";

const nav = { waitUntil: "domcontentloaded" as const, timeout: 120_000 };
const stamp = Date.now().toString(36);

function noSession(): boolean {
  try {
    const json = JSON.parse(fs.readFileSync(AUTH_STATE_PATH, "utf8")) as { cookies?: unknown[] };
    return !json.cookies?.length;
  } catch {
    return true;
  }
}

const summit = `/organizer/${DEMO_ORGANIZER_ID}/events/${DEMO_SUMMIT_EVENT_ID}`;
const hackathon = `/organizer/${DEMO_ORGANIZER_ID}/events/${DEMO_HACKATHON_EVENT_ID}`;

async function openDialog(page: Page, button: RegExp) {
  const dialog = page.getByRole("dialog");
  // Retry until hydrated: a click before React attaches handlers does nothing.
  await expect(async () => {
    await page.getByRole("button", { name: button }).first().click();
    await expect(dialog).toBeVisible({ timeout: 3_000 });
  }).toPass({ timeout: 60_000 });
  return dialog;
}

test.describe("organizer QA fixes (Dec 2026)", () => {
  test.describe.configure({ mode: "serial" });
  test.beforeEach(() => test.skip(noSession(), "No demo organizer session."));
  test.setTimeout(240_000);

  test("C-06/C-07 sponsor name keeps focus and Save saves", async ({ page }) => {
    await page.goto(`${summit}/sponsors`, nav);
    const dialog = await openDialog(page, /^Add$/);
    const name = `Quantara Cloud ${stamp}`;
    await dialog.locator("#org-name").pressSequentially(name, { delay: 20 });
    await expect(dialog.locator("#org-name")).toHaveValue(name);
    await dialog.getByRole("button", { name: "Preview card" }).click();
    await expect(dialog.getByText(name)).toBeVisible();
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(page.getByRole("dialog")).toBeHidden({ timeout: 30_000 });
    await page.reload(nav);
    await expect(page.getByText(name).first()).toBeVisible({ timeout: 30_000 });
  });

  test("C-01/C-03/C-04 agenda opens again, rejects out-of-range and clashing items", async ({
    page,
  }) => {
    await page.goto(`${summit}/agenda`, nav);
    const fill = async (dialog: ReturnType<Page["getByRole"]>, date: string, title: string) => {
      await dialog.locator('input[name="title"]').fill(title);
      await dialog.locator("#agenda-date").fill(date);
      await dialog.locator('input[name="startTime"]').fill("10:00");
      await dialog.locator('input[name="endTime"]').fill("11:00");
      await dialog.locator('input[name="location"]').fill(`QA Hall ${stamp}`);
    };
    let dialog = await openDialog(page, /^Add item$/);
    await fill(dialog, "03/01/2027", `QA keynote ${stamp}`);
    await dialog.getByRole("button", { name: "Add session" }).click();
    await expect(page.getByRole("dialog")).toBeHidden({ timeout: 30_000 });

    // C-01: the dialog opens a second time without a reload.
    dialog = await openDialog(page, /^Add item$/);
    await fill(dialog, "03/01/2027", `QA clash ${stamp}`);
    await dialog.getByRole("button", { name: "Add session" }).click();
    await expect(dialog.getByText(/already in that location/)).toBeVisible({ timeout: 30_000 });

    // Typed values survive the refusal (form is not reset).
    await expect(dialog.locator(`input[name="title"]`)).toHaveValue(`QA clash ${stamp}`);
    await dialog.locator("#agenda-date").fill("05/01/2027");
    await dialog.getByRole("button", { name: "Add session" }).click();
    await expect(dialog.getByText(/after the event ends/)).toBeVisible({ timeout: 30_000 });
  });

  test("C-20/C-21 speaker phone is validated and speakers can be edited and removed", async ({
    page,
  }) => {
    await page.goto(`${summit}/speakers/create-speaker`, nav);
    const name = `QA Speaker ${stamp}`;
    await page.locator("#speaker-name").fill(name);
    await page.locator("#speaker-title").fill("Tester");
    await page.locator("#speaker-company").fill("Avoeline QA");
    const phone = page.locator('input[name="phone"]');
    await phone.fill("abc");
    expect(await phone.evaluate((el: HTMLInputElement) => el.checkValidity())).toBe(false);
    await phone.fill("+92 300 1234567");
    await page.getByRole("button", { name: "Save speaker" }).click();
    await expect(page).toHaveURL(/\/speakers$/, { timeout: 60_000 });

    const card = page.locator("div", { has: page.getByRole("heading", { name }) }).last();
    await card.getByRole("link", { name: "Edit" }).click();
    await page.locator("#speaker-company").fill("Avoeline QA Edited");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page).toHaveURL(/\/speakers$/, { timeout: 60_000 });
    await expect(page.getByText(/Avoeline QA Edited/).first()).toBeVisible();
    await expect(page.getByText("Assigned Speaker Session")).toHaveCount(0);

    const edited = page.locator("div", { has: page.getByRole("heading", { name }) }).last();
    await edited.getByRole("button", { name: "Remove" }).click();
    await page.getByRole("dialog").last().getByRole("button", { name: "Remove" }).click();
    await expect(page.getByRole("heading", { name })).toHaveCount(0, { timeout: 30_000 });
  });

  test("H-01 phase with an open/close window saves (event stored with a timezone label)", async ({
    page,
  }) => {
    await page.goto(`${hackathon}/tasks`, nav);
    const dialog = await openDialog(page, /Add Phase/);
    await dialog.locator("#phase-name").fill(`QA window ${stamp}`);
    await dialog.locator("#phase-opens").fill("01/03/2027");
    await dialog.locator("#phase-closes").fill("02/03/2027");
    await dialog.getByRole("button", { name: "Save phase" }).click();
    await expect(page.getByText(/didn.t load/i)).toHaveCount(0);
    await expect(page.getByText("Phase saved.").first()).toBeVisible({ timeout: 60_000 });
  });

  test("C-09 certificate editor does not autosave without edits", async ({ page }) => {
    await page.goto(`${summit}/certificates/making-template`, nav);
    await page.waitForLoadState("networkidle", { timeout: 60_000 }).catch(() => undefined);
    await page.waitForTimeout(3000);
    let posts = 0;
    page.on("request", (r) => {
      if (r.method() === "POST" && r.headers()["next-action"]) posts += 1;
    });
    await page.waitForTimeout(8000);
    expect(posts).toBe(0);
  });
});
