// 打った符号を、実際の長さと間隔のまま紙テープのように流す。
const SPAN = 6000; // 画面の幅が表す時間（ミリ秒）

export class Tape {
  constructor(canvas) {
    this.canvas = canvas;
    this.marks = [];
    this.g = canvas.getContext('2d');
    new ResizeObserver(() => this.draw()).observe(canvas);
  }

  add(start, dur) {
    const mark = { start, dur };
    this.marks.push(mark);
    if (!this.frame) this.#loop();
    return mark;
  }

  #loop() {
    this.frame = requestAnimationFrame(() => {
      const now = performance.now();
      this.marks = this.marks.filter((m) => now - m.start - (m.dur ?? 0) < SPAN || m.dur === null);
      this.draw();
      this.frame = null;
      if (this.marks.length) this.#loop();
    });
  }

  draw() {
    const { canvas, g } = this;
    const r = devicePixelRatio || 1;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (canvas.width !== Math.round(w * r) || canvas.height !== Math.round(h * r)) {
      canvas.width = Math.round(w * r);
      canvas.height = Math.round(h * r);
    }
    g.setTransform(r, 0, 0, r, 0, 0);
    g.clearRect(0, 0, w, h);
    g.fillStyle = getComputedStyle(canvas).color;
    const now = performance.now();
    const x = (t) => w - ((now - t) / SPAN) * w;
    for (const m of this.marks) {
      const from = x(m.start);
      const to = Math.min(w, x(m.dur === null ? now : m.start + m.dur));
      if (to > from) g.fillRect(from, h / 2 - 5, to - from, 10);
    }
  }
}
