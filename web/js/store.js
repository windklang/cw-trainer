// 設定・成績・自作の文。このブラウザの中（localStorage）にだけ保存する。
const load = (key, fallback) => {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
};
const save = (key, value) => {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* 保存できなくても練習は続ける */ }
};

export const settings = {
  source: 'paddle', bindings: {}, swap: false, keyer: 'A',
  tone: 600, volume: 60, charWpm: 18, effWpm: 10,
  listenKind: 'koch', kochCount: 5, groupLength: 1, answerBy: 'type',
  sendKind: 'basic', showCode: true,
  ...load('cw.settings', {}),
};
export const saveSettings = () => save('cw.settings', settings);

export let custom = load('cw.custom', []);
export function setCustom(list) { custom = list; save('cw.custom', list); }

// 文字ごとの成績：直近の正誤を最大20回分（'1'＝正解、'0'＝間違い）
const stats = { listen: {}, send: {}, ...load('cw.stats', {}) };
export function record(kind, char, ok) {
  stats[kind][char] = ((stats[kind][char] ?? '') + (ok ? '1' : '0')).slice(-20);
  save('cw.stats', stats);
}
export function missRate(kind, char) {
  const s = stats[kind][char];
  return s ? [...s].filter((x) => x === '0').length / s.length : 0;
}
export const weakest = (kind, n = 8) => Object.keys(stats[kind])
  .map((char) => ({ char, rate: missRate(kind, char), tries: stats[kind][char].length }))
  .filter((x) => x.rate > 0)
  .sort((a, b) => b.rate - a.rate || b.tries - a.tries).slice(0, n);
export function clearStats(kind) { stats[kind] = {}; save('cw.stats', stats); }
