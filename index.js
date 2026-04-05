
import Meting from './Meting/lib/meting.esm.js';
import fs from 'fs';
import path from 'path';
import { pipeline } from 'stream/promises';
import axios from 'axios';

// 读取VIP Cookie
let vipCookie = '';
function loadVipCookie() {
  try {
    const configPath = path.join(process.env.APPDATA || (process.platform === 'darwin' ? process.env.HOME + '/Library/Application Support' : process.env.HOME + '/.local/share'), 'netease-music-downloader', 'config.json');
    if (fs.existsSync(configPath)) {
      const configData = fs.readFileSync(configPath, 'utf8');
      const config = JSON.parse(configData);
      vipCookie = config.vipCookie || '';
    }
  } catch (error) {
    console.error('读取VIP Cookie失败:', error);
  }
}

// 初始化
loadVipCookie();
const meting = new Meting('netease'); // 网易云
meting.format(true);

// 设置VIP Cookie
if (vipCookie) {
  meting.cookie(vipCookie);
}

// 1. 搜索歌曲
async function searchMusic(keyword) {
  const res = await meting.search(keyword);
  const songs = JSON.parse(res);
  
  // 获取歌曲详情以检查 VIP 状态
  const songIds = songs.map(song => song.id);
  const songsDetail = await getSongsDetailWithPrivilege(songIds);
  
  // 合并 VIP 状态信息
  return songs.map(song => {
    const detail = songsDetail.find(d => d.id === song.id);
    return {
      ...song,
      isVip: detail ? detail.isVip : false,
      fee: detail ? detail.fee : 0
    };
  });
}

// 2. 获取歌曲播放地址
async function getSongUrl(id) {
  // 使用更高的比特率（320kbps）获取歌曲URL
  const url = await meting.url(id, 320);
  return JSON.parse(url);
}

// 3. 下载歌曲（你最需要的功能）
async function downloadSong(songId, savePath, onProgress) {
  let urlData = await getSongUrl(songId);
  
  // 检测是否为VIP歌曲（URL为空或不存在）
  if (!urlData.url || urlData.url === '') {
    if (vipCookie) {
      throw new Error('VIP歌曲，使用了VIP凭据但仍然无法下载');
    } else {
      throw new Error('VIP歌曲，请先设置VIP凭据');
    }
  }
  
  // 检测是否为VIP试听版本（文件太小或比特率太低）
  // 通常完整歌曲大小至少在1MB以上，比特率至少128kbps
  if (urlData.size < 1024 * 1024 || urlData.br < 128) {
    if (vipCookie) {
      throw new Error('VIP歌曲，使用了VIP凭据但仅提供试听版本');
    } else {
      throw new Error('VIP歌曲，请先设置VIP凭据以获取完整版本');
    }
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
  console.log('尝试获取完整歌单...');
  
  try {
    // 1. 首先获取歌单的基本信息，包括所有歌曲ID
    const playlistInfo = await getPlaylistInfo(playlistId);
    if (!playlistInfo || !playlistInfo.trackIds) {
      console.error('获取歌单信息失败');
      return [];
    }
    
    const trackIds = playlistInfo.trackIds;
    const totalCount = playlistInfo.trackCount;
    console.log(`歌单共有 ${totalCount} 首歌曲`);
    
    // 2. 如果歌单为空，直接返回
    if (trackIds.length === 0) {
      return [];
    }
    
    // 3. 分块获取歌曲详情（包含 VIP 状态）
    const chunkSize = 400;
    const chunks = [];
    for (let i = 0; i < trackIds.length; i += chunkSize) {
      const end = Math.min(i + chunkSize, trackIds.length);
      chunks.push(trackIds.slice(i, end));
    }
    
    // 4. 并发获取所有歌曲详情
    const allSongs = [];
    for (const chunk of chunks) {
      const songs = await getSongsDetailWithPrivilege(chunk);
      allSongs.push(...songs);
      console.log(`已获取 ${allSongs.length} 首歌曲`);
      
      // 延迟一下，避免请求过于频繁
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
    
    console.log(`获取完成，共 ${allSongs.length} 首歌曲`);
    return allSongs;
    
  } catch (error) {
    console.error('获取歌单失败：', error);
    
    // 失败时使用原始方法
    console.log('使用原始方法获取歌单...');
    const res = await meting.playlist(playlistId);
    const songs = JSON.parse(res);
    console.log(`原始方法获取到 ${songs.length} 首歌曲`);
    return songs;
  }
}

// 获取歌单基本信息
async function getPlaylistInfo(playlistId) {
  try {
    // 构建请求URL
    const url = `https://music.163.com/api/v6/playlist/detail`;
    
    // 发送请求
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Referer': 'https://music.163.com',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body: `id=${playlistId}`
    });
    
    // 解析响应
    const data = await response.json();
    
    // 检查是否成功
    if (data.code === 200 && data.playlist) {
      return {
        trackIds: data.playlist.trackIds.map(item => item.id),
        trackCount: data.playlist.trackCount
      };
    }
    
  } catch (error) {
    console.error('获取歌单信息失败：', error);
  }
  
  return null;
}

