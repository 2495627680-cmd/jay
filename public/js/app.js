/**
 * AI 周杰伦音乐电台 - 主应用逻辑
 */
(function () {
  'use strict';

  const p = window.player;
  const q = window.queue;

  // ========== DOM 引用 ==========
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => document.querySelectorAll(sel);

  const dom = {
    time: $('#headerTime'),
    songName: $('#songName'),
    songArtist: $('#songArtist'),
    progressBar: $('#progressBar'),
    progressFill: $('#progressFill'),
    currentTime: $('#currentTime'),
    totalTime: $('#totalTime'),
    btnPlay: $('#btnPlay'),
    btnPrev: $('#btnPrev'),
    btnNext: $('#btnNext'),
    btnAuto: $('#btnAuto'),
    playerArtwork: $('#playerArtwork'),
    djScript: $('#djScript'),
    djSection: $('#djSection'),
    btnDjSpeak: $('#btnDjSpeak'),
    searchInput: $('#searchInput'),
    searchResults: $('#searchResults'),
    btnSearch: $('#btnSearch'),
    queueList: $('#queueList'),
    playlistList: $('#playlistList'),
    chatMessages: $('#chatMessages'),
    chatInput: $('#chatInput'),
    btnChat: $('#btnChat'),
  };

  // ========== 工具函数 ==========
  function fmtTime(sec) {
    if (!sec || isNaN(sec)) return '00:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  // ========== 背景粒子 ==========
  function initParticles() {
    const container = $('#particles');
    for (let i = 0; i < 30; i++) {
      const p = document.createElement('div');
      p.className = 'particle';
      p.style.left = Math.random() * 100 + '%';
      p.style.animationDuration = (8 + Math.random() * 12) + 's';
      p.style.animationDelay = Math.random() * 10 + 's';
      container.appendChild(p);
    }
  }

  // ========== 时钟 ==========
  function updateTime() {
    const now = new Date();
    dom.time.textContent = now.toLocaleTimeString('zh-CN', {
      hour: '2-digit', minute: '2-digit', second: '2-digit',
    });
  }
  setInterval(updateTime, 1000);
  updateTime();

  // ========== 播放器事件 ==========
  p.onUpdate = (status) => updatePlayerUI(status);
  p.onEnd = () => { if (q.autoNext) playNext(); };
  p.onError = (song) => {
    const hint = song?.hint || '请将周杰伦的MP3文件放入 ai-radio/music/ 目录';
    dom.djScript.innerHTML = `⚠️ 无法播放《${song?.name || '未知'}》<br><small style="color:var(--text-dim)">${hint}</small>`;
    if (q.autoNext) setTimeout(() => playNext(), 3000);
  };

  function updatePlayerUI(status) {
    const { state, current, currentTime, duration, progress, isPlaying } = status;

    // 封面动画
    if (isPlaying) {
      dom.playerArtwork.classList.add('playing');
      dom.playerArtwork.classList.remove('paused');
    } else if (state === 'PAUSED') {
      dom.playerArtwork.classList.add('playing', 'paused');
    } else {
      dom.playerArtwork.classList.remove('playing', 'paused');
    }

    // 按钮图标
    dom.btnPlay.textContent = isPlaying ? '⏸' : '▶';

    // 进度
    dom.progressFill.style.width = progress + '%';
    dom.currentTime.textContent = fmtTime(currentTime);
    dom.totalTime.textContent = fmtTime(duration);

    // 歌曲信息
    if (current) {
      dom.songName.textContent = current.name;
      dom.songArtist.textContent = current.singer || '周杰伦';
    }
  }

  // ========== 播放控制 ==========
  dom.btnPlay.addEventListener('click', () => {
    if (p.isIdle() && !q.isEmpty()) {
      playNext();
    } else {
      p.toggle();
    }
  });

  dom.btnNext.addEventListener('click', () => playNext());
  dom.btnPrev.addEventListener('click', () => {
    // 重新播放当前歌曲（简化处理）
    if (p.current) {
      p.audio.currentTime = 0;
      p.audio.play().catch(() => {});
    }
  });

  dom.progressBar.addEventListener('click', (e) => {
    const rect = dom.progressBar.getBoundingClientRect();
    const pct = ((e.clientX - rect.left) / rect.width) * 100;
    p.seek(pct);
  });

  dom.btnAuto.addEventListener('click', () => {
    const on = q.toggleAuto();
    dom.btnAuto.classList.toggle('active', on);
    dom.btnAuto.textContent = on ? '🔁' : '➡️';
  });
  // 初始化自动连播状态
  dom.btnAuto.classList.add('active');
  dom.btnAuto.textContent = '🔁';

  // ========== 播放队列逻辑 ==========
  async function playNext() {
    const song = q.getNext();
    if (!song) {
      // 队列空了，AI 推荐一首
      dom.djScript.textContent = '歌单播完啦，让 AI 帮你推荐下一首...';
      try {
        const res = await fetch('/api/ai/recommend', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ recent: q.getRecent() }),
        });
        const data = await res.json();
        if (data.ok && data.data) {
          q.add(data.data);
          const nextSong = q.getNext();
          if (nextSong) {
            await playSongWithDJ(nextSong);
            return;
          }
        }
      } catch {}
      dom.djScript.textContent = '歌单播完啦，搜索添加更多歌曲吧~';
      return;
    }

    await playSongWithDJ(song);
  }

  async function playSongWithDJ(song) {
    // 获取 DJ 串场词
    const hour = new Date().getHours();
    const timeStr = hour >= 22 || hour < 6 ? '深夜' : hour < 12 ? '上午' : hour < 18 ? '下午' : '傍晚';

    try {
      const res = await fetch('/api/ai/dj', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ songName: song.name, time: timeStr }),
      });
      const data = await res.json();
      if (data.ok && data.script) {
        dom.djScript.textContent = data.script;
      } else {
        dom.djScript.textContent = `接下来是周杰伦的《${song.name}》，希望你喜欢。`;
      }
    } catch {
      dom.djScript.textContent = `下一首，周杰伦《${song.name}》。`;
    }

    // 记录播放
    fetch('/api/ai/history', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ songName: song.name, songId: song.id }),
    }).catch(() => {});

    // 播放
    const ok = await p.play(song);
    if (ok) {
      renderQueue();
      highlightCurrentSong(song.id);
    }
  }

  function playSongNow(song) {
    q.add(song, true);
    if (p.isIdle()) {
      playNext();
    } else {
      // 插队到下一首
      playNext();
    }
  }

  function queueSong(song) {
    q.add(song);
    renderQueue();
    // 如果没在播放，开始播放
    if (p.isIdle()) playNext();
  }

  // ========== TTS 语音播报 ==========
  let isSpeaking = false;
  dom.btnDjSpeak.addEventListener('click', () => {
    const text = dom.djScript.textContent;
    if (!text || isSpeaking) {
      // 停止
      window.speechSynthesis.cancel();
      isSpeaking = false;
      dom.btnDjSpeak.textContent = '🔊 播放';
      dom.btnDjSpeak.classList.remove('speaking');
      return;
    }

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'zh-CN';
    utterance.rate = 0.9;
    utterance.pitch = 1.0;

    // 选择中文语音
    const voices = speechSynthesis.getVoices();
    const zhVoice = voices.find(v => v.lang.startsWith('zh-CN')) ||
                    voices.find(v => v.lang.startsWith('zh')) ||
                    voices[0];
    if (zhVoice) utterance.voice = zhVoice;

    utterance.onstart = () => {
      isSpeaking = true;
      dom.btnDjSpeak.textContent = '⏹ 停止';
      dom.btnDjSpeak.classList.add('speaking');
    };
    utterance.onend = () => {
      isSpeaking = false;
      dom.btnDjSpeak.textContent = '🔊 播放';
      dom.btnDjSpeak.classList.remove('speaking');
    };
    utterance.onerror = () => {
      isSpeaking = false;
      dom.btnDjSpeak.textContent = '🔊 播放';
      dom.btnDjSpeak.classList.remove('speaking');
    };

    speechSynthesis.speak(utterance);
  });

  // 预加载语音列表
  speechSynthesis.getVoices();
  speechSynthesis.onvoiceschanged = () => speechSynthesis.getVoices();

  // ========== 搜索 ==========
  dom.btnSearch.addEventListener('click', doSearch);
  dom.searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') doSearch();
  });

  async function doSearch() {
    const q = dom.searchInput.value.trim();
    if (!q) return;

    dom.searchResults.innerHTML = '<div style="padding:12px;color:var(--text-dim)">搜索中...</div>';
    dom.searchResults.classList.add('show');

    try {
      const res = await fetch(`/api/music/search?q=${encodeURIComponent(q)}&limit=10`);
      const data = await res.json();
      if (data.ok && data.data.length > 0) {
        renderSearchResults(data.data);
      } else {
        dom.searchResults.innerHTML = '<div style="padding:12px;color:var(--text-dim)">未找到歌曲</div>';
      }
    } catch {
      dom.searchResults.innerHTML = '<div style="padding:12px;color:var(--text-dim)">搜索失败</div>';
    }
  }

  function renderSearchResults(songs) {
    dom.searchResults.innerHTML = songs.map(s => `
      <div class="song-item" style="display:flex;align-items:center;justify-content:space-between;padding:10px 12px;border-radius:8px;cursor:pointer;gap:10px;"
           onmouseover="this.style.background='var(--surface2)'"
           onmouseout="this.style.background=''">
        <div class="song-info" style="flex:1;min-width:0">
          <div class="si-name">${escHtml(s.name)}</div>
          <div class="si-detail">${escHtml(s.singer)} · ${escHtml(s.album)}</div>
        </div>
        <div style="display:flex;gap:6px;flex-shrink:0">
          <button class="song-act-btn" onclick="event.stopPropagation();window._playNow(${JSON.stringify(s).replace(/"/g, '&quot;')})" title="立即播放">▶</button>
          <button class="song-act-btn" onclick="event.stopPropagation();window._queueAdd(${JSON.stringify(s).replace(/"/g, '&quot;')})" title="加入队列">+</button>
        </div>
      </div>
    `).join('');
  }

  function escHtml(s) {
    const d = document.createElement('div');
    d.textContent = s || '';
    return d.innerHTML;
  }

  // 全局回调（供 innerHTML 按钮使用）
  window._playNow = (song) => { playSongNow(song); dom.searchResults.classList.remove('show'); };
  window._queueAdd = (song) => { queueSong(song); dom.searchResults.classList.remove('show'); };

  // ========== 播放队列渲染 ==========
  q.onChange = () => renderQueue();

  function renderQueue() {
    const all = q.getAll();
    if (all.length === 0) {
      dom.queueList.innerHTML = '<li style="padding:20px;text-align:center;color:var(--text-dim)">播放队列为空，搜歌添加吧</li>';
    } else {
      dom.queueList.innerHTML = all.map((s, i) => `
        <li class="${p.current?.id === s.id ? 'playing' : ''}">
          <span style="color:var(--text-dim);font-size:12px;width:20px">${i + 1}</span>
          <div class="song-info" onclick="window._queuePlay('${s.id}')">
            <div class="si-name">${escHtml(s.name)}</div>
            <div class="si-detail">${escHtml(s.singer || '周杰伦')}</div>
          </div>
          <div class="song-actions">
            <button class="song-act-btn" onclick="event.stopPropagation();window._playNowQ('${s.id}')">▶</button>
            <button class="song-act-btn" onclick="event.stopPropagation();window._queueRemove('${s.id}')">✕</button>
          </div>
        </li>
      `).join('');
    }
    highlightCurrentSong(p.current?.id);
  }

  window._queuePlay = (id) => {
    const song = q.getAll().find(s => s.id === id);
    if (song) {
      q.remove(id);
      playSongNow(song);
    }
  };
  window._playNowQ = (id) => {
    const song = q.getAll().find(s => s.id === id);
    if (song) { q.remove(id); playSongNow(song); }
  };
  window._queueRemove = (id) => { q.remove(id); };

  function highlightCurrentSong(songId) {
    $$('.song-list li').forEach(li => {
      li.classList.remove('playing');
    });
    if (songId) {
      $$('.song-list li').forEach(li => {
        const btn = li.querySelector(`[onclick*="${songId}"]`);
        if (btn) li.classList.add('playing');
      });
    }
  }

  // ========== 歌单渲染 ==========
  async function loadPlaylist() {
    try {
      const res = await fetch('/api/music/preset');
      const data = await res.json();
      if (data.ok && data.data.length > 0) {
        const localCount = data.data.filter(s => s.hasLocal).length;
        dom.playlistList.innerHTML = data.data.map(s => `
          <li style="${s.hasLocal ? 'border-left:3px solid var(--green)' : ''}">
            <div class="song-info" onclick="window._queueAdd(${JSON.stringify(s).replace(/"/g, '&quot;')})">
              <div class="si-name">${escHtml(s.name)} ${s.hasLocal ? '✅' : '⬜'}</div>
              <div class="si-detail">${escHtml(s.album || '')} · ${s.year || ''}</div>
            </div>
            <div class="song-actions">
              <button class="song-act-btn" onclick="event.stopPropagation();window._playNow(${JSON.stringify(s).replace(/"/g, '&quot;')})">▶</button>
              <button class="song-act-btn" onclick="event.stopPropagation();window._queueAdd(${JSON.stringify(s).replace(/"/g, '&quot;')})">+</button>
            </div>
          </li>
        `).join('');

        // 更新提示信息
        dom.djScript.innerHTML = localCount > 0
          ? `电台已就绪。✅ ${localCount} 首本地歌曲可播放，点击歌单或心情按钮开始。`
          : `💡 提示：将周杰伦的 MP3 文件放入 <b>ai-radio/music/</b> 目录，文件名包含歌名即可自动匹配播放。`;
      }
    } catch {}
  }

  // ========== Tab 切换 ==========
  $$('.tab').forEach(tab => {
    tab.addEventListener('click', () => {
      $$('.tab').forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      const target = tab.dataset.tab;
      $$('.tab-content').forEach(c => c.classList.remove('active'));
      if (target === 'queue') $('#tabQueue').classList.add('active');
      if (target === 'playlist') $('#tabPlaylist').classList.add('active');
    });
  });

  // ========== AI 聊天 ==========
  dom.btnChat.addEventListener('click', doChat);
  dom.chatInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') doChat();
  });

  async function doChat() {
    const msg = dom.chatInput.value.trim();
    if (!msg) return;

    // 显示用户消息
    addChatMsg('user', msg);
    dom.chatInput.value = '';

    // 显示"正在输入"
    const typingEl = addChatMsg('ai', '...');

    try {
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: msg,
          currentSong: p.current?.name || '',
        }),
      });
      const data = await res.json();
      if (typingEl) typingEl.remove();

      if (data.ok && data.reply) {
        addChatMsg('ai', data.reply);
      } else {
        addChatMsg('ai', '抱歉，AI 暂时不在线。试试心情选歌吧~');
      }
    } catch {
      if (typingEl) typingEl.remove();
      addChatMsg('ai', '网络似乎不太好，稍后再试~');
    }
  }

  function addChatMsg(role, text) {
    const el = document.createElement('div');
    el.className = `chat-msg ${role}`;
    el.innerHTML = `<span>${escHtml(text)}</span>`;
    dom.chatMessages.appendChild(el);
    dom.chatMessages.scrollTop = dom.chatMessages.scrollHeight;
    return el;
  }

  // ========== 心情选歌 ==========
  $$('.mood-btn').forEach(btn => {
    btn.addEventListener('click', async () => {
      const mood = btn.dataset.mood;
      btn.style.opacity = '0.5';
      try {
        const res = await fetch(`/api/ai/mood-pick?mood=${encodeURIComponent(mood)}`);
        const data = await res.json();
        if (data.ok && data.data) {
          dom.djScript.textContent = `[${mood}] 推荐：周杰伦《${data.data.name}》`;
          playSongNow(data.data);
        }
      } catch {}
      btn.style.opacity = '1';
    });
  });

  // ========== 键盘快捷键 ==========
  document.addEventListener('keydown', (e) => {
    // 空格 = 播放/暂停 (不在输入框中)
    if (e.code === 'Space' && document.activeElement === document.body) {
      e.preventDefault();
      if (p.isIdle() && !q.isEmpty()) playNext();
      else p.toggle();
    }
    // 左右箭头 = 快进/快退
    if (e.code === 'ArrowRight' && p.audio.duration) {
      p.audio.currentTime = Math.min(p.audio.currentTime + 5, p.audio.duration);
    }
    if (e.code === 'ArrowLeft' && p.audio.duration) {
      p.audio.currentTime = Math.max(p.audio.currentTime - 5, 0);
    }
  });

  // ========== 启动 ==========
  function init() {
    initParticles();
    loadPlaylist();
    renderQueue();

    // 自动加载歌曲到队列（优先本地文件）
    fetch('/api/music/preset')
      .then(r => r.json())
      .then(data => {
        if (data.ok && data.data.length > 0) {
          // 有本地文件的优先排前面
          const local = data.data.filter(s => s.hasLocal);
          const remote = data.data.filter(s => !s.hasLocal);
          const shuffledRemote = [...remote].sort(() => Math.random() - 0.5);
          const songs = [...local, ...shuffledRemote];
          q.addMultiple(songs.slice(0, 6));
          playNext();
        }
      })
      .catch(() => {});
  }

  init();
})();
