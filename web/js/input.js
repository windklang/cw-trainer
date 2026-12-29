// パドル・キーボード・マウス・画面タッチを「左」「右」の押し離しにそろえる。

// パドルの信号は製品やモードで違うので、登録するまでは代表的なものをすべて受け付ける
const PADDLE_DEFAULT = {
  left: ['key:ControlLeft', 'key:BracketLeft', 'mouse:0'],
  right: ['key:ControlRight', 'key:BracketRight', 'mouse:2'],
};
const KEYBOARD_DEFAULT = { left: ['key:KeyF'], right: ['key:KeyJ'] };
const MOUSE = { left: ['mouse:0'], right: ['mouse:2'] };

const NAMES = {
  'mouse:0': 'マウス左ボタン', 'mouse:1': 'マウス中ボタン', 'mouse:2': 'マウス右ボタン',
  'key:ControlLeft': '左 Ctrl', 'key:ControlRight': '右 Ctrl',
  'key:ShiftLeft': '左 Shift', 'key:ShiftRight': '右 Shift',
  'key:BracketLeft': '[', 'key:BracketRight': ']',
  'key:Comma': ',', 'key:Period': '.', 'key:Slash': '/', 'key:Space': 'スペース',
  'key:ArrowLeft': '←', 'key:ArrowRight': '→',
};
export const signalName = (s) => NAMES[s] ?? s.replace(/^key:(Key|Digit)?/, '').replace(/^mouse:/, 'マウスボタン ');

export function bindingsFor({ source, bindings }) {
  if (source === 'mouse') return MOUSE;
  return bindings[source] ?? (source === 'keyboard' ? KEYBOARD_DEFAULT : PADDLE_DEFAULT);
}

const INTERACTIVE = 'button, input, select, textarea, a, label, summary';
const TEXT = 'textarea, select, input:not([type=range]):not([type=checkbox]):not([type=radio])';

export class Input {
  /** stage：マウスのボタンをパドルとして受け付ける範囲 */
  constructor({ settings, stage, pads, onPress, onRelease }) {
    Object.assign(this, { settings, stage, pads, onPress, onRelease });
    this.active = new Map(); // 信号 → 左右
    this.learning = null;
    const on = (target, type, fn, opt) => target.addEventListener(type, fn.bind(this), opt);
    on(window, 'keydown', this.#keydown, true);
    on(window, 'keyup', (e) => this.#up(`key:${e.code}`), true);
    on(window, 'mousedown', this.#mousedown, true);
    on(window, 'mouseup', (e) => this.#up(`mouse:${e.button}`), true);
    on(window, 'click', this.#swallowClick, true);
    on(window, 'contextmenu', this.#contextmenu, true);
    on(window, 'blur', this.releaseAll);
    for (const side of ['left', 'right']) {
      on(pads[side], 'touchstart', (e) => { e.preventDefault(); this.#down(`touch:${side}`, side); }, { passive: false });
      for (const type of ['touchend', 'touchcancel']) on(pads[side], type, () => this.#up(`touch:${side}`));
    }
  }

  #sideOf(signal) {
    const b = bindingsFor(this.settings());
    return b.left.includes(signal) ? 'left' : b.right.includes(signal) ? 'right' : null;
  }

  #down(signal, side) {
    if (this.active.has(signal)) return;
    const already = [...this.active.values()].includes(side);
    this.active.set(signal, side);
    if (!already) this.onPress(side);
  }

  #up(signal) {
    const side = this.active.get(signal);
    if (!side) return;
    this.active.delete(signal);
    if (![...this.active.values()].includes(side)) this.onRelease(side);
  }

  releaseAll() {
    for (const signal of [...this.active.keys()]) this.#up(signal);
  }

  #keydown(e) {
    const signal = `key:${e.code}`;
    if (this.learning) {
      e.preventDefault();
      e.stopPropagation();
      if (e.repeat) return;
      if (e.code === 'Escape') this.learning.finish(null);
      else if (e.code) this.learning.take(signal);
      return;
    }
    const side = this.#sideOf(signal);
    if (!side || e.target.closest?.(TEXT)) return;
    // Ctrl+F などのブラウザの操作は邪魔しない（Ctrl 自体がパドルのときを除く）
    const paddleHeld = [...this.active.keys()].some((s) => s.startsWith('key:Control'));
    if ((e.ctrlKey || e.metaKey || e.altKey) && !/Control|Meta|Alt/.test(e.code) && !paddleHeld) return;
    e.preventDefault();
    if (!e.repeat) this.#down(signal, side);
  }

  #mousedown(e) {
    const signal = `mouse:${e.button}`;
    if (this.learning) {
      e.preventDefault();
      e.stopPropagation();
      this.swallowUntil = performance.now() + 1000;
      this.learning.take(signal);
      return;
    }
    if (!this.stage.contains(e.target) || e.target.closest(INTERACTIVE)) return;
    let side = this.#sideOf(signal);
    // マウスをパドルとして使っていないときは、画面のパッドを直接クリックできる
    if (!side && e.button === 0) side = ['left', 'right'].find((s) => this.pads[s].contains(e.target));
    if (!side) return;
    e.preventDefault(); // 文字の選択やドラッグを始めない
    document.activeElement?.blur();
    this.#down(signal, side);
  }

  #swallowClick(e) {
    if (performance.now() < (this.swallowUntil ?? 0)) {
      e.preventDefault();
      e.stopPropagation();
    }
  }

  #contextmenu(e) {
    const swallow = this.learning || performance.now() < (this.swallowUntil ?? 0);
    const paddle = this.#sideOf('mouse:2') && this.stage.contains(e.target) && !e.target.closest(TEXT);
    if (swallow || paddle) e.preventDefault();
  }

  /** 左→右の順に押してもらい、届いた信号を割り当てる。onStep(段階, 直前の信号) */
  learn(onStep) {
    this.releaseAll();
    return new Promise((resolve) => {
      let left = null;
      const finish = (result) => { this.learning = null; resolve(result); };
      this.learning = {
        finish,
        take: (signal) => {
          if (!left) { left = signal; onStep('right', signal); }
          else if (signal === left) onStep('same', signal);
          else finish({ left: [left], right: [signal] });
        },
      };
      onStep('left');
    });
  }
}