// 批量获取歌曲详情（包含权限信息）
async function getSongsDetailWithPrivilege(songIds) {
  try {
    // 构建请求URL - 使用包含权限信息的接口
    const url = `https://music.163.com/api/v3/song/detail`;
    
    // 构建请求参数
    const params = songIds.map(id => ({ id }));
    const requestBody = `c=${JSON.stringify(params)}`;
    
    // 发送请求
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Referer': 'https://music.163.com',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body: requestBody
    });
    
    // 解析响应
    const data = await response.json();
    
    // 检查是否成功
    if (data.code === 200 && data.songs) {
      // 创建权限信息映射
      const privilegeMap = {};
      if (data.privileges) {
        data.privileges.forEach(priv => {
          privilegeMap[priv.id] = priv;
        });
      }
      
      // 格式化歌曲数据，包含 VIP 状态
      return data.songs.map(song => {
        const priv = privilegeMap[song.id];
        // 判断VIP：dl为0且fee不为8（单曲付费）时，才是真正的VIP
        // fee: 0=免费, 1=普通, 4=付费专辑, 8=单曲付费
        // dl为0但fee为8的歌曲，实际上可能可以下载
        const isVip = priv ? (priv.dl === 0 && priv.fee !== 8) : false;
        
        return {
          id: song.id,
          name: song.name,
          artist: song.ar.map(artist => artist.name),
          album: song.al.name,
          pic_id: song.al.pic_str || song.al.pic,
          url_id: song.id,
          lyric_id: song.id,
          source: 'netease',
          isVip: isVip,
          fee: priv ? priv.fee : 0
        };
      });
    }
    
  } catch (error) {
    console.error('获取歌曲详情失败：', error);
  }
  
  return [];
}

// 批量获取歌曲详情（兼容旧接口）
async function getSongsDetail(songIds) {
  const songs = await getSongsDetailWithPrivilege(songIds);
  // 返回不包含 isVip 和 fee 的格式，保持兼容性
  return songs.map(({ isVip, fee, ...song }) => song);
}

// 5. 批量下载歌曲（支持并发）
async function batchDownloadSongs(songs, saveDir, onBatchProgress, concurrency = 3) {
  const results = [];
  const progressMap = new Map(); // 存储每首歌曲的下载进度
  
  // 初始化进度
  songs.forEach((song, index) => {
    progressMap.set(index, { percent: 0, status: 'pending' });
  });
  
  // 更新总体进度的函数
  const updateOverallProgress = () => {
    if (!onBatchProgress) return;
    
    let totalPercent = 0;
    let completedCount = 0;
    let currentSongName = '';
    let currentSongPercent = 0;
    
    progressMap.forEach((progress, index) => {
      totalPercent += progress.percent;
      if (progress.status === 'completed' || progress.status === 'failed') {
        completedCount++;
      }
      // 找到第一个正在下载的歌曲
      if (progress.status === 'downloading' && !currentSongName) {
        currentSongName = songs[index].name;
        currentSongPercent = progress.percent;
      }
    });
    
    const batchPercent = Math.round(totalPercent / songs.length);
    onBatchProgress(batchPercent, completedCount, songs.length, currentSongName, currentSongPercent);
  };
  
  // 下载单首歌曲的函数
  const downloadSingleSong = async (song, index) => {
    const savePath = path.join(saveDir, `${song.name} - ${song.artist.join(', ')}.mp3`);
    
    console.log(`开始下载 ${index + 1}/${songs.length}：${song.name} - ${song.artist.join(', ')}`);
    progressMap.set(index, { percent: 0, status: 'downloading' });
    
    try {
      await downloadSong(song.id, savePath, (percent) => {
        progressMap.set(index, { percent, status: 'downloading' });
        updateOverallProgress();
      });
      
      progressMap.set(index, { percent: 100, status: 'completed' });
      console.log(`✓ 下载完成 ${index + 1}/${songs.length}：${song.name}`);
      return { success: true, song: song.name, path: savePath };
    } catch (error) {
      progressMap.set(index, { percent: 0, status: 'failed' });
      console.error(`✗ 下载失败 ${index + 1}/${songs.length}：${song.name} - ${error.message}`);
      return { success: false, song: song.name, error: error.message };
    }
  };
  
  // 使用异步队列控制并发数
  const queue = songs.map((song, index) => ({ song, index }));
  const executing = new Set();
  
  for (const item of queue) {
    const promise = downloadSingleSong(item.song, item.index).then(result => {
      results[item.index] = result;
      executing.delete(promise);
      updateOverallProgress();
    });
    
    results[item.index] = null; // 占位
    executing.add(promise);
    
    // 当并发数达到上限时，等待任意一个任务完成
    if (executing.size >= concurrency) {
      await Promise.race(executing);
    }
  }
  
  // 等待所有剩余任务完成
  await Promise.all(executing);
  
  console.log('批量下载完成');
  return results;
}

// 导出函数
export { searchMusic, getSongUrl, downloadSong, getPlaylistSongs, batchDownloadSongs };
