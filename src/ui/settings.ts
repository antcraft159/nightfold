const KEY = 'nightfold.settings';

export interface Settings {
  muted: boolean;
  shake: boolean;
  /** 장식과 해상도를 줄인 가벼운 화면 */
  light: boolean;
}
export function loadSettings(): Settings {
  const base: Settings = { muted: false, shake: !matchMedia('(prefers-reduced-motion: reduce)').matches, light: false };
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Settings>;
    return {
      muted: typeof v.muted === 'boolean' ? v.muted : base.muted,
      shake: typeof v.shake === 'boolean' ? v.shake : base.shake,
      light: typeof v.light === 'boolean' ? v.light : base.light,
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
