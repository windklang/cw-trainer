import { CODE, UNKNOWN, compare, ditMs, gapThresholds, normalizeText, timeline, unitsOf } from './morse.js';
import * as lessons from './lessons.js';
import { Keyer, Decoder } from './keyer.js';
import { Sound } from './audio.js';
import { Input, bindingsFor, signalName } from './input.js';
import { Tape } from './tape.js';
import * as store from './store.js';

const $ = (id) => document.getElementById(id);
const s = store.settings;
const pretty = (code) => code.replace(/\./g, '・').replace(/-/g, '−');
const el = (cls, text) => Object.assign(document.createElement('span'), { className: cls, textContent: text });

/** 符号を図形で描く（文字の「−」は並べるとつながって見え、数えられないため） */
function codeMarks(code) {
  const box = el('marks', '');
  box.role = 'img';
  box.ariaLabel = pretty(code);
  box.append(...[...code].map((c) => Object.assign(document.createElement('i'), { className: c === '-' ? 'dah' : 'dit' })));
  return box;
}

// ---------- 音・キー ----------
const sound = new Sound(() => s);
const tape = new Tape($('tape'));
const pads = { left: $('padL'), right: $('padR') };
const elementOf = (side) => ((side === 'left') !== s.swap ? '.' : '-');
const pressed = {}; // 押したときの符号。押している間に反転を切り替えても正しく離せるように控える
let straightMark = null;

const decoder = new Decoder({
  thresholds: () => gapThresholds(s.charWpm, s.effWpm),
  onCode: (code) => { if (code) $('code').textContent = pretty(code); },
  onChar: (char, code) => { $('code').textContent = `${pretty(code)}  ${char}`; modes[mode].onChar(char); },
  onWord: () => modes[mode].onWord?.(),
  onError: () => { $('code').textContent = '訂正'; modes[mode].onError?.(); },
});

const keyer = new Keyer({
  dit: () => ditMs(s.charWpm),
  mode: () => s.keyer,
  onElement(type, at, dur) {
    sound.element(at, dur);
    tape.add(at, dur);
    decoder.add(type, at + dur - performance.now());
  },
  onDown() {
    sound.down();
    decoder.hold();
    straightMark = tape.add(performance.now(), null);
  },
  onUp(_start, dur) {
    sound.up();
    straightMark.dur = dur;
    decoder.add(dur < 2 * ditMs(s.charWpm) ? '.' : '-');
  },
});

const input = new Input({
  settings: () => s,
  stage: $('stage'),
  pads,
  onPress(side) {
    sound.stop(); // お手本の途中で打ち始めたら、お手本を止める
    sound.unlock().then(showUnlock);
    pads[side].classList.add('on');
    pressed[side] = elementOf(side);
    modes[mode].onKey?.();
    keyer.press(pressed[side]);
  },
  onRelease(side) {
    pads[side].classList.remove('on');
    keyer.release(pressed[side]);
  },
});

const play = (text) => sound.play(timeline(text, s.charWpm, s.effWpm)).finally(showUnlock);
function showUnlock() { $('unlock').hidden = sound.ready; }
// 最初の操作で音を使えるようにする
for (const type of ['pointerup', 'keydown']) addEventListener(type, () => { if (!sound.ready) sound.unlock().then(showUnlock); });

// ---------- 答え合わせの表示 ----------
function showComparison(box, ops) {
  box.replaceChildren(...ops.map(({ type, want, got }) => {
    const cell = el(type === 'ok' ? 'ok' : 'bad', want || '＋');
    const note = { ok: '', sub: `×${got}`, miss: '抜け', extra: `余分${got}` }[type];
    cell.append(Object.assign(document.createElement('small'), { textContent: note }));
    return cell;
  }));
}

