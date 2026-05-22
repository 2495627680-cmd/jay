const fs = require('fs');
const path = require('path');

// Vercel 上文件系统只读，只有 /tmp/ 可写
const isVercel = !!process.env.VERCEL;
const CACHE_DIR = isVercel
  ? '/tmp/cache'
  : path.join(__dirname, '..', '..', 'cache');

// 确保缓存目录存在
['urls', 'lyrics', 'ai'].forEach(d => {
  const dp = path.join(CACHE_DIR, d);
  if (!fs.existsSync(dp)) {
    try { fs.mkdirSync(dp, { recursive: true }); } catch {}
  }
});

/**
 * 基于文件的简单缓存，带 TTL
 * Vercel 上缓存在 /tmp/ 中，请求间可复用（warm instance）
 */
class FileCache {
  constructor(subdir, ttlMs = 3600000) {
    this.dir = path.join(CACHE_DIR, subdir);
    this.ttlMs = ttlMs;
  }

  _key(k) {
    let hash = 0;
    for (let i = 0; i < k.length; i++) {
      hash = ((hash << 5) - hash) + k.charCodeAt(i);
      hash |= 0;
    }
    return path.join(this.dir, `c_${Math.abs(hash).toString(36)}.json`);
  }

  get(key) {
    const fp = this._key(key);
    try {
      if (!fs.existsSync(fp)) return null;
      const raw = fs.readFileSync(fp, 'utf-8');
      const entry = JSON.parse(raw);
      if (Date.now() - entry.ts > (entry.ttl || this.ttlMs)) {
        try { fs.unlink(fp, () => {}); } catch {}
        return null;
      }
      return entry.data;
    } catch {
      return null;
    }
  }

  set(key, data, ttlMs) {
    const fp = this._key(key);
    try {
      fs.writeFileSync(fp, JSON.stringify({
        data,
        ts: Date.now(),
        ttl: ttlMs || this.ttlMs
      }));
    } catch { /* 缓存写入失败不影响主流程 */ }
  }

  clean() {
    let count = 0;
    try {
      const files = fs.readdirSync(this.dir);
      for (const f of files) {
        const fp = path.join(this.dir, f);
        try {
          const entry = JSON.parse(fs.readFileSync(fp, 'utf-8'));
          if (Date.now() - entry.ts > (entry.ttl || this.ttlMs)) {
            try { fs.unlinkSync(fp); } catch {}
            count++;
          }
        } catch { try { fs.unlink(fp, () => {}); } catch {} count++; }
      }
    } catch {}
    return count;
  }
}

// 三个专用缓存实例
const urlCache = new FileCache('urls', 20 * 60 * 1000);     // 播放URL缓存 20 分钟
const lyricCache = new FileCache('lyrics', 24 * 3600 * 1000); // 歌词缓存 24 小时
const aiCache = new FileCache('ai', 30 * 60 * 1000);        // AI 回复缓存 30 分钟

module.exports = { FileCache, urlCache, lyricCache, aiCache };
