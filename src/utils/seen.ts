import Storage from 'expo-sqlite/kv-store';

/** True once per install, for the welcome page. */
export function firstVisit(): boolean {
  if (Storage.getItemSync('welcomed')) return false;
  Storage.setItemSync('welcomed', '1');
  return true;
}

/** The last finished session the user has been congratulated on. Null before the app first asks. */
export const getCelebrated = () => Storage.getItemSync('celebrated');
export const setCelebrated = (id: string) => Storage.setItemSync('celebrated', id);
