// 符号表・速度の計算・答え合わせ。画面にも音にも依存しない（test/ で検証する）。

export const CODE = {
  A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', F: '..-.', G: '--.', H: '....', I: '..',
  J: '.---', K: '-.-', L: '.-..', M: '--', N: '-.', O: '---', P: '.--.', Q: '--.-', R: '.-.',
  S: '...', T: '-', U: '..-', V: '...-', W: '.--', X: '-..-', Y: '-.--', Z: '--..',
  0: '-----', 1: '.----', 2: '..---', 3: '...--', 4: '....-', 5: '.....', 6: '-....',
  7: '--...', 8: '---..', 9: '----.',
  '.': '.-.-.-', ',': '--..--', '?': '..--..', '/': '-..-.', '=': '-...-', '+': '.-.-.',
  '-': '-....-', ':': '---...', "'": '.----.', '"': '.-..-.', '(': '-.--.', ')': '-.--.-',
  '@': '.--.-.', '!': '-.-.--',
};
const DECODE = Object.fromEntries(Object.entries(CODE).map(([c, m]) => [m, c]));
DECODE['...-.-'] = '<SK>';
DECODE['.-...'] = '<AS>';

export const ERROR_CODE = /^\.{8,}$/; // 訂正符号（短点8つ以上）
export const UNKNOWN = '□';

export const decode = (code) => DECODE[code] ?? UNKNOWN;

/** 練習に使える文字だけに整える（全角は半角に、小文字は大文字に、空白は1つに） */
export function normalizeText(text) {
  return [...text.normalize('NFKC').toUpperCase()]
    .map((c) => (/\s/.test(c) ? ' ' : c in CODE ? c : /[‘’]/.test(c) ? "'" : ''))
    .join('').replace(/ +/g, ' ').trim();
}

/** 短点1つの長さ（ミリ秒）。PARIS 基準 */
export const ditMs = (wpm) => 1200 / wpm;

/**
 * 文字間・単語間に使う「1単位」の長さ（ミリ秒）。
 * Farnsworth：文字そのものは charWpm、すき間を広げて全体を effWpm にする（ARRL の式）。
 */
export function gapUnitMs(charWpm, effWpm) {
  const s = Math.min(charWpm, effWpm);
  return ((60 * charWpm - 37.2 * s) / (s * charWpm) / 19) * 1000;
}

/** 自分で打つときの区切りの判定。無音がこの長さを超えたら文字／単語の終わり */
export function gapThresholds(charWpm, effWpm) {
  const gap = gapUnitMs(charWpm, effWpm);
  return { char: (ditMs(charWpm) + 3 * gap) / 2, word: 5 * gap };
}

/** 文を、音を鳴らす区間 [{start, dur}]（ミリ秒）と全体の長さにする */
export function timeline(text, charWpm, effWpm) {
  const dit = ditMs(charWpm);
  const gap = gapUnitMs(charWpm, effWpm);
  const marks = [];
  let t = 0;
  let end = 0;
  for (const word of normalizeText(text).split(' ').filter(Boolean)) {
    if (marks.length) t = end + 7 * gap;
    for (const ch of word) {
      for (const el of CODE[ch]) {
        const dur = el === '.' ? dit : 3 * dit;
        marks.push({ start: t, dur });
        end = t + dur;
        t = end + dit;
      }
      t = end + 3 * gap;
    }
  }
  return { marks, total: end };
}

/** 文を送るのにかかる単位数（PARIS＋単語間＝50）。末尾の空きは含めない */
export const unitsOf = (text) => timeline(text, 1200, 1200).total;

/**
 * 答え合わせ。1文字抜けただけで残りが全部不正解にならないよう、並びを合わせて比べる。
 * 戻り値：[{type: 'ok'|'sub'|'miss'|'extra', want, got}]
 */
export function compare(expected, actual) {
  const a = [...expected.replace(/ /g, '')];
  const b = [...actual.replace(/ /g, '')];
  const d = Array.from({ length: a.length + 1 }, (_, i) =>
    Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1), d[i - 1][j] + 1, d[i][j - 1] + 1);
    }
  }
  const out = [];
  let i = a.length;
  let j = b.length;
  while (i || j) {
    const same = i && j && a[i - 1] === b[j - 1];
    if (i && j && d[i][j] === d[i - 1][j - 1] + (same ? 0 : 1)) {
      i--; j--;
      out.push({ type: same ? 'ok' : 'sub', want: a[i], got: b[j] });
    } else if (i && d[i][j] === d[i - 1][j] + 1) {
      i--;
      out.push({ type: 'miss', want: a[i], got: '' });
    } else {
      j--;
      out.push({ type: 'extra', want: '', got: b[j] });
    }
  }
  return out.reverse();
}
