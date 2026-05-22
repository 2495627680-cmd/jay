const { aiCache } = require('./cache');

const API_KEY = process.env.DEEPSEEK_API_KEY || '';
const BASE_URL = process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com/v1';
const MODEL = process.env.DEEPSEEK_MODEL || 'deepseek-chat';

/**
 * DeepSeek AI 服务
 * 调用次数极简：只在这 3 个场景调用 AI：
 * 1. DJ 串场词（切歌时）
 * 2. 智能推荐（用户主动请求时）
 * 3. AI 聊天（用户主动对话时）
 */
class AIService {

  async _call(messages, temperature = 0.7) {
    if (!API_KEY || API_KEY === 'sk-your-api-key-here') {
      console.warn('[AI] 未配置 API Key');
      return null;
    }
    try {
      const res = await fetch(`${BASE_URL}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${API_KEY}`,
        },
        body: JSON.stringify({
          model: MODEL,
          messages,
          temperature,
          max_tokens: 300,
        }),
      });
      const json = await res.json();
      return json.choices?.[0]?.message?.content?.trim() || null;
    } catch (e) {
      console.error('[AI] 调用失败:', e.message);
      return null;
    }
  }

  /**
   * AI DJ 串场词（切歌时调用）
   * 上下文极简：只传歌名 + 时间 + 可选天气/情绪
   */
  async djScript(songName, context = {}) {
    const { time, weather, mood } = context;
    const cacheKey = `dj:${songName}:${time || ''}`;

    // 查缓存（同一首歌+时间段不重复调 AI）
    const cached = aiCache.get(cacheKey);
    if (cached) return cached;

    const timeStr = time || new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
    const weatherStr = weather ? `，窗外${weather}` : '';
    const moodStr = mood ? `，听众心情：${mood}` : '';

    const text = await this._call([
      {
        role: 'system',
        content: '你是深夜电台DJ，温柔安静，说话像在陪伴失眠的朋友。不喊口号，不尬聊，不超过100字。',
      },
      {
        role: 'user',
        content: `现在是${timeStr}${weatherStr}${moodStr}，下一首歌是周杰伦的《${songName}》。请像电台DJ一样说一段50-100字的串场词。`,
      },
    ], 0.8);

    if (text) aiCache.set(cacheKey, text, 30 * 60 * 1000);
    return text;
  }

  /**
   * 智能推荐（用户主动请求时调用）
   * 只返回歌名，token 消耗极低
   */
  async recommend(context = {}) {
    const { time, weather, mood, recent = [], pool } = context;

    const poolStr = pool?.length
      ? `\n歌单：${pool.join('、')}`
      : '';

    const recentStr = recent.length
      ? `\n最近听过：${recent.slice(-5).join('、')}`
      : '';

    const timeStr = time || new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
    const weatherStr = weather ? `，天气：${weather}` : '';
    const moodStr = mood ? `，心情：${mood}` : '';

    return this._call([
      {
        role: 'system',
        content: '你是周杰伦歌单推荐助手。只返回一首歌名，不解释。',
      },
      {
        role: 'user',
        content: `时间${timeStr}${weatherStr}${moodStr}${recentStr}${poolStr}\n推荐一首周杰伦的歌，只返回歌名。`,
      },
    ], 0.7);
  }

  /**
   * AI 闲聊（用户主动触发）
   */
  async chat(userMessage, context = {}) {
    const { currentSong } = context;
    const songStr = currentSong ? `\n当前播放：周杰伦《${currentSong}》` : '';

    return this._call([
      {
        role: 'system',
        content: '你是深夜电台AI助手，温柔简洁，回复不超过80字。聊周杰伦的歌、音乐故事、心情陪伴。',
      },
      {
        role: 'user',
        content: `${userMessage}${songStr}`,
      },
    ], 0.8);
  }
}

module.exports = new AIService();
