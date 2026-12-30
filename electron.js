// Okno desktopowe: ten sam index.html co w przeglądarce. Na Steama wrzuca się wynik `npm run build:win`.
const { app, BrowserWindow, Menu } = require('electron');
Menu.setApplicationMenu(null);
app.whenReady().then(() => {
  const w = new BrowserWindow({ width: 1600, height: 900, fullscreen: !process.argv.includes('--window'), backgroundColor: '#131a33', autoHideMenuBar: true });
  w.loadFile('index.html');
  w.webContents.on('before-input-event', (e, k) => { if (k.type === 'keyDown' && k.key === 'F11') w.setFullScreen(!w.isFullScreen()); });
  w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
});
app.on('window-all-closed', () => app.quit());
