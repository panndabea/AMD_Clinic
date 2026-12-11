import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import JSZip from "jszip";
import { readFile } from "node:fs/promises";
import gold from "../data/gold/patient_01.json" with { type: "json" };

async function screenshot(page: Page, name: string) {
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({
    path: `artifacts/${name}.png`,
    fullPage: true,
    animations: "disabled",
  });
}
async function saveFolder(page: Page, name: string) {
  const pending = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Save appointment folder", exact: true })
    .click();
  const download = await pending;
  await download.saveAs(`artifacts/${name}.zip`);
  return JSZip.loadAsync(await readFile(`artifacts/${name}.zip`));
}
async function makeReady(page: Page) {
  await page
    .getByRole("button", { name: "Create my appointment folder" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Your appointment folder is ready." }),
  ).toBeVisible();
}

test("cardiology knowledge, source quotes, original PDFs and a one-page brief", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Good morning, Lukas." }),
  ).toBeVisible();
  await screenshot(page, "home-desktop");
  await page
    .getByRole("button", { name: /Prepare for my appointment/ })
    .click();
  await expect(page.getByText("ECG report needs updating")).toBeVisible();
  await expect(
    page.getByText("22 months old. The visit checklist accepts 12 months."),
  ).toBeVisible();
  await expect(
    page.getByText("Heart ultrasound report is missing"),
  ).toBeVisible();
  await expect(page.getByRole("checkbox")).toHaveCount(6);
  await expect(
    page.getByRole("checkbox", {
      name: "Include Medication plan, 14 September 2026",
    }),
  ).toBeChecked();
  await expect(
    page.getByRole("checkbox", {
      name: "Include Allergy passport, 19 May 2009",
    }),
  ).toBeChecked();
  await screenshot(page, "cardiology-checklist");
  await page.getByRole("button", { name: "View report", exact: true }).click();
  await page
    .getByText("Sinus rhythm, HR 68, QTc 421 ms, no ischemia", { exact: true })
    .click();
  await expect(page.getByRole("dialog")).toContainText(
    "Normal sinus rhythm, no signs of ischemia",
  );
  await page.getByRole("button", { name: "View original document" }).click();
  await expect(page.getByTitle("Original document: ECG report")).toBeVisible();
  await page.keyboard.press("Escape");
  await makeReady(page);
  const accessibility = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  expect(accessibility.violations.map((v) => v.id)).toEqual([]);
  await page.getByText("Review the one-page brief", { exact: true }).click();
  await expect(
    page.getByText("Bisoprolol 5 mg 1-0-0", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Review selected documents" }).click();
  const zip = await saveFolder(page, "Doctor-Zhivago-Cardiology-Folder");
  expect(Object.keys(zip.files)).toHaveLength(8);
  const sources = JSON.parse(
    await zip.file("source-notes.json")!.async("string"),
  );
  expect(sources.documents.map((doc: { id: string }) => doc.id).sort()).toEqual(
    [...gold.expected.share_by_default].sort(),
  );
  expect(
    sources.facts.find((fact: { drug?: string }) => fact.drug === "Bisoprolol")
      .value,
  ).toBe("Bisoprolol 5 mg 1-0-0");
  for (const id of gold.expected.share_by_default) {
    const entry = Object.values(zip.files).find((file) =>
      file.name.includes(`-${id}-`),
    )!;
    const filename = gold.registry.find(
      (document) => document.doc_id === id,
    )!.file;
    expect(await entry.async("nodebuffer")).toEqual(
      await readFile(`data/synthetic/patient_01/${filename}`),
    );
  }
  expect(Object.keys(zip.files).some((name) => /D09|D10/.test(name))).toBe(
    false,
  );
  const brief = await zip.file("00-Appointment-brief.pdf")!.async("string");
  expect(brief.match(/\/Type \/Page\b/g)).toHaveLength(1);
  expect(brief).toContain("Bisoprolol 5 mg");
  expect(brief).not.toContain("Psychotherapy");
  await screenshot(page, "appointment-ready");
  expect(errors).toEqual([]);
});

test("sensitive opt-in and deselection do not leak facts from unselected documents", async ({
  page,
}) => {
  await page.goto("/#/prepare");
  await page
    .getByRole("checkbox", { name: "Include ECG report, 8 February 2025" })
    .uncheck();
  await page
    .getByRole("checkbox", {
      name: "Include Medication plan, 14 September 2026",
    })
    .uncheck();
  await page.getByText("Other records · 4", { exact: true }).click();
  const therapy = page.getByRole("checkbox", {
    name: "Include Psychotherapy summary, 2 July 2026",
  });
  await expect(therapy).not.toBeChecked();
  await therapy.check();
  await page
    .getByRole("checkbox", {
      name: "Include Medication plan, 12 February 2025",
    })
    .check();
  await makeReady(page);
  const zip = await saveFolder(page, "explicit-sensitive-opt-in");
  expect(Object.keys(zip.files).some((name) => name.includes("-D09-"))).toBe(
    true,
  );
  expect(Object.keys(zip.files).some((name) => name.includes("-D07-"))).toBe(
    false,
  );
  const sources = JSON.parse(
    await zip.file("source-notes.json")!.async("string"),
  );
  expect(
    sources.facts.some((fact: { type: string }) => fact.type === "medication"),
  ).toBe(false);
  const brief = await zip.file("00-Appointment-brief.pdf")!.async("string");
  expect(brief).not.toContain("Bisoprolol 2.5");
  expect(brief).not.toContain("22 months");
  expect(brief).toContain("No current medication source was selected.");
});

test("consent, pause, corrected consultation, missing ultrasound and persistence", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Transcribe consultation", exact: true })
    .click();
  const start = page.getByRole("button", { name: "Start transcription" });
  await expect(start).toBeDisabled();
  await page.getByRole("checkbox", { name: /Everyone involved/ }).check();
  await start.click();
  await page.setViewportSize({ width: 600, height: 760 });
  await page
    .getByRole("heading", { name: "Your conversation is being transcribed." })
    .focus();
  await page.evaluate(() => window.scrollTo(0, 0));
  const bounds = await page
    .getByRole("button", { name: "Finish transcription" })
    .boundingBox();
  expect(bounds!.y + bounds!.height).toBeLessThan(760);
  await screenshot(page, "compact-transcription");
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  const timer = await page.locator(".elapsed").innerText();
  await page.waitForTimeout(1150);
  await expect(page.locator(".elapsed")).toHaveText(timer);
  await page.getByRole("button", { name: "Resume", exact: true }).click();
  await page.getByRole("button", { name: "Finish transcription" }).click();
  await expect(
    page.getByRole("heading", { name: "Your consultation is ready." }),
  ).toBeVisible({ timeout: 10000 });
  await page.setViewportSize({ width: 1440, height: 1100 });
  await page
    .getByRole("button", { name: "Read full transcript", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toContainText(
    "The September plan is the latest document.",
  );
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Edit summary" }).click();
  await page
    .getByLabel("Consultation summary", { exact: true })
    .fill("Lukas reviewed the cardiology documents. Corrected by Lukas.");
  await page.getByRole("button", { name: "Finish editing" }).click();
  await screenshot(page, "consultation-review");
  await page.getByRole("button", { name: "Save to my health records" }).click();
  await page.getByRole("button", { name: /Heart ultrasound report/ }).click();
  await page
    .getByRole("button", { name: "Try a sample heart ultrasound report" })
    .click();
  await page.getByRole("button", { name: "Add to my records" }).click();
  await expect(page.locator(".is-missing")).toHaveCount(0);
  await page.reload();
  await expect(page.locator(".is-missing")).toHaveCount(0);
  await page
    .locator(".timeline-card")
    .filter({ hasText: "Preparing for your cardiology appointment." })
    .click();
  await expect(page.getByRole("dialog")).toContainText("Corrected by Lukas.");
  await page.keyboard.press("Escape");
  await page
    .getByRole("button", { name: "Prepare for my next appointment" })
    .click();
  await expect(
    page.getByText("Heart ultrasound report is missing"),
  ).toHaveCount(0);
  await expect(page.getByText("ECG report needs updating")).toBeVisible();
});

test("an imported private file is shared only after selection and keeps its original bytes", async ({
  page,
}) => {
  await page.goto("/#/upload");
  const bytes = Buffer.from(
    "Fictional imported document. Preserve these original bytes.",
  );
  await page.getByLabel("Choose a medical document").setInputFiles({
    name: "Personal-notes.txt",
    mimeType: "text/plain",
    buffer: bytes,
  });
  await page.getByLabel("Document title").fill("My personal notes");
  await page
    .getByLabel("Health topic", { exact: true })
    .selectOption("other-care");
  await expect(
    page.getByRole("checkbox", {
      name: "Leave this document out of suggested appointment folders.",
    }),
  ).toBeChecked();
  await page.getByRole("button", { name: "Add to my records" }).click();
  await page.getByRole("button", { name: /My personal notes/ }).click();
  await expect(
    page.getByRole("link", { name: "Save original document" }),
  ).toBeVisible();
  await page.getByLabel("Filed under").selectOption("heart-health");
  await page.getByRole("button", { name: "Save changed topic" }).click();
  await page.goto("/#/prepare");
  await page.getByText("Other records · 5", { exact: true }).click();
  const include = page.getByRole("checkbox", {
    name: "Include My personal notes, 11 December 2026",
  });
  await expect(include).not.toBeChecked();
  await include.check();
  await makeReady(page);
  const zip = await saveFolder(page, "original-document-export");
  const entry = Object.values(zip.files).find((file) =>
    file.name.endsWith(".txt"),
  )!;
  expect(await entry.async("nodebuffer")).toEqual(bytes);
});

test("accessibility, keyboard focus and the simplified narrow layout", async ({
  page,
}) => {
  const routes = [
    "home",
    "consent",
    "records",
    "topic/heart-health",
    "topic/medications",
    "topic/other-care",
    "upload",
    "prepare",
    "review",
  ];
  const findings: unknown[] = [];
  for (const route of routes) {
    await page.goto(`/#/${route}`);
    const result = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    findings.push(
      ...result.violations.map((v) => ({
        route,
        id: v.id,
        nodes: v.nodes.map((n) => ({
          target: n.target,
          issue: n.failureSummary,
        })),
      })),
    );
  }
  expect(findings).toEqual([]);
  await page.setViewportSize({ width: 390, height: 844 });
  for (const route of routes) {
    await page.goto(`/#/${route}`);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
      `${route} overflows`,
    ).toBe(true);
    if (route === "home") await screenshot(page, "home-mobile");
  }
  await page.goto("/");
  await page.getByRole("button", { name: "A little help" }).click();
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("button", { name: "Close dialog" }),
  ).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(
    page.getByRole("button", { name: "Got it, thank you" }),
  ).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("button", { name: "A little help" }),
  ).toBeFocused();
});
