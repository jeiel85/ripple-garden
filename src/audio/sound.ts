/** Sound: one-shots with a little variation, and music in layers that fade with what is happening. */
const LOOPS: Record<string, number> = { m_title: 29.0909, m_dive: 38.4, m_drums: 38.4, m_abyss: 38.4, m_rise: 25.2632, a_sea: 14, a_deep: 14 }, PRE = 0.25;
const FX = ['tap', 'back', 'reelin', 'cast', 'plop', 'notice', 'lunge1', 'lunge2', 'lunge3', 'chomp1', 'chomp2', 'chomp3', 'perfect', 'good', 'early', 'hurt', 'snap', 'mend', 'graze', 'shield', 'zap', 'pop', 'gulp', 'glow', 'pearl', 'coin', 'coins', 'chest', 'card', 'choose', 'warn', 'boom', 'frenzy', 'rise', 'breach', 'shutter', 'upgrade', 'deny', 'heart', 'record', 'whale'] as const;
export type Fx = (typeof FX)[number];
export type Layer = 'm_title' | 'm_dive' | 'm_drums' | 'm_abyss' | 'm_rise' | 'a_sea' | 'a_deep';

/** Blends the end of a loop into what comes before its start, so the jump back cannot be heard. */
export function seam(ch: Float32Array, start: number, end: number, w: number): void { for (let i = 1; i <= w; i++) { const k = 1 - (i - 1) / w; if (end - i < ch.length && start - i >= 0) ch[end - i] = ch[end - i] * (1 - k) + ch[start - i] * k; } }

export class Sound {
  private ac: AudioContext | null = null; private out!: GainNode; private fx!: GainNode; private music!: GainNode; private duck!: GainNode; private wet!: BiquadFilterNode; private buf = new Map<string, AudioBuffer>(); private layers = new Map<string, GainNode>(); private want: Partial<Record<Layer, number>> = {}; private last = new Map<string, number>(); private vol = { sound: 0.9, music: 0.7 }; private base: string; private loading = false; private asleep = false; private raw = new Map<string, Promise<ArrayBuffer>>();
  constructor(base = 'snd/') { this.base = base; }
  private fetch(n: string): Promise<ArrayBuffer> { let p = this.raw.get(n); if (!p) { p = fetch(`${this.base}${n}.m4a`).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer(); }); p.catch(() => this.raw.delete(n)); this.raw.set(n, p); } return p; }
  /** Gets the files while the title is up, so the first touch already makes a sound. */
  prefetch(): void { for (const n of [...FX, ...Object.keys(LOOPS)]) void this.fetch(n); }
  /** Browsers only allow sound after a touch. */
  wake(): void {
    if (this.ac) { if (this.ac.state !== 'running' && !this.asleep) void this.ac.resume(); return; }
    const C = window.AudioContext; if (!C) return; const ac = (this.ac = new C({ latencyHint: 'interactive' }));
    this.out = ac.createGain(); const lim = ac.createDynamicsCompressor(); lim.threshold.value = -9; lim.ratio.value = 8; lim.attack.value = 0.003; lim.release.value = 0.16; this.out.connect(lim).connect(ac.destination);
    this.fx = ac.createGain(); this.fx.connect(this.out); this.wet = ac.createBiquadFilter(); this.wet.type = 'lowpass'; this.wet.frequency.value = 16000; this.duck = ac.createGain(); this.music = ac.createGain(); this.music.connect(this.wet).connect(this.duck).connect(this.out); this.volumes(this.vol.sound, this.vol.music); void this.load();
  }
  private async load(): Promise<void> {
    if (this.loading) return; this.loading = true; const get = async (n: string) => { try { const b = await this.ac!.decodeAudioData(await this.fetch(n)), len = LOOPS[n]; if (len) for (let c = 0; c < b.numberOfChannels; c++) seam(b.getChannelData(c), Math.round(PRE * b.sampleRate), Math.round((PRE + len) * b.sampleRate), Math.round(0.06 * b.sampleRate)); this.buf.set(n, b); this.raw.delete(n); } catch (e) { console.warn('sound', n, e); } };
    await Promise.all(['tap', 'cast', 'plop', 'chomp1', 'perfect', 'good', 'lunge1', 'a_sea', 'm_title'].map(get)); this.apply(); await Promise.all([...FX, ...Object.keys(LOOPS)].filter((n) => !this.buf.has(n)).map(get)); this.apply();
  }
  volumes(sound: number, music: number): void { this.vol = { sound, music }; if (!this.ac) return; this.fx.gain.value = sound * sound * 0.9; this.music.gain.value = music * music * 0.62; }
  play(n: Fx, o: { rate?: number; gain?: number; pan?: number; gap?: number } = {}): void {
    const ac = this.ac, b = this.buf.get(n); if (!ac || !b || ac.state !== 'running') return; const now = ac.currentTime; if (now - (this.last.get(n) ?? -9) < (o.gap ?? 0.02)) return; this.last.set(n, now);
    const s = ac.createBufferSource(); s.buffer = b; s.playbackRate.value = (o.rate ?? 1) * (0.97 + Math.random() * 0.06); const g = ac.createGain(); g.gain.value = o.gain ?? 1; s.connect(g); if (o.pan) { const p = ac.createStereoPanner(); p.pan.value = Math.max(-0.8, Math.min(0.8, o.pan)); g.connect(p).connect(this.fx); } else g.connect(this.fx); s.start();
  }
  /** Which layers should be heard; the rest fade away. */
  mix(w: Partial<Record<Layer, number>>): void { let same = true; for (const k of Object.keys(LOOPS) as Layer[]) if (Math.abs((w[k] ?? 0) - (this.want[k] ?? 0)) > 0.02) same = false; if (same) return; this.want = w; this.apply(); }
  private apply(): void {
    const ac = this.ac; if (!ac) return; const now = ac.currentTime;
    for (const [k, len] of Object.entries(LOOPS)) {
      const v = this.want[k as Layer] ?? 0; let g = this.layers.get(k);
      if (!g) { const b = this.buf.get(k); if (!b || v <= 0) continue; g = ac.createGain(); g.gain.value = 0; g.connect(this.music); const s = ac.createBufferSource(); s.buffer = b; s.loop = true; s.loopStart = PRE; s.loopEnd = PRE + len; s.connect(g); const mate = this.sync.get(len); s.start(now, PRE + (mate === undefined ? 0 : (now - mate) % len)); if (mate === undefined) this.sync.set(len, now); this.layers.set(k, g); }
      g.gain.setTargetAtTime(v, now, k === 'm_rise' && v > 0 ? 0.12 : 0.55);
    }
  }
  /** Loops of one length start together, so the layers stay in step. */
  private sync = new Map<number, number>();
  muffle(k: number): void { if (this.ac) this.wet.frequency.setTargetAtTime(16000 * (1 - k) ** 3 + 420, this.ac.currentTime, 0.08); }
  dip(to = 0.35, sec = 0.5): void { if (!this.ac) return; const g = this.duck.gain, t = this.ac.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(to, t, 0.015); g.setTargetAtTime(1, t + sec, 0.25); }
  sleep(on: boolean): void { this.asleep = on; if (this.ac) void (on ? this.ac.suspend() : this.ac.resume()); }
}
