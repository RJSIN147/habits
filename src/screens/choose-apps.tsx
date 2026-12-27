import { router } from 'expo-router';

import { AppPicker } from '@/components/app-picker';
import { useSelection } from '@/hooks/use-blocker';
import { setSelection } from '@/utils/selection';

export function ChooseApps() {
  return <AppPicker value={useSelection()} onChange={setSelection} onDone={() => router.back()} />;
}
