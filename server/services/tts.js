const { execSync } = require('child_process');
const path = require('path');
const fs = require('fs');

const CACHE_DIR = path.join(__dirname, '..', '..', 'cache', 'tts');

/**
 * TTS 服务
 * 策略：优先浏览器 SpeechSynthesis（零成本）
 * 服务端提供 Edge TTS 作为补充（需要 Python edge-tts）
 */
class TTSService {

  constructor() {
    this.hasEdgeTTS = false;
    this._checkEdgeTTS();
  }

  _checkEdgeTTS() {
    try {
      execSync('edge-tts --help', { stdio: 'ignore', timeout: 3000 });
      this.hasEdgeTTS = true;
      console.log('[TTS] Edge TTS 可用');
    } catch {
      console.log('[TTS] Edge TTS 不可用，将使用浏览器语音合成');
    }
  }

  /**
   * 服务端 TTS（使用 Edge TTS 命令行）
   * 返回音频文件路径
   */
  async synthesize(text, voice = 'zh-CN-XiaoxiaoNeural') {
    if (!this.hasEdgeTTS) return null;

    if (!fs.existsSync(CACHE_DIR)) fs.mkdirSync(CACHE_DIR, { recursive: true });

    // 缓存文件名基于文本 hash
    let hash = 0;
    for (let i = 0; i < text.length; i++) {
      hash = ((hash << 5) - hash) + text.charCodeAt(i);
      hash |= 0;
    }
    const outFile = path.join(CACHE_DIR, `tts_${Math.abs(hash).toString(36)}.mp3`);

    // 缓存命中
    if (fs.existsSync(outFile)) return outFile;

    try {
      const tmpFile = outFile.replace('.mp3', '.txt');
      fs.writeFileSync(tmpFile, text, 'utf-8');
      execSync(
        `edge-tts --voice "${voice}" -f "${tmpFile}" --write-media "${outFile}"`,
        { stdio: 'ignore', timeout: 15000 }
      );
      fs.unlinkSync(tmpFile);
      return outFile;
    } catch (e) {
      console.error('[TTS] 合成失败:', e.message);
      return null;
    }
  }
}

module.exports = new TTSService();
