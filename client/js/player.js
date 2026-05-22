/**
 * 音频播放器
 * 状态机：IDLE → LOADING → PLAYING → PAUSED
 */
class RadioPlayer {
  constructor() {
    this.audio = document.getElementById('audio');
    this.state = 'IDLE'; // IDLE | LOADING | PLAYING | PAUSED
    this.current = null;  // { id, name, singer, url }
    this.onUpdate = null; // 状态变化回调
    this.onEnd = null;    // 播放结束回调
    this.onError = null;  // 错误回调

    this._bindEvents();
  }

  _bindEvents() {
    this.audio.addEventListener('loadedmetadata', () => {
      this.state = 'PLAYING';
      this._notify();
    });

    this.audio.addEventListener('timeupdate', () => {
      this._notify();
    });

    this.audio.addEventListener('ended', () => {
      this.state = 'IDLE';
      this._notify();
      if (this.onEnd) this.onEnd(this.current);
    });

    this.audio.addEventListener('error', () => {
      console.error('[Player] 播放错误');
      this.state = 'IDLE';
      this._notify();
      if (this.onError) this.onError(this.current);
    });

    this.audio.addEventListener('playing', () => {
      this.state = 'PLAYING';
      this._notify();
    });

    this.audio.addEventListener('pause', () => {
      if (this.state === 'PLAYING') this.state = 'PAUSED';
      this._notify();
    });

    this.audio.addEventListener('waiting', () => {
      this.state = 'LOADING';
      this._notify();
    });
  }

  _notify() {
    if (this.onUpdate) this.onUpdate(this.getStatus());
  }

  async play(song) {
    if (!song || !song.id) return false;

    // 同一首歌，恢复播放
    if (this.current?.id === song.id && this.state === 'PAUSED') {
      return this.resume();
    }

    this.state = 'LOADING';
    this.current = song;
    this._notify();

    try {
      // 获取播放 URL（传 name 用于本地文件匹配）
      const q = `id=${encodeURIComponent(song.id)}&name=${encodeURIComponent(song.name)}`;
      const res = await fetch(`/api/music/play?${q}`);
      const data = await res.json();

      if (!data.ok || !data.url) {
        console.error('[Player] 获取播放链接失败:', data.hint || data.error);
        this.state = 'IDLE';
        this._notify();
        if (this.onError) this.onError({ ...song, hint: data.hint });
        return false;
      }

      this.audio.src = data.url;
      this.audio.load();
      await this.audio.play();
      return true;
    } catch (e) {
      console.error('[Player] 播放异常:', e.message);
      this.state = 'IDLE';
      this._notify();
      return false;
    }
  }

  resume() {
    if (this.state === 'PAUSED') {
      this.audio.play().catch(() => {});
      return true;
    }
    return false;
  }

  pause() {
    this.audio.pause();
    this.state = 'PAUSED';
    this._notify();
  }

  toggle() {
    if (this.state === 'PLAYING') {
      this.pause();
    } else if (this.state === 'PAUSED') {
      this.resume();
    }
  }

  seek(percent) {
    if (this.audio.duration) {
      this.audio.currentTime = (percent / 100) * this.audio.duration;
    }
  }

  getStatus() {
    return {
      state: this.state,
      current: this.current,
      currentTime: this.audio.currentTime || 0,
      duration: this.audio.duration || 0,
      progress: this.audio.duration
        ? (this.audio.currentTime / this.audio.duration) * 100
        : 0,
      isPlaying: this.state === 'PLAYING',
      isPaused: this.state === 'PAUSED',
      isLoading: this.state === 'LOADING',
    };
  }

  getCurrent() { return this.current; }
  isIdle() { return this.state === 'IDLE' || !this.current; }
}

// 全局单例
window.player = new RadioPlayer();
