import Meting from './Meting/lib/meting.esm.js';

async function testPagination() {
  try {
    const meting = new Meting('netease');
    meting.format(true);
    
    // 测试一个超过1000首歌曲的歌单
    const playlistId = '735763338';
    
    // 测试第一页（0-999首）
    console.log('测试第一页（0-999首）...');
    const res1 = await meting.playlist(playlistId, 0, 1000);
    const songs1 = JSON.parse(res1);
    console.log(`第一页获取到 ${songs1.length} 首歌曲`);
    
    // 测试第二页（1000-1999首）
    console.log('\n测试第二页（1000-1999首）...');
    const res2 = await meting.playlist(playlistId, 1000, 1000);
    const songs2 = JSON.parse(res2);
    console.log(`第二页获取到 ${songs2.length} 首歌曲`);
    
    // 测试第三页（2000-2999首）
    console.log('\n测试第三页（2000-2999首）...');
    const res3 = await meting.playlist(playlistId, 2000, 1000);
    const songs3 = JSON.parse(res3);
    console.log(`第三页获取到 ${songs3.length} 首歌曲`);
    
    // 计算总歌曲数
    const totalSongs = songs1.length + songs2.length + songs3.length;
    console.log(`\n总歌曲数：${totalSongs}`);
    
  } catch (error) {
    console.error('测试失败：', error);
  }
}

testPagination();