// ---------- 聞き取り ----------
const listen = {
  phase: 'idle', // idle → playing → answer → done
  question: '', keyed: '', asked: 0, correct: 0, turn: 0,

  enter() { this.toIdle(); },
  leave() { this.phase = 'idle'; },

  toIdle() {
    this.phase = 'idle';
    this.question = '';
    this.asked = this.correct = 0;
    this.render('「始める」を押すと、モールス符号が流れます。');
  },

  make() {
    const kind = s.listenKind;
    if (kind in lessons.CHARSETS) {
      const set = lessons.charset(kind, s.kochCount);
      return Array.from({ length: s.groupLength }, () => lessons.weightedChar(set, (c) => store.missRate('listen', c))).join('');
    }
    if (kind === 'words') return lessons.pickOther(lessons.WORDS, this.question);
    if (kind === 'abbrOne') return lessons.pickOther(lessons.ABBREVIATIONS, this.question);
    return lessons.sentence(kind, store.custom, this.question);
  },

  async next() {
    this.question = this.make();
    if (!this.question) return this.render('自分で作った文がまだありません。「例文を打つ」の画面で登録してください。');
    this.phase = 'playing';
    this.keyed = '';
    $('answer').value = '';
    decoder.reset();
    await this.listenAgain();
  },

  async listenAgain() {
    const turn = ++this.turn; // 途中で聞き直したとき、前の再生の続きを無視する
    const judged = this.phase === 'done';
    if (!judged) {
      this.phase = 'playing';
      this.render('聞いてください…');
    }
    await play(this.question);
    if (judged || this.turn !== turn || this.phase !== 'playing') return;
    this.phase = 'answer';
    this.render(this.prompt());
  },
  prompt: () => (s.answerBy === 'key' ? '聞こえたとおりに打ってください。' : '聞こえた文字を入力して Enter を押してください。'),

  judge() {
    if (this.phase !== 'answer' && this.phase !== 'playing') return;
    const answer = s.answerBy === 'key' ? this.keyed : normalizeText($('answer').value);
    if (!answer) return;
    sound.stop();
    const ops = compare(this.question, answer);
    for (const o of ops) if (o.want) store.record('listen', o.want, o.type === 'ok');
    const ok = ops.every((o) => o.type === 'ok');
    this.asked++;
    if (ok) this.correct++;
    this.phase = 'done';
    this.render(ok ? '○ 正解です。' : `× 正しくは「${this.question}」です。`);
    showComparison($('listenResult'), ops);
    $('listenMain').focus({ preventScroll: true });
    renderWeak();
  },

  onKey() {
    if (this.phase === 'playing' && s.answerBy === 'key') { this.phase = 'answer'; this.render(this.prompt()); }
  },
  onChar(char) {
    if (s.answerBy !== 'key' || this.phase !== 'answer') return;
    this.keyed += char;
    $('keyedAnswer').textContent = this.keyed;
    if ([...this.keyed].length >= this.question.replace(/ /g, '').length) this.judge();
  },
  onError() { if (this.phase === 'answer') $('keyedAnswer').textContent = this.keyed = ''; },

  main() {
    if (this.phase === 'answer' || this.phase === 'playing') this.judge();
    else this.next();
  },

  render(message) {
    const byKey = s.answerBy === 'key';
    const open = this.phase === 'answer' || this.phase === 'playing';
    $('listenState').textContent = message;
    $('listenResult').replaceChildren();
    $('answerForm').hidden = byKey || !open;
    $('keyedAnswer').hidden = !byKey || !open;
    $('keyedAnswer').textContent = this.keyed;
    $('answerUndo').hidden = !byKey || !open;
    $('listenMain').textContent = { idle: '始める', done: '次の問題' }[this.phase] ?? '答え合わせ';
    $('replay').disabled = !this.question;
    $('listenScore').textContent = this.asked
      ? `${this.asked}問中 ${this.correct}問正解（${Math.round((100 * this.correct) / this.asked)}%）` : '';
    if (!byKey && open) $('answer').focus({ preventScroll: true });
    const isSet = s.listenKind in lessons.CHARSETS;
    $('kochBox').hidden = s.listenKind !== 'koch';
    $('groupBox').hidden = !isSet;
    $('listenSet').textContent = isSet ? `出る文字：${[...lessons.charset(s.listenKind, s.kochCount)].join(' ')}` : '';
  },
};

