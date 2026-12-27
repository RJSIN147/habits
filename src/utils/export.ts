import { File, Paths } from 'expo-file-system';
import { shareAsync } from 'expo-sharing';

import { getBlockerState, getDays, getSessionHistory } from '../../modules/habits-blocker/src/HabitsBlockerModule';
import { sessionsOf } from '@/utils/sync';

/** Saves everything on this phone for the current account as JSON and opens the share sheet. */
export async function exportData() {
  const { account, schedules, limits, goalMinutes, goalExcluded, nudgeMinutes, reminders } = getBlockerState();
  const data = {
    exportedAt: new Date().toISOString(),
    sessions: sessionsOf(getSessionHistory(), account),
    days: await getDays(),
    schedules,
    // Icons are only addresses of files on this phone.
    limits: limits.map(({ icon, ...limit }) => limit),
    settings: { goalMinutes, goalExcluded, nudgeMinutes, reminders },
  };
  const file = new File(Paths.cache, 'habits-data.json');
  if (file.exists) file.delete();
  file.create();
  await file.write(JSON.stringify(data, null, 2));
  await shareAsync(file.uri, { mimeType: 'application/json', dialogTitle: 'Export Habits data' });
}
