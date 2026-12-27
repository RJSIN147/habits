import Storage from 'expo-sqlite/kv-store';

import type { BlockMode } from '../../modules/habits-blocker/src/HabitsBlocker.types';

export type Selection = { mode: BlockMode; packages: string[] };

const KEY = 'focus-selection';
const listeners = new Set<() => void>();
let current: Selection | null = null;

export function getSelection(): Selection {
  if (!current) {
    const saved = Storage.getItemSync(KEY);
    current = saved ? (JSON.parse(saved) as Selection) : { mode: 'chosen', packages: [] };
  }
  return current;
}

export function setSelection(next: Selection) {
  current = next;
  Storage.setItemSync(KEY, JSON.stringify(next));
  listeners.forEach((l) => l());
}

export function subscribeSelection(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