// ---------- 例文を打つ ----------
const send = {
  text: '',
  enter() { if (this.text) this.restart(); else this.next(); },

  next() {
    this.text = lessons.sentence(s.sendKind, store.custom, this.text);
    this.restart();
  },
  restart() {
    sound.stop();
    decoder.reset();
    this.pos = 0;
    this.misses = new Set();
    this.missCount = 0;
    this.startedAt = null;
    this.render(this.text ? '下線の文字から打ってください。' : '「自分で作った文を編集」から文を登録してください。');
  },
  onKey() { this.startedAt ??= performance.now(); },

  onChar(char) {
    if (this.pos >= this.text.length) return;
    const want = this.text[this.pos];
    const first = !this.misses.has(this.pos);
    if (char !== want) {
      if (first) store.record('send', want, false);
      this.misses.add(this.pos);
      this.missCount++;
      return this.render(char === UNKNOWN ? '読み取れない符号でした。もう一度打ってください。' : `「${char}」になりました。もう一度打ってください。`);
    }
    if (first) store.record('send', want, true);
    this.pos++;
    while (this.text[this.pos] === ' ') this.pos++; // 単語間は自動で進める
    if (this.pos < this.text.length) return this.render('');
    // 最後の文字の判定を待った無音は、かかった時間に含めない
    const ms = performance.now() - this.startedAt - gapThresholds(s.charWpm, s.effWpm).char;
    const total = this.text.replace(/ /g, '').length;
    const rate = Math.round((100 * (total - this.misses.size)) / total);
    const wpm = ((unitsOf(this.text) * 1.2) / (ms / 1000)).toFixed(1);
    this.render(`打ち終わりました。一度で打てた文字 ${rate}%、打ち間違い ${this.missCount}回、速度 ${wpm} WPM`);
    renderWeak();
  },

  render(message) {
    let i = 0;
    $('sentence').replaceChildren(...this.text.split(' ').map((word) => {
      const box = document.createElement('div'); // 単語の途中で改行しない
      for (const c of word) {
        const cls = i === this.pos ? 'cur' : i < this.pos ? 'ok' : '';
        const cell = el(`${cls} ${this.misses.has(i) ? 'bad' : ''}`, c);
        if (s.showCode) cell.append(codeMarks(CODE[c]));
        box.append(cell);
        i++;
      }
      i++; // 空白の分
      return box;
    }));
    $('sendHint').textContent = message;
    $('customBox').hidden = s.sendKind !== 'custom';
    for (const id of ['sendRetry', 'sendModel']) $(id).disabled = !this.text;
  },
};

// ---------- 自由に打つ ----------
const free = {
  text: '',
  enter() { this.render(); },
  onChar(char) { this.text += char; this.render(); },
  onWord() { if (this.text && !this.text.endsWith(' ')) { this.text += ' '; this.render(); } },
  onError() { this.text = this.text.trimEnd().replace(/\S+$/, ''); this.render(); },
  undo() { this.text = this.text.trimEnd().replace(/(<\w+>|.)$/u, ''); this.render(); },
  render() {
    $('freeText').textContent = this.text;
    $('freeText').scrollTop = $('freeText').scrollHeight;
  },
};

// ---------- 画面の切り替え ----------
const modes = { listen, send, free };
let mode = 'listen';
function show(name) {
  sound.stop();
  modes[mode].leave?.();
  decoder.reset();
  $('code').textContent = '';
  mode = name in modes ? name : 'listen';
  for (const key of Object.keys(modes)) $(key).hidden = key !== mode;
  for (const b of document.querySelectorAll('[data-mode]')) b.toggleAttribute('aria-current', b.dataset.mode === mode);
  history.replaceState(null, '', `#/${mode}`);
  modes[mode].enter();
  renderWeak();
}
for (const b of document.querySelectorAll('[data-mode]')) b.onclick = () => show(b.dataset.mode);

