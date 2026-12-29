import { app, BrowserWindow, ipcMain, dialog, Menu, shell } from 'electron';
import * as path from 'path';
import { ChildProcess } from 'child_process';
import ffmpegStatic from 'ffmpeg-static';
import ytDlp, { exec as execYtDlp } from 'yt-dlp-exec';

let mainWindow: BrowserWindow | null = null;
const activeDownloads = new Map<string, ChildProcess>();
const zoomStep = 0.1;
const minimumZoom = 0.5;
const maximumZoom = 2;

function adjustZoom(window: BrowserWindow, direction: number) {
  const currentZoom = window.webContents.getZoomFactor();
  const nextZoom = Math.min(maximumZoom, Math.max(minimumZoom, currentZoom + direction * zoomStep));
  const roundedZoom = Math.round(nextZoom * 100) / 100;
  window.webContents.setZoomFactor(roundedZoom);
  return roundedZoom;
}

function createWindow() {
  const window = new BrowserWindow({
    width: 900,
    height: 700,
    title: 'OmniDownloader',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  mainWindow = window;
  window.webContents.once('did-finish-load', () => {
    window.webContents.setZoomFactor(1);
  });
  window.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown' || (!input.control && !input.meta)) return;
    const key = input.key.toLowerCase();
    const direction = key === '+' || key === '=' ? 1 : key === '-' || key === '_' ? -1 : 0;
    if (!direction) return;
    event.preventDefault();
    adjustZoom(window, direction);
  });

  if (app.isPackaged) {
    window.loadFile(path.join(__dirname, '../index.html'));
  } else {
    window.loadURL('http://127.0.0.1:5173');
  }
}

