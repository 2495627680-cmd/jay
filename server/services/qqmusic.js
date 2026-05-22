const { urlCache, lyricCache } = require('./cache');
const fs = require('fs');
const path = require('path');

const MUSIC_DIR = path.join(__dirname, '..', '..', 'music');
const GUID = String(Math.floor(Math.random() * 9999999999)).padStart(10, '0');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36';
const REFERER = 'https://y.qq.com';

/**
 * 多源音乐服务
 * 优先级：本地文件 > QQ音乐API
 */
class QQMusicService {

  /**
   * 搜索歌曲（QQ音乐 API，测试通过）
   */
  async search(keyword, page = 1, limit = 15) {
    const url = `https://c.y.qq.com/soso/fcgi-bin/client_search_cp?` +
      `w=${encodeURIComponent(keyword)}&format=json&p=${page}&n=${limit}` +
      `&t=0&aggr=1&lossless=1&cr=1&new_json=1`;

    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': UA, 'Referer': REFERER }
      });
      const json = await res.json();
      if (json.code !== 0) return [];
      const list = json.data?.song?.list || [];
      return list.map(song => ({
        id: song.mid || song.songmid,
        name: song.title || song.name || song.songname,
        singer: (song.singer || []).map(s => s.name).join('/'),
        album: song.album?.name || song.albumname || '',
        duration: song.interval || 0,
        cover: song.album?.pmid
          ? `https://y.qq.com/music/photo_new/T002R300x300M000${song.album.pmid}.jpg`
          : '',
      }));
    } catch (e) {
      console.error('[搜索] 失败:', e.message);
      return [];
    }
  }

  /**
   * 扫描本地音乐目录
   * 返回歌曲名 -> 文件名的映射
   */
  scanLocalFiles() {
    try {
      if (!fs.existsSync(MUSIC_DIR)) return {};
      const files = fs.readdirSync(MUSIC_DIR);
      const map = {};
      for (const f of files) {
        if (/\.(mp3|m4a|flac|ogg|wav|wma)$/i.test(f)) {
          const name = f.replace(/\.[^.]+$/, '');
          map[name] = f;
        }
      }
      return map;
    } catch {
      return {};
    }
  }

  /**
   * 在本地文件中模糊匹配歌曲
   */
  findLocalFile(songName) {
    const localMap = this.scanLocalFiles();
    if (!songName) return null;

    // 精确匹配
    if (localMap[songName]) return localMap[songName];

    // 模糊匹配
    for (const [key, file] of Object.entries(localMap)) {
      if (key.includes(songName) || songName.includes(key)) {
        return file;
      }
    }
    return null;
  }

  /**
   * 获取歌曲播放 URL
   * 1. 本地文件 → /music/filename
   * 2. QQ音乐 vkey API（可能被封锁）
   */
  async getPlayUrl(songmidOrName, songName) {
    const name = songName || songmidOrName;

    // 1. 检查本地文件
    const localFile = this.findLocalFile(name);
    if (localFile) {
      const url = `/music/${encodeURIComponent(localFile)}`;
      return url;
    }

    // 2. 如果传入的是 songmid，尝试 QQ 音乐
    if (songmidOrName && songmidOrName.length === 14) {
      const cached = urlCache.get(songmidOrName);
      if (cached) return cached;

      try {
        const payload = JSON.stringify({
          req_0: {
            module: 'vkey.GetVkeyServer',
            method: 'CgiGetVkey',
            param: {
              guid: GUID,
              songmid: [songmidOrName],
              songtype: [0],
              uin: '0',
              loginflag: 1,
              platform: '20',
            },
          },
        });

        const res = await fetch(
          `https://u.y.qq.com/cgi-bin/musicu.fcg?format=json&data=${encodeURIComponent(payload)}`,
          { headers: { 'User-Agent': UA, 'Referer': REFERER } }
        );
        const json = await res.json();
        const midInfo = json?.req_0?.data?.midurlinfo?.[0];
        const sip = json?.req_0?.data?.sip || [];
        const purl = midInfo?.purl || '';

        if (purl && sip[0]) {
          const playUrl = sip[0] + purl;
          urlCache.set(songmidOrName, playUrl, 18 * 60 * 1000);
          return playUrl;
        }
      } catch (e) {
        console.error('[QQMusic] vkey 失败:', e.message);
      }
    }

    return null;
  }

  /**
   * 获取歌词
   */
  async getLyric(songmid) {
    const cached = lyricCache.get(songmid);
    if (cached) return cached;

    try {
      const url = `https://c.y.qq.com/lyric/fcgi-bin/fcg_query_lyric_new.fcg?` +
        `songmid=${songmid}&format=json&nobase64=0`;
      const res = await fetch(url, {
        headers: { 'User-Agent': UA, 'Referer': REFERER }
      });
      const json = await res.json();
      if (json.code !== 0) return '';

      const lyric = json.lyric
        ? Buffer.from(json.lyric, 'base64').toString('utf-8')
        : '';
      lyricCache.set(songmid, lyric);
      return lyric;
    } catch (e) {
      console.error('[歌词] 失败:', e.message);
      return '';
    }
  }

  parseLyricToText(lrc) {
    if (!lrc) return '';
    return lrc
      .split('\n')
      .map(line => line.replace(/\[\d{2}:\d{2}(\.\d+)?\]/g, '').trim())
      .filter(Boolean)
      .join(' ');
  }

  /**
   * 获取本地文件列表（用于前端展示）
   */
  getLocalSongs() {
    const map = this.scanLocalFiles();
    return Object.entries(map).map(([name, file]) => ({
      name,
      file,
      url: `/music/${encodeURIComponent(file)}`,
    }));
  }
}

module.exports = new QQMusicService();