function renderWeak() {
  $('weakBox').hidden = mode === 'free';
  if (mode === 'free') return;
  const list = store.weakest(mode);
  $('weak').textContent = list.length
    ? list.map((x) => `${x.char} ${pretty(CODE[x.char])}（間違い ${Math.round(x.rate * 100)}%）`).join('　')
    : 'まだありません。間違えた文字がここに並びます。';
  $('weakClear').disabled = !list.length;
}
$('weakClear').onclick = () => { store.clearStats(mode); renderWeak(); };

// ---------- 設定 ----------
function renderInput() {
  for (const r of sources) r.checked = r.value === s.source;
  $('swap').checked = s.swap;
  $('keyer').value = s.keyer;
  const b = bindingsFor(s);
  const names = (side) => b[side].map(signalName).join('・');
  const auto = s.source === 'paddle' && !s.bindings.paddle;
  $('bindNote').textContent = `${auto ? '自動で判別　' : ''}左：${names('left')}　右：${names('right')}`;
  $('bindBox').hidden = s.source === 'mouse';
  $('unlearn').hidden = !s.bindings[s.source];
  for (const side of ['left', 'right']) {
    pads[side].querySelector('span').textContent = s.keyer === 'straight' ? '押した長さ' : elementOf(side) === '.' ? '短点 ・' : '長点 −';
  }
  const mouse = [...b.left, ...b.right].some((x) => x.startsWith('mouse:'));
  $('keyNote').textContent = mouse
    ? 'マウスの信号で打つときは、ポインターをこのパッドの上に置いてください。'
    : '画面のパッドを押しても打てます。';
}

function changed() {
  input.releaseAll();
  store.saveSettings();
  renderInput();
  renderPresets();
}

const sources = document.querySelectorAll('[name=source]');
for (const r of sources) {
  r.onchange = () => { s.source = r.value; changed(); };
}
$('swap').onchange = (e) => { input.releaseAll(); s.swap = e.target.checked; changed(); };
$('keyer').onchange = (e) => { input.releaseAll(); s.keyer = e.target.value; changed(); };

$('learn').onclick = async () => {
  // ボタンは無効にしない（無効なボタンの上ではマウスの信号が届かないため）
  if (input.learning) return;
  const source = s.source;
  const result = await input.learn((step, signal) => {
    $('bindNote').textContent = {
      left: '左のパドル（キー）を1回押してください。Esc で中止します。',
      right: `左は「${signal && signalName(signal)}」です。次に右を1回押してください。`,
      same: '左と同じ信号が届きました。右を押してください。何度も同じになるなら、Esc で中止して「縦振れ」を試してください。',
    }[step];
  });
  if (result) s.bindings[source] = result;
  changed();
};
$('unlearn').onclick = () => { delete s.bindings[s.source]; changed(); };

const sliders = ['tone', 'volume', 'charWpm', 'effWpm'];
function renderSliders() {
  for (const id of sliders) {
    $(id).value = s[id];
    $(id).parentElement.querySelector('output').textContent = `${s[id]} ${$(id).dataset.unit}`;
  }
}
for (const id of sliders) {
  $(id).oninput = () => {
    s[id] = Number($(id).value);
    // 全体の速度は文字の速度を超えられない。動かした方に合わせる
    if (id === 'charWpm') s.effWpm = Math.min(s.effWpm, s.charWpm);
    if (id === 'effWpm') s.charWpm = Math.max(s.charWpm, s.effWpm);
    renderSliders();
    sound.apply();
    store.saveSettings();
    renderPresets();
  };
}

