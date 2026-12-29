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

// プリセット：入力と出力の設定だけを名前付きで控える（出題の設定は含めない）
const PRESET_KEYS = ['source', 'swap', 'keyer', 'tone', 'volume', 'charWpm', 'effWpm'];
export let presets = load('cw.presets', []); // [{name, values}]
export function currentPresetValues() {
  const values = Object.fromEntries(PRESET_KEYS.map((k) => [k, settings[k]]));
  const { paddle = null, keyboard = null } = settings.bindings;
  return structuredClone({ ...values, bindings: { paddle, keyboard } });
}
export const matchingPreset = () => {
  const now = JSON.stringify(currentPresetValues());
  return presets.find((p) => JSON.stringify(p.values) === now);
};
export function savePreset(name) {
  const preset = { name, values: currentPresetValues() };
  const i = presets.findIndex((p) => p.name === name);
  presets = i < 0 ? [...presets, preset] : presets.with(i, preset);
  save('cw.presets', presets);
}
export function loadPreset(name) {
  const preset = presets.find((p) => p.name === name);
  if (!preset) return;
  Object.assign(settings, structuredClone(preset.values));
  saveSettings();
}
export function deletePreset(name) {
  presets = presets.filter((p) => p.name !== name);
  save('cw.presets', presets);
}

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
