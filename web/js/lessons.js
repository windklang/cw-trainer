// 教材。すべて同梱で、外部の API は使わない。
import { CODE } from './morse.js';

export const KOCH = 'KMURESNAPTLWI.JZ=FOY,VG5/Q92H38B?47C1D60X';
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const DIGITS = '0123456789';

export const CHARSETS = {
  koch: 'コッホ法の順（文字数を選ぶ）',
  letters: '英字 A–Z',
  digits: '数字 0–9',
  alnum: '英字と数字',
  symbols: '記号',
  all: 'すべて',
};
export function charset(kind, kochCount = 5) {
  switch (kind) {
    case 'koch': return KOCH.slice(0, kochCount);
    case 'letters': return LETTERS;
    case 'digits': return DIGITS;
    case 'alnum': return LETTERS + DIGITS;
    case 'symbols': return Object.keys(CODE).filter((c) => !(LETTERS + DIGITS).includes(c)).join('');
    default: return Object.keys(CODE).join('');
  }
}

export const WORDS = `THE AND YOU FOR ARE NOT BUT HAVE WITH THIS THAT FROM THEY WILL WHAT WHEN YOUR SAID
EACH TIME WATER WORLD NIGHT RADIO RIVER LIGHT SOUND STATION SIGNAL ANTENNA POWER MOUNTAIN SUMMER WINTER
MORNING EVENING COFFEE TRAIN GARDEN WINDOW LETTER MUSIC PAPER BRIDGE ISLAND HARBOR FRIEND TRAVEL QUICK
SILVER YELLOW ORANGE JACKET ZERO EXPERT QUIET PUZZLE KEYER PADDLE MESSAGE BATTERY WEATHER TOKYO`.split(/\s+/);

export const ABBREVIATIONS = `CQ DE K AR BT TU 73 88 FB OM YL GM GA GE GN HW CPY R RST 599 5NN UR ES PSE AGN
NAME QTH WX TEMP RIG ANT PWR HR VY TNX FER QSO SOLID DX TEST NIL ABT BK CUL HPE MNI SRI
QRL? QRM QRN QRO QRP QRS QRT QRV QRX QRZ? QSB QSL QSO QSY QTH?`.split(/\s+/);

export const SENTENCES = {
  basic: { label: 'やさしい短文', items: [
    'I SEE A SHIP', 'THE TEA IS HOT', 'IT IS TEN AM', 'SEND ME A NOTE', 'WE MET AT NOON',
    'THE TRAIN IS LATE', 'OPEN THE WINDOW', 'I LIKE GREEN TEA', 'THE SKY IS CLEAR TONIGHT',
    'PLEASE CALL ME AGAIN', 'WE WALKED ALONG THE RIVER', 'THE COFFEE SMELLS GOOD',
  ] },
  pangram: { label: '全部の英字を使う文', items: [
    'THE QUICK BROWN FOX JUMPS OVER THE LAZY DOG',
    'PACK MY BOX WITH FIVE DOZEN LIQUOR JUGS',
    'HOW VEXINGLY QUICK DAFT ZEBRAS JUMP',
    'SPHINX OF BLACK QUARTZ, JUDGE MY VOW',
    'THE FIVE BOXING WIZARDS JUMP QUICKLY',
  ] },
  qso: { label: '交信の文（QSO）', items: [
    'CQ CQ CQ DE JA1ABC JA1ABC K',
    'JA1ABC DE JH2XYZ JH2XYZ K',
    'GM OM TNX FER CALL = UR RST 599 599 = QTH TOKYO TOKYO = HW? K',
    'R R GM DR OM = UR RST 579 579 = NAME KEN KEN = QTH NAGOYA K',
    'RIG 50W ES ANT DIPOLE = WX FINE TEMP 22C = HW CPY? K',
    'FB OM TNX FER NICE QSO = HPE CUAGN = 73 TU E E',
    'QRL? QRL? DE JA1ABC K',
    'QRZ? DE JA1ABC K',
  ] },
  numbers: { label: '数字と記号', items: [
    'TEL 03-1234-5678', 'MEET AT 10:45', 'RST 599 QSB 579', '7.025 MHZ', '14/05/2026', 'IS IT 3, 6 OR 9?',
  ] },
  abbr: { label: '略語・Q符号', items: null },
  call: { label: 'コールサイン', items: null },
  custom: { label: '自分で作った文', items: null },
};

const pick = (list, rnd) => list[Math.floor(rnd() * list.length)];

/** 間違いの多い文字ほど出やすくする（最大4倍） */
export function weightedChar(set, missRate, rnd = Math.random) {
  const chars = [...set];
  const weights = chars.map((c) => 1 + 3 * missRate(c));
  let r = rnd() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < chars.length; i++) {
    r -= weights[i];
    if (r < 0) return chars[i];
  }
  return chars.at(-1);
}

export function callsign(rnd = Math.random) {
  const letters = (n) => Array.from({ length: n }, () => pick(LETTERS, rnd)).join('');
  return pick(['JA', 'JH', 'JR', 'JE', '7K', 'W', 'K', 'G', 'DL', 'VK', 'F'], rnd)
    + pick(DIGITS, rnd) + letters(rnd() < 0.3 ? 2 : 3);
}

/** 直前と違うものを選ぶ */
export function pickOther(list, previous, rnd = Math.random) {
  const rest = list.filter((x) => x !== previous);
  return pick(rest.length ? rest : list, rnd);
}

export function sentence(kind, custom, previous, rnd = Math.random) {
  if (kind === 'call') return callsign(rnd);
  if (kind === 'abbr') return Array.from({ length: 5 }, () => pick(ABBREVIATIONS, rnd)).join(' ');
  if (kind === 'custom') return custom.length ? pickOther(custom, previous, rnd) : '';
  return pickOther(SENTENCES[kind].items, previous, rnd);
}
