const KEY = 'nightfold.settings';

export interface Settings {
  muted: boolean;
  shake: boolean;
}
export function loadSettings(): Settings {
  const base: Settings = { muted: false, shake: !matchMedia('(prefers-reduced-motion: reduce)').matches };
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Settings>;
    return {
      muted: typeof v.muted === 'boolean' ? v.muted : base.muted,
      shake: typeof v.shake === 'boolean' ? v.shake : base.shake,
    };
  } catch {
    return base;
  }
}
export function saveSettings(s: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // 저장이 막힌 브라우저에서는 이번 실행 동안만 유지한다.
  }
}
