// 側音（サイドトーン）とお手本の再生。LAN の http でも動く Web Audio の基本機能だけを使う。
const RAMP = 0.005; // 立ち上がり・立ち下がり（クリック音を防ぐ）
const LEAD = 0.006; // 自分で打つ音の予約の余裕。タイマーの揺れを音に出さない

export class Sound {
  constructor(settings) {
    this.settings = settings; // () => ({tone, volume})
    this.ctx = null;
    this.playing = null;
  }

  /** ブラウザは利用者の操作のあとでないと音を出せない。操作のたびに呼ぶ */
  async unlock() {
    if (!this.ctx) {
      this.ctx = new AudioContext({ latencyHint: 'interactive' });
      this.osc = this.ctx.createOscillator();
      this.master = this.ctx.createGain();
      this.master.connect(this.ctx.destination);
      this.key = this.#channel();
      this.osc.start();
      this.apply();
    }
    if (this.ctx.state !== 'running') await this.ctx.resume().catch(() => {});
    return this.ready;
  }

  get ready() { return this.ctx?.state === 'running'; }

  #channel() {
    const g = this.ctx.createGain();
    g.gain.value = 0;
    this.osc.connect(g).connect(this.master);
    return g;
  }

  apply() {
    if (!this.ctx) return;
    const { tone, volume } = this.settings();
    this.osc.frequency.setTargetAtTime(tone, this.ctx.currentTime, 0.01);
    this.master.gain.setTargetAtTime((volume / 100) ** 2, this.ctx.currentTime, 0.01);
  }

  #pulse(gain, start, dur) {
    gain.setValueAtTime(0, start);
    gain.linearRampToValueAtTime(1, start + RAMP);
    gain.setValueAtTime(1, start + dur - RAMP);
    gain.linearRampToValueAtTime(0, start + dur);
  }

  /** エレキーの1符号。at は performance.now() の時刻 */
  element(at, dur) {
    if (!this.ready) return;
    const now = this.ctx.currentTime;
    // currentTime は粗い刻みで進むので、続けて打つ間は前の符号からの差で決めて間隔を正確に保つ
    let t = this.last && at - this.last.at < 1000 ? this.last.t + (at - this.last.at) / 1000 : 0;
    if (t < now || t > now + 0.05) t = now + Math.max(0, (at - performance.now()) / 1000 + LEAD);
    this.last = { at, t };
    this.#pulse(this.key.gain, t, dur / 1000);
  }

  /** 縦振れの押している間の音 */
  down() { this.#level(1); }
  up() { this.#level(0); }
  #level(v) {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    this.key.gain.cancelScheduledValues(t);
    this.key.gain.setTargetAtTime(v, t, 0.002);
  }

  /** timeline() の結果を鳴らす。最後まで鳴ったら true、途中で止めたら false */
  async play({ marks, total }) {
    this.stop();
    if (!(await this.unlock())) return false;
    this.stop();
    const channel = this.#channel();
    const t0 = this.ctx.currentTime + 0.08;
    for (const m of marks) this.#pulse(channel.gain, t0 + m.start / 1000, m.dur / 1000);
    return new Promise((resolve) => {
      const finish = (done) => {
        clearTimeout(timer);
        this.playing = null;
        this.osc.disconnect(channel);
        channel.disconnect();
        resolve(done);
      };
      const timer = setTimeout(() => finish(true), total + 120);
      this.playing = finish;
    });
  }

  stop() { this.playing?.(false); }
}
