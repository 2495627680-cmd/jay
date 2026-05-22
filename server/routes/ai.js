const { Router } = require('express');
const ai = require('../services/ai');
const qqmusic = require('../services/qqmusic');
const path = require('path');
const fs = require('fs');

const router = Router();

const SONGS_FILE = path.join(__dirname, '..', 'data', 'songs.json');
const HISTORY_FILE = path.join(__dirname, '..', 'data', 'history.json');

function loadSongs() {
  try { return fs.existsSync(SONGS_FILE) ? JSON.parse(fs.readFileSync(SONGS_FILE, 'utf-8')) : []; }
  catch { return []; }
}

function loadHistory() {
  try { return fs.existsSync(HISTORY_FILE) ? JSON.parse(fs.readFileSync(HISTORY_FILE, 'utf-8')) : []; }
  catch { return []; }
}

function saveHistory(entry) {
  let history = loadHistory();
  history.push({ ...entry, ts: Date.now() });
  // 只保留最近 50 条
  if (history.length > 50) history = history.slice(-50);
  try { fs.writeFileSync(HISTORY_FILE, JSON.stringify(history, null, 2)); } catch {}
}

/**
 * POST /api/ai/dj
 * 生成 DJ 串场词
 * Body: { songName, time?, weather?, mood? }
 */
router.post('/dj', async (req, res) => {
  const { songName, time, weather, mood } = req.body;
  if (!songName) return res.json({ ok: false, error: '缺少歌名' });

  const script = await ai.djScript(songName, { time, weather, mood });
  res.json({ ok: true, script });
});

/**
 * POST /api/ai/recommend
 * AI 智能推荐下一首
 * Body: { time?, weather?, mood?, recent? }
 */
router.post('/recommend', async (req, res) => {
  const { time, weather, mood, recent } = req.body;

  // 先尝试 AI 推荐
  const songPool = loadSongs().map(s => s.name);
  const result = await ai.recommend({
    time, weather, mood,
    recent: recent || [],
    pool: songPool,
  });

  // 如果 AI 返回了歌名，在歌单中匹配
  if (result) {
    const songs = loadSongs();
    const match = songs.find(s =>
      s.name.includes(result) || result.includes(s.name)
    );
    if (match) {
      saveHistory({ type: 'recommend', song: match.name, source: 'ai' });
      return res.json({ ok: true, data: match, source: 'ai' });
    }
    // AI 返回的歌名在歌单中没找到，当作纯文本推荐
    return res.json({ ok: true, data: { name: result }, source: 'ai_text' });
  }

  // AI 不可用时，用规则推荐
  const songs = loadSongs();
  if (songs.length === 0) return res.json({ ok: false, error: '歌单为空' });

  // 规则：根据时间推荐
  const hour = new Date().getHours();
  let pick;
  if (hour >= 22 || hour < 2) {
    // 深夜 → 慢歌/情歌
    const slow = ['安静', '轨迹', '搁浅', '枫', '最长的电影', '说了再见', '说好的幸福呢'];
    pick = songs.find(s => slow.some(k => s.name.includes(k)));
  } else if (hour >= 6 && hour < 10) {
    // 早晨 → 轻快
    const upbeat = ['稻香', '阳光宅男', '甜甜的', '简单爱', '乌克丽丽'];
    pick = songs.find(s => upbeat.some(k => s.name.includes(k)));
  }
  if (!pick) pick = songs[Math.floor(Math.random() * songs.length)];

  saveHistory({ type: 'recommend', song: pick.name, source: 'rule' });
  res.json({ ok: true, data: pick, source: 'rule' });
});

/**
 * POST /api/ai/chat
 * AI 闲聊
 * Body: { message, currentSong? }
 */
router.post('/chat', async (req, res) => {
  const { message, currentSong } = req.body;
  if (!message) return res.json({ ok: false, error: '缺少消息' });

  const reply = await ai.chat(message, { currentSong });
  if (!reply) return res.json({ ok: false, error: 'AI 不可用' });

  saveHistory({ type: 'chat', message, reply });
  res.json({ ok: true, reply });
});

/**
 * POST /api/ai/history
 * 记录播放历史
 */
router.post('/history', (req, res) => {
  const { songName, songId } = req.body;
  if (!songName) return res.json({ ok: false, error: '缺少歌名' });
  saveHistory({ type: 'play', songName, songId });
  res.json({ ok: true });
});

/**
 * GET /api/ai/history
 * 获取最近播放历史
 */
router.get('/history', (_req, res) => {
  res.json({ ok: true, data: loadHistory() });
});

/**
 * GET /api/ai/mood-pick?mood=开心|emo|平静|累了
 * 根据心情直接用规则推荐（不调 AI，省钱）
 */
router.get('/mood-pick', (req, res) => {
  const { mood } = req.query;
  const songs = loadSongs();

  const moodMap = {
    '开心': ['阳光宅男', '甜甜的', '牛仔很忙', '简单爱', '园游会', '乌克丽丽', '稻香'],
    'emo': ['安静', '轨迹', '搁浅', '枫', '说好的幸福呢', '最长的电影', '说了再见', '不能说的秘密'],
    '平静': ['晴天', '七里香', '稻香', '星晴', '听妈妈的话', '彩虹'],
    '累了': ['彩虹', '星晴', '回到过去', '简单爱', '安静'],
    '深夜': ['安静', '轨迹', '说了再见', '最长的电影', '搁浅'],
    '早晨': ['稻香', '阳光宅男', '甜甜的', '简单爱', '听妈妈的话'],
    '下雨': ['晴天', '雨下一整晚', '给我一首歌的时间', '说好的幸福呢'],
    '怀念': ['回到过去', '轨迹', '七里香', '晴天', '不能说的秘密'],
  };

  const pool = moodMap[mood] || null;
  let pick;
  if (pool) {
    // 从匹配列表里随机选
    const candidates = songs.filter(s => pool.some(k => s.name.includes(k)));
    pick = candidates.length > 0
      ? candidates[Math.floor(Math.random() * candidates.length)]
      : songs[Math.floor(Math.random() * songs.length)];
  } else {
    pick = songs[Math.floor(Math.random() * songs.length)];
  }

  saveHistory({ type: 'mood_pick', song: pick.name, mood });
  res.json({ ok: true, data: pick, mood });
});

module.exports = router;
