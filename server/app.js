const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

const app = express();

// 检测运行环境
const isVercel = !!process.env.VERCEL;
const STATIC_DIR = isVercel
  ? path.join(__dirname, '..', 'public')
  : path.join(__dirname, '..', 'client');

// CORS：本地允许所有来源，Vercel 允许生产域名
const corsOrigin = process.env.CORS_ORIGIN || '*';

app.use(cors({ origin: corsOrigin, credentials: true }));
app.use(express.json());

// 静态文件
app.use(express.static(STATIC_DIR));

// 本地音乐文件（仅本地开发可用）
const musicDir = path.join(__dirname, '..', 'music');
if (fs.existsSync(musicDir)) {
  app.use('/music', express.static(musicDir));
}

// 路由
const musicRoutes = require('./routes/music');
const aiRoutes = require('./routes/ai');
const ttsRoutes = require('./routes/tts');

app.use('/api/music', musicRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/tts', ttsRoutes);

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    time: new Date().toISOString(),
    env: isVercel ? 'vercel' : 'local',
  });
});

module.exports = app;
