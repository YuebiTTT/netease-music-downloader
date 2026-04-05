import { getPlaylistSongs } from './index.js';

async function testPlaylist() {
  try {
    // 测试一个超过1000首歌曲的歌单
    const playlistId = '2243292086'; // 这个歌单有超过1000首歌曲
    console.log(`开始获取歌单 ${playlistId} 的歌曲列表...`);
    
    const songs = await getPlaylistSongs(playlistId);
    console.log(`获取完成，共 ${songs.length} 首歌曲`);
    
    // 输出前10首歌曲和最后10首歌曲的信息
    console.log('\n前10首歌曲：');
    songs.slice(0, 10).forEach((song, index) => {
      console.log(`${index + 1}. ${song.name} - ${song.artist.join(', ')}`);
    });
    
    console.log('\n最后10首歌曲：');
    songs.slice(-10).forEach((song, index) => {
      console.log(`${songs.length - 9 + index}. ${song.name} - ${song.artist.join(', ')}`);
    });
    
  } catch (error) {
    console.error('测试失败：', error);
  }
}

testPlaylist();