import { _electron } from "playwright";
import electron from "electron";
import path from "node:path";

const packaged = process.argv.includes("--packaged");
const app = await _electron.launch({
  executablePath: packaged
    ? path.resolve("release/Doctor Zhivago.app/Contents/MacOS/Electron")
    : electron,
  args: packaged ? [] : ["."],
});
try {
  const page = await app.firstWindow();
  page.setDefaultTimeout(15000);
  await page.getByRole("heading", { name: "Good morning, Lukas." }).waitFor();
  await page
    .getByRole("button", { name: /Prepare for my appointment/ })
    .click();
  await page
    .getByRole("button", { name: "Create my appointment folder" })
    .click();
  const target = path.resolve("artifacts/native-cardiology-folder.zip");
  await app.evaluate(({ session }, target) => {
    globalThis.medvaultDownloadState = "pending";
    session.defaultSession.once("will-download", (_event, item) => {
      item.setSavePath(target);
      item.once("done", (_event, state) => {
        globalThis.medvaultDownloadState = state;
      });
    });
  }, target);
  await page
    .getByRole("button", { name: "Save appointment folder", exact: true })
    .click();
  await page.waitForFunction(
    () =>
      document.querySelector(".download-success") ||
      document.querySelector(".error-message"),
  );
  if (await page.locator(".error-message").count())
    throw new Error(await page.locator(".error-message").innerText());
  const state = await app.evaluate(
    () =>
      new Promise((resolve) => {
        const started = Date.now();
        const interval = setInterval(() => {
          if (
            globalThis.medvaultDownloadState !== "pending" ||
            Date.now() - started > 15000
          ) {
            clearInterval(interval);
            resolve(globalThis.medvaultDownloadState);
          }
        }, 100);
      }),
  );
  if (state !== "completed") throw new Error(`Native download state: ${state}`);
  await page.getByRole("button", { name: "Back to home", exact: true }).click();
  await page.getByRole("button", { name: /Transcribe consultation/ }).click();
  await page.getByRole("checkbox", { name: /Everyone involved/ }).check();
  await page.getByRole("button", { name: "Start transcription" }).click();
  await page.getByRole("button", { name: "Finish transcription" }).click();
  await page
    .getByRole("heading", { name: "Your consultation is ready." })
    .waitFor();
  await page.screenshot({
    path: "artifacts/desktop-native.png",
    fullPage: true,
  });
  console.log(
    "Native Electron window: launch, knowledge-based PDF export, consent, transcription and review passed.",
  );
} finally {
  await app.close();
}
