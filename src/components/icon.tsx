import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import bold from 'expo-symbols/androidWeights/bold';

export type IconName = NonNullable<Extract<SymbolViewProps['name'], object>['android']>;

export function Icon({ name, color, size = 24 }: { name: IconName; color: string; size?: number }) {
  return (
    <SymbolView
      name={{ android: name, web: name }}
      weight={{ ios: 'bold', android: bold }}
      tintColor={color}
      size={size}
      style={{ width: size, height: size }}
    />
  );
}
