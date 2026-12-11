const { app, BrowserWindow, session } = require("electron");
const path = require("node:path");
app.setName("Doctor Zhivago");

function createWindow() {
  const win = new BrowserWindow({
    width: 1440,
    height: 980,
    minWidth: 560,
    minHeight: 680,
    title: "Doctor Zhivago",
    backgroundColor: "#f7f7f2",
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", (event, url) => {
    if (!url.startsWith(process.env.MEDVAULT_DEV_URL || "file://"))
      event.preventDefault();
  });
  if (process.env.MEDVAULT_DEV_URL) win.loadURL(process.env.MEDVAULT_DEV_URL);
  else win.loadFile(path.join(__dirname, "../dist/index.html"));
}
app.whenReady().then(() => {
  session.defaultSession.setPermissionRequestHandler(
    (_contents, _permission, callback) => callback(false),
  );
  createWindow();
  app.on("activate", () => {
    if (!BrowserWindow.getAllWindows().length) createWindow();
  });
});
app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
