const { Router } = require('express');
const qqmusic = require('../services/qqmusic');
const { urlCache } = require('../services/cache');
const path = require('path');
const fs = require('fs');

const router = Router();

// 预置歌单文件路径
const SONGS_FILE = path.join(__dirname, '..', 'data', 'songs.json');

// 读取预置歌单
function loadPresetSongs() {
  try {
    if (fs.existsSync(SONGS_FILE)) {
      return JSON.parse(fs.readFileSync(SONGS_FILE, 'utf-8'));
    }
  } catch {}
  return [];
}

/**
 * GET /api/music/search?q=晴天
 * 搜索歌曲
 */
router.get('/search', async (req, res) => {
  const { q, page = 1, limit = 15 } = req.query;
  if (!q) return res.json({ ok: false, error: '缺少搜索关键词' });

  const results = await qqmusic.search(q, Number(page), Number(limit));
  res.json({ ok: true, data: results });
});

/**
 * GET /api/music/play?id=xxx&name=xxx
 * 获取歌曲播放 URL（本地优先，QQ音乐兜底）
 */
router.get('/play', async (req, res) => {
  const { id, name } = req.query;
  if (!id && !name) return res.json({ ok: false, error: '缺少参数' });

  const url = await qqmusic.getPlayUrl(id || name, name);
  if (!url) {
    return res.json({
      ok: false,
      error: '未找到播放源',
      hint: '请将MP3文件放入 music/ 目录，文件名包含歌曲名即可',
    });
  }

  const source = url.startsWith('/music/') ? 'local' : 'qqmusic';
  res.json({ ok: true, url, source });
});

/**
 * GET /api/music/local
 * 列出本地音乐文件
 */
router.get('/local', (_req, res) => {
  const songs = qqmusic.getLocalSongs();
  res.json({ ok: true, data: songs });
});

/**
 * GET /api/music/lyric?id=xxx
 * 获取歌词
 */
router.get('/lyric', async (req, res) => {
  const { id } = req.query;
  if (!id) return res.json({ ok: false, error: '缺少 songmid' });

  const lyric = await qqmusic.getLyric(id);
  const text = qqmusic.parseLyricToText(lyric);

  res.json({ ok: true, lyric, text });
});

/**
 * GET /api/music/preset
 * 获取预置周杰伦歌单（标注本地文件可用性）
 */
router.get('/preset', (_req, res) => {
  const songs = loadPresetSongs();
  const localMap = qqmusic.scanLocalFiles();

  const data = songs.map(s => ({
    ...s,
    hasLocal: !!qqmusic.findLocalFile(s.name),
  }));

  res.json({ ok: true, data });
});

/**
 * GET /api/music/preload-urls
 * 批量预加载歌单中所有歌曲的播放 URL（后台预热缓存）
 */
router.get('/preload-urls', async (_req, res) => {
  const songs = loadPresetSongs();
  const results = [];

  for (const song of songs.slice(0, 10)) {
    const url = await qqmusic.getPlayUrl(song.id);
    results.push({ name: song.name, id: song.id, ok: !!url });
  }

  res.json({ ok: true, preloaded: results });
});

module.exports = router;