// ---------- プリセット ----------
function renderPresets(message = '') {
  const { presets } = store;
  const match = store.matchingPreset();
  const chosen = match?.name ?? $('preset').value;
  $('preset').replaceChildren(...presets.map((p) => option(p.name, p.name)));
  if (presets.some((p) => p.name === chosen)) $('preset').value = chosen;
  $('presetPick').hidden = !presets.length;
  $('presetNote').textContent = message
    || (match ? `いまの設定は「${match.name}」と同じです。`
      : presets.length ? 'いまの設定は、どのプリセットとも違います。' : '下の「入力」と「出力」の設定に名前を付けて保存できます。');
  renderPresetSave();
}
function renderPresetSave() {
  const name = $('presetName').value.trim();
  $('presetSave').textContent = store.presets.some((p) => p.name === name) ? '上書き' : '保存';
}
$('presetName').oninput = renderPresetSave;
$('presetForm').onsubmit = (e) => {
  e.preventDefault();
  const name = $('presetName').value.trim();
  if (!name) return;
  store.savePreset(name);
  $('presetName').value = '';
  renderPresets(`「${name}」に保存しました。`);
  $('preset').value = name;
};
$('presetLoad').onclick = () => {
  const name = $('preset').value;
  input.releaseAll();
  store.loadPreset(name);
  renderSliders();
  renderInput();
  sound.apply();
  renderPresets(`「${name}」を呼び出しました。`);
  $('preset').value = name;
};
$('presetDelete').onclick = () => {
  const name = $('preset').value;
  if (!confirm(`プリセット「${name}」を削除しますか？`)) return;
  store.deletePreset(name);
  renderPresets(`「${name}」を削除しました。`);
};
$('testTone').onclick = () => play('CQ CQ');
$('unlock').onclick = () => sound.unlock().then(showUnlock);

// ---------- 聞き取りの操作 ----------
const option = (value, label) => Object.assign(document.createElement('option'), { value, textContent: label });
$('listenKind').append(
  ...Object.entries(lessons.CHARSETS).map(([k, v]) => option(k, v)),
  option('words', '英単語'), option('abbrOne', '略語・Q符号（1語）'),
  ...Object.entries(lessons.SENTENCES).filter(([k]) => k !== 'abbr').map(([k, v]) => option(k, v.label)),
);
for (const id of ['listenKind', 'answerBy']) {
  $(id).value = s[id];
  $(id).onchange = () => { s[id] = $(id).value; store.saveSettings(); sound.stop(); listen.toIdle(); };
}
for (const id of ['kochCount', 'groupLength']) {
  $(id).value = s[id];
  $(id).onchange = () => {
    const n = Math.round(Number($(id).value)) || Number($(id).min);
    $(id).value = s[id] = Math.min(Number($(id).max), Math.max(Number($(id).min), n));
    store.saveSettings();
    sound.stop();
    listen.toIdle();
  };
}
$('listenMain').onclick = () => listen.main();
$('replay').onclick = () => listen.listenAgain();
$('answerForm').onsubmit = (e) => { e.preventDefault(); listen.judge(); };
$('answerUndo').onclick = () => {
  listen.keyed = listen.keyed.replace(/(<\w+>|.)$/u, '');
  $('keyedAnswer').textContent = listen.keyed;
};

// ---------- 例文・自由入力の操作 ----------
$('sendKind').append(...Object.entries(lessons.SENTENCES).map(([k, v]) => option(k, v.label)));
$('sendKind').value = s.sendKind;
$('sendKind').onchange = (e) => { s.sendKind = e.target.value; store.saveSettings(); send.next(); };
$('showCode').checked = s.showCode;
$('showCode').onchange = (e) => { s.showCode = e.target.checked; store.saveSettings(); send.render(''); };
$('sendNext').onclick = () => send.next();
$('sendRetry').onclick = () => send.restart();
$('sendModel').onclick = () => play(send.text);
$('customText').value = store.custom.join('\n');
$('customSave').onclick = () => {
  const list = $('customText').value.split('\n').map(normalizeText).filter(Boolean);
  store.setCustom(list);
  $('customText').value = list.join('\n');
  $('customNote').textContent = `${list.length}文を保存しました（使えない文字は除きました）`;
  send.next();
};
$('freeUndo').onclick = () => free.undo();
$('freeClear').onclick = () => { free.text = ''; free.render(); };

renderSliders();
renderInput();
renderPresets();
showUnlock();
show(location.hash.replace(/^#\/?/, '')); // 「#send」だと、その欄まで画面が動いてしまうので「/」を挟む
