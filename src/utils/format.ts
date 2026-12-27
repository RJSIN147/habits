const pad = (n: number) => String(n).padStart(2, '0');

/** 3_725_000 -> "1:02:05" */
export function countdown(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

/** 5_400_000 -> "1h 30m" */
export function duration(ms: number): string {
  const minutes = Math.round(ms / 60_000);
  if (minutes < 1) return ms > 0 ? 'under 1m' : '0m';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}m`;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

/** 570 -> "9:30 AM" or "09:30", following the phone's language settings. */
export function clock(minuteOfDay: number): string {
  const date = new Date(2026, 0, 1, Math.floor(minuteOfDay / 60), minuteOfDay % 60);
  return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

const NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** Days are 1 (Sunday) to 7 (Saturday). */
export function dayList(days: number[]): string {
  const key = [...days].sort((a, b) => a - b).join('');
  if (key === '1234567') return 'Every day';
  if (key === '23456') return 'Weekdays';
  if (key === '17') return 'Weekends';
  return [...days].sort((a, b) => a - b).map((d) => NAMES[d - 1]).join(', ');
}

export const NO_XP = 'This will not earn XP. To earn it, pause at least one app you used for an hour or more in the past week.';
