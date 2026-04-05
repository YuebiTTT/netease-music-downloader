import { app, BrowserWindow, ipcMain, dialog, screen, shell } from 'electron';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

process.env.LANG = 'zh_CN.UTF-8';
process.env.NODE_ENV = 'production';

// 获取当前目录路径
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// 导入音乐下载功能
import { searchMusic, downloadSong, getPlaylistSongs, batchDownloadSongs } from './index.js';
import Meting from './Meting/lib/meting.esm.js';

// 全局变量
let vipCookie = '';
let meting = null;

// 初始化Meting实例
function initMeting() {
  meting = new Meting('netease');
  meting.format(true);
  vipCookie = getVipCookie();
  if (vipCookie) {
    meting.cookie(vipCookie);
  }
}

function createWindow() {
  // 初始化Meting实例
  initMeting();
  
  const mainWindow = new BrowserWindow({
    width: 900,
    height: 645,
    autoHideMenuBar: true,
    frame: false,
    resizable: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true
    }
  });

  mainWindow.once('ready-to-show', () => {
    const bounds = mainWindow.getBounds();
    cachedBounds = { width: bounds.width, height: bounds.height };
    mainWindow.show();
  });

  mainWindow.loadFile('index.html');
  // mainWindow.webContents.openDevTools();
}

app.whenReady().then(() => {
  createWindow();

  app.on('activate', function () {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', function () {
  if (process.platform !== 'darwin') app.quit();
});

// 处理窗口控制事件
ipcMain.on('minimize-window', (event) => {
  const window = BrowserWindow.fromWebContents(event.sender);
  if (window) {
    window.minimize();
  }
});

ipcMain.on('close-window', (event) => {
  const window = BrowserWindow.fromWebContents(event.sender);
  if (window) {
    window.close();
  }
});

// 缓存窗口尺寸
let cachedBounds = { width: 900, height: 645 };

// 处理窗口位置控制
ipcMain.on('move-window', (event, { x, y }) => {
  const windowInstance = BrowserWindow.fromWebContents(event.sender);
  if (!windowInstance) {
    return;
  }

  // 找到最近的显示器，并获取工作区
  const display = screen.getDisplayNearestPoint({ x, y });
  const { x: workAreaX, y: workAreaY, width, height } = display.workArea;

  // 将目标位置限制在工作区范围内
  const targetX = Math.round(
    Math.max(workAreaX, Math.min(workAreaX + width - cachedBounds.width, x))
  );
  const targetY = Math.round(
    Math.max(workAreaY, Math.min(workAreaY + height - cachedBounds.height, y))
  );

  const [currentX, currentY] = windowInstance.getPosition();

  if (targetX === currentX && targetY === currentY) {
    return;
  }

  windowInstance.setBounds({
    x: targetX,
    y: targetY,
    width: cachedBounds.width,
    height: cachedBounds.height
  });
});

// 处理搜索音乐请求
ipcMain.handle('search-music', async (event, keyword) => {
  try {
    const results = await searchMusic(keyword);
    return results;
  } catch (error) {
    console.error('搜索音乐失败:', error);
    throw error;
  }
});

// 处理下载音乐请求
ipcMain.handle('download-music', async (event, { songId, songName, artist }) => {
  try {
    // 选择保存目录
    const { canceled, filePath } = await dialog.showSaveDialog({
      defaultPath: `${songName} - ${artist}.mp3`,
      filters: [
        { name: 'MP3文件', extensions: ['mp3'] }
      ]
    });

    if (canceled) {
      return { canceled: true };
    }

    const savePath = filePath;
    await downloadSong(songId, savePath, (percent, current, total) => {
      event.sender.send('download-progress', {
        type: 'single',
        percent: percent,
        current: current,
        total: total,
        songName: songName,
        artist: artist
      });
    });
    return { success: true, path: savePath };
  } catch (error) {
    console.error('下载音乐失败:', error);
    throw error;
  }
});

// 处理获取歌单请求
ipcMain.handle('get-playlist', async (event, playlistId) => {
  try {
    const songs = await getPlaylistSongs(playlistId);
    return songs;
  } catch (error) {
    console.error('获取歌单失败:', error);
    throw error;
  }
});

// 处理批量下载请求
ipcMain.handle('batch-download', async (event, { songs, playlistName, concurrency = 3 }) => {
  try {
    // 选择保存目录
    const { canceled, filePaths } = await dialog.showOpenDialog({
      properties: ['openDirectory'],
      title: `选择保存"${playlistName}"的目录`
    });

    if (canceled || filePaths.length === 0) {
      return { canceled: true };
    }

    const saveDir = filePaths[0];
    const results = await batchDownloadSongs(songs, saveDir, (batchPercent, currentSong, totalSongs, songName, songPercent) => {
      event.sender.send('download-progress', {
        type: 'batch',
        batchPercent: batchPercent,
        currentSong: currentSong,
        totalSongs: totalSongs,
        songName: songName,
        songPercent: songPercent,
        playlistName: playlistName
      });
    }, concurrency);
    return { success: true, results: results, path: saveDir };
  } catch (error) {
    console.error('批量下载失败:', error);
    throw error;
  }
});

// 处理打开外部链接
ipcMain.handle('open-external', async (event, url) => {
  try {
    await shell.openExternal(url);
    return { success: true };
  } catch (error) {
    console.error('打开外部链接失败:', error);
    throw error;
  }
});

// 处理保存VIP Cookie
ipcMain.handle('save-vip-cookie', async (event, cookie) => {
  try {
    const configPath = path.join(app.getPath('userData'), 'config.json');
    
    let config = {};
    if (fs.existsSync(configPath)) {
      const configData = fs.readFileSync(configPath, 'utf8');
      config = JSON.parse(configData);
    }
    
    config.vipCookie = cookie;
    fs.writeFileSync(configPath, JSON.stringify(config, null, 2));
    
    // 重新加载cookie到meting实例
    vipCookie = cookie;
    if (meting) {
      meting.cookie(cookie);
    }
    
    return { success: true };
  } catch (error) {
    console.error('保存VIP Cookie失败:', error);
    throw error;
  }
});

// 读取VIP Cookie
function getVipCookie() {
  try {
    const configPath = path.join(app.getPath('userData'), 'config.json');
    if (fs.existsSync(configPath)) {
      const configData = fs.readFileSync(configPath, 'utf8');
      const config = JSON.parse(configData);
      return config.vipCookie || '';
    }
  } catch (error) {
    console.error('读取VIP Cookie失败:', error);
  }
  return '';
}