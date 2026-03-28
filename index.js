
import Meting from './Meting/lib/meting.esm.js';
import fs from 'fs';
import path from 'path';
import { pipeline } from 'stream/promises';
import axios from 'axios';

// 初始化
const meting = new Meting('netease'); // 网易云
meting.format(true);

// 1. 搜索歌曲
async function searchMusic(keyword) {
  const res = await meting.search(keyword);
  return JSON.parse(res);
}

// 2. 获取歌曲播放地址
async function getSongUrl(id) {
  const url = await meting.url(id);
  return JSON.parse(url);
}

// 3. 下载歌曲（你最需要的功能）
async function downloadSong(songId, savePath, onProgress) {
  const urlData = await getSongUrl(songId);
  
  // 检测是否为VIP歌曲（URL为空或不存在）
  if (!urlData.url || urlData.url === '') {
    throw new Error('VIP歌曲，无法下载');
  }
  
  // 检测是否为VIP试听版本（文件太小或比特率太低）
  // 通常完整歌曲大小至少在1MB以上，比特率至少128kbps
  if (urlData.size < 1024 * 1024 || urlData.br < 128) {
    throw new Error('VIP歌曲，仅提供试听版本');
  }
  
  const response = await axios({
    method: 'GET',
    url: urlData.url,
    responseType: 'stream',
    onDownloadProgress: (progressEvent) => {
      if (onProgress) {
        const total = progressEvent.total || urlData.size;
        const current = progressEvent.loaded;
        const percent = Math.round((current / total) * 100);
        onProgress(percent, current, total);
      }
    }
  });

  await pipeline(response.data, fs.createWriteStream(savePath));
  console.log('下载完成：', savePath);
}

// 4. 获取歌单歌曲列表
async function getPlaylistSongs(playlistId) {
  const res = await meting.playlist(playlistId);
  return JSON.parse(res);
}

// 5. 批量下载歌曲
async function batchDownloadSongs(songs, saveDir, onBatchProgress) {
  const results = [];
  
  for (let i = 0; i < songs.length; i++) {
    const song = songs[i];
    const savePath = path.join(saveDir, `${song.name} - ${song.artist.join(', ')}.mp3`);
    
    console.log(`正在下载 ${i + 1}/${songs.length}：${song.name} - ${song.artist.join(', ')}`);
    
    try {
      await downloadSong(song.id, savePath, (percent) => {
        console.log(`  进度：${percent}%`);
        if (onBatchProgress) {
          const batchPercent = Math.round(((i * 100) + percent) / songs.length);
          onBatchProgress(batchPercent, i + 1, songs.length, song.name, percent);
        }
      });
      results.push({ success: true, song: song.name, path: savePath });
    } catch (error) {
      console.error(`下载失败 ${song.name}：`, error);
      results.push({ success: false, song: song.name, error: error.message });
    }
    
    if (onBatchProgress) {
      const batchPercent = Math.round(((i + 1) * 100) / songs.length);
      onBatchProgress(batchPercent, i + 1, songs.length, song.name, 100);
    }
  }
  
  console.log('批量下载完成');
  return results;
}

// 导出函数
export { searchMusic, getSongUrl, downloadSong, getPlaylistSongs, batchDownloadSongs };
