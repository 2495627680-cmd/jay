// Vercel Serverless Function 入口
// 将 Express 应用包装为 serverless handler
const app = require('../server/app');
module.exports = app;
