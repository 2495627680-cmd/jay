/**
 * 播放队列
 * 支持：添加到队尾、插队播放、清空、自动连播
 */
class PlayQueue {
  constructor() {
    this.queue = [];        // 等待播放的歌曲列表
    this.history = [];      // 已播放历史（最近 20 首）
    this.autoNext = true;   // 是否自动连播
    this.onChange = null;   // 队列变化回调
  }

  add(song, toFront = false) {
    if (!song || !song.id) return;

    // 去重
    this.queue = this.queue.filter(s => s.id !== song.id);

    if (toFront) {
      this.queue.unshift(song);
    } else {
      this.queue.push(song);
    }
    this._notify();
  }

  addMultiple(songs, toFront = false) {
    for (const song of songs) {
      this.queue = this.queue.filter(s => s.id !== song.id);
    }
    if (toFront) {
      this.queue.unshift(...songs);
    } else {
      this.queue.push(...songs);
    }
    this._notify();
  }

  remove(songId) {
    this.queue = this.queue.filter(s => s.id !== songId);
    this._notify();
  }

  clear() {
    this.queue = [];
    this._notify();
  }

  getNext() {
    if (this.queue.length === 0) return null;
    const song = this.queue.shift();
    if (song) {
      this.history.push({ ...song, playedAt: Date.now() });
      // 只保留最近 20 条历史
      if (this.history.length > 20) this.history = this.history.slice(-20);
    }
    this._notify();
    return song;
  }

  // 只看下一首，不移除
  peekNext() {
    return this.queue.length > 0 ? this.queue[0] : null;
  }

  getRecent() {
    return this.history.slice(-5).map(h => h.name);
  }

  getAll() {
    return [...this.queue];
  }

  isEmpty() {
    return this.queue.length === 0;
  }

  get length() {
    return this.queue.length;
  }

  toggleAuto() {
    this.autoNext = !this.autoNext;
    this._notify();
    return this.autoNext;
  }

  _notify() {
    if (this.onChange) this.onChange(this.getState());
  }

  getState() {
    return {
      queue: this.queue,
      history: this.history,
      autoNext: this.autoNext,
      length: this.queue.length,
    };
  }
}

// 全局单例
window.queue = new PlayQueue();
