// Krótkie próbki syntezowane raz po włączeniu odsłuchu. Kontakt jest suchy,
// drugi dźwięk pochodzi z odginanej lub odrywanej płyty w czasie symulacji.
export class YamatoAudio {
  async enable(on) {
    this.enabled = on;
    if (!on && !this.ctx) return;
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.gain = this.ctx.createGain();
      this.gain.gain.value = 0;
      const limiter = this.ctx.createDynamicsCompressor();
      limiter.threshold.value = -15;
      limiter.ratio.value = 8;
      this.gain.connect(limiter).connect(this.ctx.destination);
      this.samples = {};
      this.last = {};
      for (const kind of ['contact', 'fold', 'tear']) this.samples[kind] = this.sample(kind);
    }
    this.gain.gain.setTargetAtTime(on ? 0.38 : 0, this.ctx.currentTime, 0.008);
    if (on) await this.ctx.resume();
  }

  sample(kind) {
    const contact = kind === 'contact', tear = kind === 'tear';
    const duration = contact ? 0.075 : tear ? 0.56 : 0.32;
    const sr = this.ctx.sampleRate;
    const buf = this.ctx.createBuffer(1, Math.ceil(duration * sr), sr);
    const out = buf.getChannelData(0);
    const modes = contact ? [1620, 3170, 4810] : tear ? [81, 179, 314, 597] : [114, 256, 438, 819];
    let seed = 73, previous = 0;
    for (let i = 0; i < out.length; i++) {
      const t = i / sr;
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const noise = seed / 2147483648 - 1;
      let v = (noise - previous) * Math.exp(-t * (contact ? 195 : 70)) * (contact ? 0.38 : 0.12);
      previous = noise;
      for (let j = 0; j < modes.length; j++) {
        const bend = contact ? 0 : 0.018 * (1 - Math.exp(-22 * t));
        v += Math.sin(2 * Math.PI * modes[j] * (t + bend))
          * Math.exp(-t * (contact ? 82 : tear ? 9 : 16) * (1 + j * 0.36)) / (2 + j * 1.7);
      }
      out[i] = v * Math.min(1, i / (sr * 0.001), (out.length - 1 - i) / (sr * 0.006));
    }
    return buf;
  }

  play(kind) {
    if (!this.enabled || this.ctx?.state !== 'running') return;
    const t = this.ctx.currentTime;
    if (t - (this.last[kind] ?? -1) < 0.014) return;
    this.last[kind] = t;
    const source = this.ctx.createBufferSource();
    source.buffer = this.samples[kind];
    source.connect(this.gain);
    source.start();
  }
}
