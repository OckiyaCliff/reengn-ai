const { app, BrowserWindow, Menu, ipcMain, shell, session } = require("electron");
const path = require("path");
const virtualcam = require("./virtualcam-bridge");

const DEFAULT_PROD_URL = "https://reengn.online/studio";
const DEFAULT_DEV_URL = "http://localhost:3000/studio";

function getStudioUrl() {
  if (process.env.REENGN_STUDIO_URL) return process.env.REENGN_STUDIO_URL;
  return app.isPackaged ? DEFAULT_PROD_URL : DEFAULT_DEV_URL;
}

const IN_APP_HOSTS = new Set([
  "reengn.online",
  "www.reengn.online",
  "localhost",
  "127.0.0.1",
  "accounts.google.com",
  "checkout.stripe.com",
  "checkout.paystack.com",
  "checkout.flutterwave.com",
]);

function isInAppUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    return IN_APP_HOSTS.has(parsed.hostname);
  } catch {
    return false;
  }
}

/** @type {BrowserWindow | null} */
let mainWindow = null;
/** @type {BrowserWindow | null} */
let companionWindow = null;

function buildOfflineHtml(targetUrl, reason) {
  const safeReason = String(reason || "Unable to connect").replace(/[<>&"]/g, "");
  return `<!DOCTYPE html>
  <html lang="en">
    <head>
      <meta charset="utf-8" />
      <title>reengn — Connection Retry</title>
      <style>
        body { margin:0; min-height:100vh; display:flex; align-items:center; justify-content:center; background:#060608; color:#f5f5f3; font-family:system-ui,-apple-system,sans-serif; }
        .card { max-width:420px; width:90%; background:#0c0c10; border:1px solid rgba(255,255,255,0.1); border-radius:24px; padding:28px; text-align:center; }
        h1 { font-size:20px; margin:0 0 8px; }
        p { color:#a1a1aa; font-size:13px; margin:0 0 20px; line-height:1.5; }
        code { font-size:11px; color:#e85d24; display:block; margin-bottom:18px; }
        a { display:inline-block; background:#fff; color:#000; text-decoration:none; font-weight:600; font-size:13px; padding:10px 22px; border-radius:999px; }
      </style>
    </head>
    <body>
      <div class="card">
        <h1>Unable to reach reengn</h1>
        <p>Check your internet connection (or local dev server) and retry.</p>
        <code>${safeReason}</code>
        <a href="${targetUrl}">Retry Studio</a>
      </div>
    </body>
  </html>`;
}

function createMainWindow() {
  const studioUrl = getStudioUrl();
  const iconPath = path.join(__dirname, "..", "assets", "icon.png");

  mainWindow = new BrowserWindow({
    width: 1320,
    height: 860,
    minWidth: 960,
    minHeight: 640,
    title: "reengn",
    icon: iconPath,
    backgroundColor: "#060608",
    titleBarStyle: process.platform === "darwin" ? "hiddenInset" : "default",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.loadURL(studioUrl);

  mainWindow.webContents.on(
    "did-fail-load",
    (_e, errorCode, errorDesc, validatedURL, isMainFrame) => {
      // Ignore subframes and benign redirects / aborts (-3)
      if (!isMainFrame || errorCode === -3) return;
      if (validatedURL && !validatedURL.startsWith("data:")) {
        mainWindow.loadURL(
          `data:text/html;charset=utf-8,${encodeURIComponent(
            buildOfflineHtml(studioUrl, `${errorDesc} (${errorCode})`)
          )}`
        );
      }
    }
  );

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isInAppUrl(url)) {
      mainWindow.loadURL(url);
      return { action: "deny" };
    }
    shell.openExternal(url);
    return { action: "deny" };
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
    virtualcam.stop();
    if (companionWindow && !companionWindow.isDestroyed()) {
      companionWindow.close();
    }
  });
}

function createCompanionWindow() {
  if (companionWindow && !companionWindow.isDestroyed()) {
    companionWindow.focus();
    return;
  }

  const iconPath = path.join(__dirname, "..", "assets", "icon.png");
  companionWindow = new BrowserWindow({
    width: 460,
    height: 680,
    minWidth: 400,
    minHeight: 560,
    title: "reengn Cam — Native Virtual Camera",
    icon: iconPath,
    backgroundColor: "#060608",
    parent: mainWindow ?? undefined,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  companionWindow.loadFile(path.join(__dirname, "companion.html"));
  companionWindow.on("closed", () => {
    companionWindow = null;
  });
}

function setupMenu() {
  const template = [
    ...(process.platform === "darwin"
      ? [
          {
            label: app.name,
            submenu: [
              { role: "about" },
              { type: "separator" },
              { role: "hide" },
              { role: "hideOthers" },
              { role: "unhide" },
              { type: "separator" },
              { role: "quit" },
            ],
          },
        ]
      : []),
    {
      label: "Studio",
      submenu: [
        {
          label: "Open reengn Cam",
          accelerator: "CmdOrCtrl+Shift+V",
          click: () => createCompanionWindow(),
        },
        {
          label: "Reload Studio",
          accelerator: "CmdOrCtrl+R",
          click: () => mainWindow?.reload(),
        },
        { type: "separator" },
        { role: "quit" },
      ],
    },
    {
      label: "Edit",
      submenu: [
        { role: "undo" },
        { role: "redo" },
        { type: "separator" },
        { role: "cut" },
        { role: "copy" },
        { role: "paste" },
        { role: "selectAll" },
      ],
    },
    {
      label: "View",
      submenu: [
        { role: "togglefullscreen" },
        ...(!app.isPackaged ? [{ role: "toggleDevTools" }] : []),
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    const allowedPermissions = new Set([
      "media",
      "mediaKeySystem",
      "notifications",
      "camera",
      "microphone",
      "clipboard-sanitized-write",
    ]);

    session.defaultSession.setPermissionRequestHandler(
      (_wc, permission, callback) => {
        callback(allowedPermissions.has(permission));
      }
    );

    session.defaultSession.setPermissionCheckHandler((_wc, permission) => {
      return allowedPermissions.has(permission);
    });

    setupMenu();
    createMainWindow();

    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
    });
  });
}

app.on("window-all-closed", () => {
  virtualcam.stop();
  if (process.platform !== "darwin") app.quit();
});

ipcMain.handle("open-companion", () => {
  createCompanionWindow();
  return true;
});

ipcMain.handle("get-config", () => ({
  studioUrl: getStudioUrl(),
  platform: process.platform,
  version: app.getVersion(),
  packaged: app.isPackaged,
  virtualCam: virtualcam.status(),
}));

ipcMain.handle("open-external", (_e, url) => {
  if (typeof url === "string" && /^https?:/i.test(url)) {
    shell.openExternal(url);
  }
});

ipcMain.handle("virtualcam-start", (_e, opts) => {
  return virtualcam.start(opts || {});
});

ipcMain.handle("virtualcam-stop", () => {
  return virtualcam.stop();
});

ipcMain.handle("virtualcam-status", () => {
  return virtualcam.status();
});

ipcMain.handle("virtualcam-frame", (_e, payload) => {
  if (!payload || !payload.data) {
    return { ok: false, error: "empty frame" };
  }
  let data = payload.data;
  if (data instanceof ArrayBuffer) {
    data = Buffer.from(data);
  } else if (ArrayBuffer.isView(data)) {
    data = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
  } else if (Array.isArray(data)) {
    data = Buffer.from(data);
  } else if (!Buffer.isBuffer(data)) {
    return { ok: false, error: "unsupported frame data type" };
  }
  return virtualcam.sendFrame({
    width: payload.width,
    height: payload.height,
    data,
  });
});
