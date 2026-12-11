import { cp, mkdir, rm, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import path from "node:path";
import electron from "electron";

if (process.platform !== "darwin")
  throw new Error(
    "This packaging command builds the local macOS app. Use npm run desktop on other platforms.",
  );
const destination = path.resolve("release/Doctor Zhivago.app");
await mkdir("release", { recursive: true });
// Recreate only the generated app bundle; preserve framework-relative symlinks.
await rm(destination, { recursive: true, force: true });
const electronApp = path.resolve(electron, "../../..");
await cp(electronApp, destination, {
  recursive: true,
  verbatimSymlinks: true,
});
const application = path.join(destination, "Contents/Resources/app");
await mkdir(application, { recursive: true });
await cp("dist", path.join(application, "dist"), { recursive: true });
await cp("electron", path.join(application, "electron"), { recursive: true });
await writeFile(
  path.join(application, "package.json"),
  JSON.stringify({
    name: "medvault",
    version: "0.1.0",
    productName: "Doctor Zhivago",
    main: "electron/main.cjs",
  }),
);
const plist = path.join(destination, "Contents/Info.plist");
for (const [key, value] of Object.entries({
  CFBundleDisplayName: "Doctor Zhivago",
  CFBundleName: "Doctor Zhivago",
  CFBundleIdentifier: "local.medvault.prototype",
  CFBundleShortVersionString: "0.1.0",
})) {
  execFileSync("/usr/bin/plutil", ["-replace", key, "-string", value, plist]);
}
execFileSync(
  "/usr/bin/codesign",
  ["--force", "--deep", "--sign", "-", destination],
  { stdio: "inherit" },
);
console.log(`Ready to open: ${destination}`);
