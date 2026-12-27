import { router } from 'expo-router';
import { ScrollView, StyleSheet } from 'react-native';

import { blocker } from '../../modules/habits-blocker/src/HabitsBlockerModule';
import { Dialog } from '@/components/dialog';
import { Icon, type IconName } from '@/components/icon';
import { Card, Row } from '@/components/ui';
import { Space } from '@/constants/theme';
import { useBlocker } from '@/hooks/use-blocker';
import { useTheme } from '@/hooks/use-theme';
import { exportData } from '@/utils/export';

export function Settings() {
  const { account, ready } = useBlocker();
  const addWidget = () =>
    blocker.addWidget().then((shown) => {
      if (!shown) {
        Dialog.alert('Add it from your home screen', 'Hold an empty spot on your home screen, tap Widgets, then find Habits.', undefined, 'ready');
      }
    });
  const save = () =>
    exportData().catch((e) => Dialog.alert('Could not export', e instanceof Error ? e.message : String(e), undefined, 'sad'));
  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Card>
        <Item icon="flag" title="Goal and reminders" detail="Daily goal, streak and nudges" onPress={() => router.push('/goal')} />
        <Item icon="shield" title="Blocking permissions" detail={ready ? 'All set' : 'Needs your attention'} onPress={() => router.push('/setup')} />
        <Item
          icon="person"
          title="Account"
          detail={account ? 'Username, privacy and sign out' : 'Sign in on the Friends tab'}
          onPress={() => router.push(account ? '/account' : '/friends')}
        />
      </Card>
      <Card>
        <Item icon="widgets" title="Add home screen widget" detail="Your streak or timer at a glance" onPress={addWidget} />
        <Item icon="download" title="Export my data" detail="Sessions and screen time as a file" onPress={save} />
      </Card>
    </ScrollView>
  );
}

function Item({ icon, title, detail, onPress }: { icon: IconName; title: string; detail: string; onPress: () => void }) {
  const theme = useTheme();
  return <Row title={title} detail={detail} onPress={onPress} right={<Icon name={icon} color={theme.accent} />} />;
}

const styles = StyleSheet.create({ page: { padding: Space.md, gap: Space.md } });
