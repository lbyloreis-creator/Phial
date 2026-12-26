const { app, BrowserWindow, ipcMain, Menu, screen } = require('electron');
const path = require('path');

const COLLAPSED_SIZE = 92; // Houses the 68px glass orb + soft outer glow
const EXPANDED_W = 286;
const EXPANDED_H = 382;

let win = null;
let expanded = false;
let alwaysOnTopEnabled = true;

function createOrbWindow() {
  const { workArea } = screen.getPrimaryDisplay();
  const startX = workArea.x + workArea.width - COLLAPSED_SIZE - 28;
  const startY = workArea.y + workArea.height - COLLAPSED_SIZE - 28;

  win = new BrowserWindow({
    width: COLLAPSED_SIZE,
    height: COLLAPSED_SIZE,
    x: startX,
    y: startY,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    alwaysOnTop: true,
    resizable: false,
    maximizable: false,
    minimizable: false,
    fullscreenable: false,
    hasShadow: false,
    skipTaskbar: false,
    roundedCorners: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });

  // Keep floating above regular windows including fullscreen-friendly editors
  win.setAlwaysOnTop(true, 'floating');
  if (process.platform === 'darwin') {
    win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  }

  const distIndex = path.join(__dirname, '../dist/index.html');
  win.loadFile(distIndex, { query: { desktop: '1' } });

  win.on('closed', () => {
    win = null;
  });
}

// Keep the orb anchored in place when expanding/collapsing the popover above it
ipcMain.on('orb:set-expanded', (_event, nextExpanded) => {
  if (!win || win.isDestroyed()) return;
  const want = Boolean(nextExpanded);
  if (want === expanded) return;

  const bounds = win.getBounds();
  const bottomRightX = bounds.x + bounds.width;
  const bottomRightY = bounds.y + bounds.height;

  const newW = want ? EXPANDED_W : COLLAPSED_SIZE;
  const newH = want ? EXPANDED_H : COLLAPSED_SIZE;

  const { workArea } = screen.getDisplayMatching(bounds);
  const clampedX = Math.max(
    workArea.x + 6,
    Math.min(workArea.x + workArea.width - newW - 6, bottomRightX - newW)
  );
  const clampedY = Math.max(
    workArea.y + 6,
    Math.min(workArea.y + workArea.height - newH - 6, bottomRightY - newH)
  );

  expanded = want;
  win.setBounds({ x: clampedX, y: clampedY, width: newW, height: newH }, false);
});

ipcMain.on('orb:move-by', (_event, dx, dy) => {
  if (!win || win.isDestroyed()) return;
  const [x, y] = win.getPosition();
  win.setPosition(Math.round(x + dx), Math.round(y + dy), false);
});

ipcMain.on('orb:toggle-pin', () => {
  if (!win || win.isDestroyed()) return;
  alwaysOnTopEnabled = !alwaysOnTopEnabled;
  win.setAlwaysOnTop(alwaysOnTopEnabled, alwaysOnTopEnabled ? 'floating' : 'normal');
  win.webContents.send('orb:pin-changed', alwaysOnTopEnabled);
});

ipcMain.on('orb:context-menu', () => {
  if (!win || win.isDestroyed()) return;
  const menu = Menu.buildFromTemplate([
    {
      label: expanded ? 'Hide timer' : 'Open timer',
      click: () => win?.webContents.send('orb:command', 'toggle-popover'),
    },
    {
      label: 'Start / Pause',
      click: () => win?.webContents.send('orb:command', 'start-pause'),
    },
    {
      label: 'Run 5s fill',
      click: () => win?.webContents.send('orb:command', 'demo-5s'),
    },
    {
      label: 'Change color',
      click: () => win?.webContents.send('orb:command', 'mix-color'),
    },
    { type: 'separator' },
    {
      label: alwaysOnTopEnabled ? 'Always on top (On)' : 'Always on top (Off)',
      click: () => {
        alwaysOnTopEnabled = !alwaysOnTopEnabled;
        win?.setAlwaysOnTop(alwaysOnTopEnabled, alwaysOnTopEnabled ? 'floating' : 'normal');
        win?.webContents.send('orb:pin-changed', alwaysOnTopEnabled);
      },
    },
    { type: 'separator' },
    {
      label: 'Quit Phial',
      click: () => app.quit(),
    },
  ]);
  menu.popup({ window: win });
});

ipcMain.on('orb:quit', () => {
  app.quit();
});

app.whenReady().then(createOrbWindow);

app.on('window-all-closed', () => {
  app.quit();
});
