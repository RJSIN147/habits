import type { StatusBarStyle } from 'expo-status-bar';

/** Which page currently decides the color of the clock and battery icons. */
let holder: { style: StatusBarStyle } | null = null;
const listeners = new Set<() => void>();
const change = (next: typeof holder) => {
  holder = next;
  listeners.forEach((l) => l());
};

/** Takes over the status bar until the returned function runs. A page that took over later is left alone. */
export function holdStatusBar(style: StatusBarStyle) {
  const mine = { style };
  change(mine);
  return () => {
    if (holder === mine) change(null);
  };
}

export const statusBarStyle = () => holder?.style ?? 'auto';
export function subscribeStatusBar(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
