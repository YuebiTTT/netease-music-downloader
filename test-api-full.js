import Meting from './Meting/lib/meting.esm.js';

async function testApiFull() {
  try {
    const meting = new Meting('netease');
    meting.format(false); // 不格式化，查看原始响应
    
    // 测试获取歌单详情
    const playlistId = '735763338';
    console.log(`获取歌单 ${playlistId} 的原始响应...`);
    
    // 恢复使用原来的API端点
    const originalPlaylist = meting.provider.playlist;
    meting.provider.playlist = function(id) {
      return {
        method: 'POST',
        url: 'http://music.163.com/api/v6/playlist/detail',
        body: {
          s: '0',
          id: id,
          n: '1000',
          t: '0'
        },
        encode: 'netease_eapi',
        format: '' // 不格式化，返回完整响应
      };
    };
    
    const rawResponse = await meting.playlist(playlistId);
    console.log('原始响应：', rawResponse);
    
    // 恢复原始方法
    meting.provider.playlist = originalPlaylist;
    
  } catch (error) {
    console.error('测试失败：', error);
  }
}

testApiFull();