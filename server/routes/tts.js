const { Router } = require('express');
const tts = require('../services/tts');

const router = Router();

/**
 * POST /api/tts/speak
 * 服务端 TTS 合成（需要 edge-tts 可用）
 * Body: { text, voice? }
 * 返回音频文件
 */
router.post('/speak', async (req, res) => {
  const { text, voice } = req.body;
  if (!text) return res.json({ ok: false, error: '缺少文本' });

  const audioFile = await tts.synthesize(text, voice);
  if (!audioFile) {
    return res.json({
      ok: false,
      error: 'TTS 不可用，请使用浏览器内置语音合成',
      fallback: true,
    });
  }

  res.sendFile(audioFile);
});

/**
 * GET /api/tts/status
 * 检查 TTS 可用性
 */
router.get('/status', (_req, res) => {
  res.json({
    ok: true,
    edgeTTS: tts.hasEdgeTTS,
    browser: true, // 浏览器 SpeechSynthesis 始终可用
    recommended: tts.hasEdgeTTS ? 'edge_tts' : 'browser',
  });
});

module.exports = router;