function createAboutWindow() {
  const aboutWindow = new BrowserWindow({
    parent: mainWindow ?? undefined,
    modal: Boolean(mainWindow),
    width: 440,
    height: 390,
    title: 'About OmniDownloader',
    resizable: false,
    minimizable: false,
    maximizable: false,
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  const externalLinks = new Set([
    'https://github.com/TrueYahir',
    'https://www.linkedin.com/in/yahir-orozco-larios',
    'https://github.com/pablostanley/yoinks',
  ]);

  aboutWindow.setMenu(null);
  aboutWindow.webContents.on('will-navigate', (event, url) => {
    if (!externalLinks.has(url)) return;
    event.preventDefault();
    void shell.openExternal(url).catch((error) => {
      dialog.showErrorBox('Could not open link', error instanceof Error ? error.message : String(error));
    });
  });
  aboutWindow.once('ready-to-show', () => aboutWindow.show());

  const content = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>About OmniDownloader</title>
    <style>
      * { box-sizing: border-box; }
      body { margin: 0; padding: 30px; background: #f6f7f8; color: #303236; font: 15px "Segoe UI", sans-serif; }
      h1 { margin: 0 0 8px; font-size: 23px; }
      p { margin: 0 0 18px; line-height: 1.6; }
      .creator { color: #6e7379; }
      .links { display: flex; gap: 16px; margin-bottom: 25px; }
      a { color: #4c5968; }
      .attribution { padding-top: 17px; border-top: 1px solid #dfe2e5; }
    </style>
  </head>
  <body>
    <h1>OmniDownloader</h1>
    <p class="creator">Created by <strong>TrueYahir</strong></p>
    <div class="links">
      <a href="https://github.com/TrueYahir">GitHub</a>
      <a href="https://www.linkedin.com/in/yahir-orozco-larios">LinkedIn</a>
    </div>
    <p class="attribution">Based on the original project by Pablo Stanley.</p>
    <a href="https://github.com/pablostanley/yoinks">View the original yoinks project</a>
  </body>
</html>`;

  void aboutWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(content)}`).catch((error) => {
    dialog.showErrorBox('Could not open About', error instanceof Error ? error.message : String(error));
    aboutWindow.destroy();
  });
}

function createApplicationMenu() {
  const template = [
    ...(process.platform === 'darwin'
      ? [{ label: app.name, submenu: [{ role: 'about' as const }, { type: 'separator' as const }, { role: 'quit' as const }] }]
      : []),
    { label: 'File', submenu: [{ role: 'quit' as const }] },
    {
      label: 'View',
      submenu: [
        { role: 'reload' as const },
        { role: 'forceReload' as const },
        { role: 'toggleDevTools' as const },
        { type: 'separator' as const },
        { role: 'resetZoom' as const },
        { role: 'zoomIn' as const },
        { role: 'zoomOut' as const },
        { type: 'separator' as const },
        { role: 'togglefullscreen' as const },
      ],
    },
    { label: 'Window', submenu: [{ role: 'minimize' as const }, { role: 'close' as const }] },
    {
      label: 'Help',
      submenu: [{
        label: 'About OmniDownloader',
        click: createAboutWindow,
      }],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

app.whenReady().then(() => {
  createApplicationMenu();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

ipcMain.handle('get-download-location', () => app.getPath('videos'));

ipcMain.handle('adjust-zoom', (event, direction: number) => {
  if (direction !== 1 && direction !== -1) {
    throw new Error('Zoom direction must be 1 or -1.');
  }
  const window = BrowserWindow.fromWebContents(event.sender);
  if (!window) throw new Error('Could not find the window for zoom adjustment.');
  return adjustZoom(window, direction);
});

ipcMain.handle('select-directory', async (_, currentPath: string) => {
  if (!mainWindow) return null;
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openDirectory'],
    defaultPath: currentPath || app.getPath('videos'),
  });
  if (result.canceled) return null;
  return result.filePaths[0];
});

ipcMain.handle('get-formats', async (_, url: string) => {
  try {
    const output = await ytDlp(url, {
      dumpJson: true,
      noWarnings: true,
    });
    
    return {
      title: output.title,
      thumbnail: output.thumbnail,
      duration: output.duration || 0,
      formats: output.formats
        .filter((f: any) => f.vcodec !== 'none' || f.acodec !== 'none')
        .map((f: any) => ({
          formatId: f.format_id,
          resolution: f.resolution || (f.vcodec === 'none' ? 'Audio only' : 'Best available'),
          ext: f.ext,
          filesize: f.filesize || f.filesize_approx,
          vcodec: f.vcodec,
          acodec: f.acodec,
        }))
        .reverse()
    };
  } catch (error) {
    throw new Error(error instanceof Error ? error.message : String(error));
  }
});

ipcMain.handle('start-download', (_, options: StartDownloadOptions) => {
  const flags: Record<string, string | boolean> = {
    noWarnings: true,
    progress: true,
    newline: true,
    output: path.join(options.destPath, '%(title)s.%(ext)s'),
  };

  if (options.isAudioOnly) {
    flags.extractAudio = true;
    flags.audioFormat = 'mp3';
    if (ffmpegStatic) {
      flags.ffmpegLocation = ffmpegStatic;
    }
  } else {
    flags.format = `${options.formatId}+bestaudio/best`;
    if (ffmpegStatic) {
      flags.ffmpegLocation = ffmpegStatic;
    }
  }

  const ytProcess = execYtDlp(options.url, flags, { encoding: 'utf8' });
  const stdout = ytProcess.stdout;
  const stderr = ytProcess.stderr;
  if (!stdout || !stderr) {
    ytProcess.kill();
    throw new Error('Could not initialize download output streams.');
  }
  activeDownloads.set(options.id, ytProcess);

  ytProcess.on('error', (error) => {
    activeDownloads.delete(options.id);
    if (mainWindow) {
      mainWindow.webContents.send(`error-${options.id}`, error.message);
    }
  });

  stdout.on('data', (data) => {
    const output = data.toString();
    const progressMatch = output.match(/\[download\]\s+(\d+\.\d+)%/);
    if (progressMatch && mainWindow) {
      mainWindow.webContents.send(`progress-${options.id}`, parseFloat(progressMatch[1]));
    }
  });

  stderr.on('data', (data) => {
    const output = data.toString();
    if (output.includes('ERROR') && mainWindow) {
      mainWindow.webContents.send(`error-${options.id}`, output);
    }
  });

  ytProcess.on('close', (code) => {
    activeDownloads.delete(options.id);
    if (mainWindow) {
      if (code === 0) {
        mainWindow.webContents.send(`complete-${options.id}`);
      } else if (code !== null) {
        mainWindow.webContents.send(`error-${options.id}`, `Process exited with code ${code}`);
      }
    }
  });
});

ipcMain.handle('cancel-download', (_, id: string) => {
  const ytProcess = activeDownloads.get(id);
  if (ytProcess) {
    ytProcess.kill('SIGKILL');
    activeDownloads.delete(id);
  }
});