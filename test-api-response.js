import Meting from './Meting/lib/meting.esm.js';

async function testApiResponse() {
  try {
    const meting = new Meting('netease');
    meting.format(false); // 不格式化，查看原始响应
    
    // 测试获取歌单详情
    const playlistId = '735763338';
    console.log(`获取歌单 ${playlistId} 的原始响应...`);
    
    const rawResponse = await meting.playlist(playlistId);
    console.log('原始响应：', rawResponse);
    
  } catch (error) {
    console.error('测试失败：', error);
  }
}

testApiResponse();