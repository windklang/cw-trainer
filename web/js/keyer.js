// パドルの押し離しを短点・長点の並びにし、文字に組み立てる。時計は差し替えられる（test/ 用）。
import { decode, ERROR_CODE } from './morse.js';

const realClock = {
  now: () => performance.now(),
  set: (fn, ms) => setTimeout(fn, ms),
  clear: (id) => clearTimeout(id),
};
const other = (el) => (el === '.' ? '-' : '.');

/**
 * エレキー。
 * mode：'A'（はさんで離すと、いまの符号で止まる）／'B'（反対の符号を1つ足して止まる）／
 *       'straight'（縦振れ。押している間だけ鳴る。左右どちらでも同じ）
 */
export class Keyer {
  constructor({ dit, mode, onElement, onDown, onUp, clock = realClock }) {
    Object.assign(this, { dit, mode, onElement, onDown, onUp, clock });
    this.held = { '.': false, '-': false };
    this.memory = { '.': false, '-': false };
    this.current = null;
    this.downAt = null;
  }

  press(el) {
    if (this.held[el]) return;
    this.held[el] = true;
    if (this.mode() === 'straight') {
      if (this.downAt === null) {
        this.downAt = this.clock.now();
        this.onDown();
      }
    } else if (this.current) {
      this.memory[el] = true; // 送出中に押された分は覚えておく
    } else {
      this.#start(el, this.clock.now());
    }
  }

  release(el) {
    this.held[el] = false;
    if (this.downAt !== null && !this.held['.'] && !this.held['-']) {
      const start = this.downAt;
      this.downAt = null;
      this.onUp(start, this.clock.now() - start);
    }
  }

  releaseAll() {
    this.release('.');
    this.release('-');
    this.memory = { '.': false, '-': false };
    this.squeezed = false;
  }

  #start(el, at) {
    const dit = this.dit();
    const dur = el === '.' ? dit : 3 * dit;
    this.current = el;
    this.memory[el] = false;
    this.squeezed = this.held[other(el)];
    this.onElement(el, at, dur);
    // 次の開始時刻は「予定の時刻」から数える。タイマーの遅れをためない
    const next = at + dur + dit;
    this.clock.set(() => this.#next(next), next - this.clock.now());
  }

  #next(at) {
    const cur = this.current;
    const opp = other(cur);
    const extra = this.mode() === 'B' && this.squeezed;
    if (this.held[opp] || this.memory[opp] || extra) this.#start(opp, at);
    else if (this.held[cur] || this.memory[cur]) this.#start(cur, at);
    else this.current = null;
  }
}

/** 短点・長点と無音の長さから文字を組み立てる */
export class Decoder {
  constructor({ thresholds, onCode, onChar, onWord, onError, clock = realClock }) {
    Object.assign(this, { thresholds, onCode, onChar, onWord, onError, clock });
    this.code = '';
  }

  /** 音が鳴り始めた：文字の途中なので区切りの判定を止める */
  hold() {
    this.clock.clear(this.charTimer);
    this.clock.clear(this.wordTimer);
  }

  /** 符号を1つ足す。endsIn＝音が鳴り終わるまでのミリ秒 */
  add(el, endsIn = 0) {
    this.hold();
    this.code += el;
    this.onCode(this.code);
    const { char, word } = this.thresholds();
    this.charTimer = this.clock.set(() => {
      const code = this.code;
      this.code = '';
      if (ERROR_CODE.test(code)) this.onError();
      else this.onChar(decode(code), code);
    }, endsIn + char);
    this.wordTimer = this.clock.set(() => this.onWord(), endsIn + Math.max(word, char + 1));
  }

  reset() {
    this.hold();
    this.code = '';
    this.onCode('');
  }
}
