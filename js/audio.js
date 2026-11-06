// 오디오 믹서 (WebAudio). 녹화 시 MediaStreamDestination 으로도 출력.
import { assets } from './assets.js';

class Mixer {
  constructor() { this.active = new Set(); this.bgm = null; this.voice = null; this.preview = null; }
  get ctx() { return assets.ctx(); }
  _master() {
    if (!this.master) { this.master = this.ctx.createGain(); this.master.connect(this.ctx.destination); }
    return this.master;
  }
  recordStream() {
    if (!this.dest) { this.dest = this.ctx.createMediaStreamDestination(); this._master().connect(this.dest); }
    return this.dest.stream;
  }
  resume() { if (this.ctx.state === 'suspended') this.ctx.resume(); }

  async _play(asset, { when = 0, offset = 0, duration, volume = 1, loop = false, fadeIn = 0 } = {}) {
    if (!asset) return null;
    let buf;
    try { buf = await assets.audioBuffer(asset); } catch (e) { console.warn('오디오 디코딩 실패', asset.name, e); return null; }
    const ctx = this.ctx;
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = loop;
    const g = ctx.createGain();
    const t0 = Math.max(ctx.currentTime, when || ctx.currentTime);
    if (fadeIn) { g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(volume, t0 + fadeIn); } else g.gain.value = volume;
    src.connect(g).connect(this._master());
    if (offset >= buf.duration && !loop) return null;
    src.start(t0, loop ? offset % buf.duration : offset, loop ? undefined : duration);
    const h = { src, g }; this.active.add(h);
    src.onended = () => this.active.delete(h);
    return h;
  }
  _stop(h, fade = 0) {
    if (!h) return;
    try {
      if (fade) { const t = this.ctx.currentTime; h.g.gain.cancelScheduledValues(t); h.g.gain.setValueAtTime(h.g.gain.value, t); h.g.gain.linearRampToValueAtTime(0, t + fade); h.src.stop(t + fade + 0.02); }
      else h.src.stop();
    } catch {}
    this.active.delete(h);
  }
  stopAll() { for (const h of [...this.active]) this._stop(h); this.bgm = null; this.voice = null; this._bgmId = null; }

  // ── 스토리용 ──
  async setBgm(asset, volume = 0.6) {
    const id = asset ? asset.id : null;
    if (id === this._bgmId) return;
    this._stop(this.bgm, 0.8); this.bgm = null; this._bgmId = id;
    if (asset) { const h = await this._play(asset, { loop: true, volume, fadeIn: 0.6 }); if (this._bgmId === id) this.bgm = h; else this._stop(h); }
  }
  sfx(asset, volume = 1) { return this._play(asset, { volume }); }
  async voiceLine(asset, volume = 1) { this._stop(this.voice); this.voice = null; if (asset) this.voice = await this._play(asset, { volume }); }

  // ── 타임라인용: t0 부터 재생 예약 ──
  scheduleClips(clips, t0, rate = 1) {
    void rate;
    const now = this.ctx.currentTime + 0.05;
    for (const c of clips) {
      if (c.mute) continue;
      const a = assets.find(c.asset); if (!a) continue;
      const dur = c.duration || (a._buf ? a._buf.duration : 9999);
      const end = c.start + dur;
      if (end <= t0) continue;
      const off = Math.max(0, t0 - c.start) + (c.offset || 0);
      this._play(a, { when: now + Math.max(0, c.start - t0), offset: off, duration: c.duration ? Math.max(0.01, end - Math.max(t0, c.start)) : undefined, volume: c.volume ?? 1, loop: !!c.loop });
    }
  }
  async previewAsset(asset) {
    this._stop(this.preview); this.preview = null;
    if (this._previewId === asset.id) { this._previewId = null; return; }
    this._previewId = asset.id; this.resume();
    this.preview = await this._play(asset, { volume: 0.8 });
    if (this.preview) this.preview.src.addEventListener('ended', () => { if (this._previewId === asset.id) this._previewId = null; });
  }
}
export const mixer = new Mixer();
