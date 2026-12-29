import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../web/js/morse.js';
import * as L from '../web/js/lessons.js';
import { Keyer, Decoder } from '../web/js/keyer.js';

/** 手で進める時計。late＝タイマーが遅れて発火する量 */
function fakeClock(late = 0) {
  let t = 0; let id = 0; const q = new Map();
  return {
    now: () => t,
    set(fn, ms) { q.set(++id, { at: t + ms + late, fn }); return id; },
    clear(i) { q.delete(i); },
    to(end) {
      for (;;) {
        const n = [...q].filter(([, x]) => x.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
        if (!n) break;
        q.delete(n[0]); t = Math.max(t, n[1].at); n[1].fn();
      }
      t = end;
    },
  };
}
/** dit＝100ms。events: [時刻, 'press'|'release', '.'|'-'] */
function run(mode, events, late) {
  const clock = fakeClock(late); const out = []; let text = '';
  const dec = new Decoder({ clock, thresholds: () => M.gapThresholds(12, 12), onCode() {},
    onChar: (c) => { text += c; }, onWord: () => { text += ' '; }, onError: () => { text += '#'; } });
  const k = new Keyer({ clock, dit: () => 100, mode: () => mode,
    onElement(el, at, dur) { out.push([el, at]); dec.add(el, at + dur - clock.now()); },
    onDown: () => dec.hold(), onUp: (s, d) => dec.add(d < 200 ? '.' : '-') });
  for (const [at, fn, el] of events) { clock.to(at); k[fn](el); }
  clock.to(20000);
  return { code: out.map((x) => x[0]).join(''), at: out.map((x) => x[1]), text: text.trim() };
}
const tap = (el, at, len = 50) => [[at, 'press', el], [at + len, 'release', el]];

test('符号に重複がない', () => {
  const v = Object.values(M.CODE);
  assert.equal(new Set(v).size, v.length);
  for (const [c, m] of Object.entries(M.CODE)) assert.equal(M.decode(m), c);
});

test('PARIS と単語間の合計が、設定した全体の速度になる', () => {
  for (const [c, s] of [[20, 20], [20, 10], [18, 5], [25, 13]]) {
    const ms = M.timeline('PARIS', c, s).total + 7 * M.gapUnitMs(c, s);
    assert.ok(Math.abs(ms - 60000 / s) < 0.01, `${c}/${s}`);
  }
  assert.equal(Math.round(M.unitsOf('PARIS')), 43);
});

test('Farnsworth でも文字の中の長さは変わらない', () => {
  const a = M.timeline('R', 20, 20); const b = M.timeline('R', 20, 5);
  assert.deepEqual(a.marks, b.marks);
});

test('入力した文を整える', () => {
  assert.equal(M.normalizeText(' ｃｑ　cq\nde 日本 ja1abc? '), 'CQ CQ DE JA1ABC?');
});

test('短点だけ・長点だけの押しっぱなし', () => {
  assert.equal(run('A', [[0, 'press', '.'], [450, 'release', '.']]).code, '...');
  assert.equal(run('A', [[0, 'press', '-'], [450, 'release', '-']]).code, '--');
});

test('はさんで離したとき、A は止まり B は1つ足す', () => {
  const ev = [[0, 'press', '.'], [20, 'press', '-'], [300, 'release', '.'], [300, 'release', '-']];
  assert.equal(run('A', ev).text, 'A');
  assert.equal(run('B', ev).text, 'R');
});

test('送出中の短い押しを覚えている', () => {
  assert.equal(run('A', [...tap('-', 0), ...tap('.', 120)]).text, 'N');
  assert.equal(run('A', [...tap('.', 0, 20), ...tap('.', 60, 20)]).text, 'I');
});

test('タイマーが遅れても間隔がずれていかない', () => {
  const { at } = run('A', [[0, 'press', '.'], [1950, 'release', '.']], 6);
  assert.equal(at.at(-1), 200 * (at.length - 1));
});

test('文字間・単語間を区切る', () => {
  assert.equal(run('A', [...tap('.', 0), ...tap('-', 400), ...tap('.', 2000)]).text, 'ET E');
});

test('縦振れは押した長さで判定する', () => {
  const r = run('straight', [...tap('.', 0, 90), ...tap('.', 200, 310), ...tap('-', 1200, 90)]);
  assert.equal(r.text, 'A E');
});

test('短点8つは訂正になる', () => {
  assert.equal(run('A', [[0, 'press', '.'], [1450, 'release', '.']]).text, '#');
});

test('答え合わせは抜け・余分があっても続きを合わせる', () => {
  const types = (a, b) => M.compare(a, b).map((x) => x.type).join(' ');
  assert.equal(types('CQ DE', 'CQDE'), 'ok ok ok ok');
  assert.equal(types('HELLO', 'HLLO'), 'ok miss ok ok ok');
  assert.equal(types('AB', 'AXB'), 'ok extra ok');
  assert.equal(types('AB', 'AC'), 'ok sub');
});

test('教材はすべて打てる文字だけでできている', () => {
  const all = [...L.WORDS, ...L.ABBREVIATIONS, ...Object.values(L.SENTENCES).flatMap((s) => s.items ?? [])];
  for (const s of all) assert.equal(M.normalizeText(s), s);
  for (const k of Object.keys(L.CHARSETS)) for (const c of L.charset(k)) assert.ok(c in M.CODE);
  assert.equal(new Set(L.KOCH).size, L.KOCH.length);
  for (let i = 0; i < 50; i++) assert.match(L.callsign(), /^[A-Z0-9]{4,6}$/);
});

test('苦手な文字が出やすい', () => {
  let n = 0;
  for (let i = 0; i < 1000; i++) if (L.weightedChar('AB', (c) => (c === 'B' ? 1 : 0), () => i / 1000) === 'B') n++;
  assert.equal(n, 800);
});
