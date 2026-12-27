export const Colors = {
  light: {
    background: '#F5F0E3',
    surface: '#FFFCF4',
    surfaceStrong: '#E6E4D3',
    text: '#12261F',
    textMuted: '#56675E',
    accent: '#1F5A46',
    onAccent: '#FFFCF4',
    highlight: '#FFB169',
    onHighlight: '#12261F',
    danger: '#A63A24',
  },
  dark: {
    background: '#12261F',
    surface: '#1B342B',
    surfaceStrong: '#294A3E',
    text: '#F5F0E3',
    textMuted: '#A9B8AF',
    accent: '#FFB169',
    onAccent: '#12261F',
    highlight: '#FFB169',
    onHighlight: '#12261F',
    danger: '#FF9C82',
  },
} as const;

export type Theme = { [K in keyof typeof Colors.light]: string };

export const Space = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 } as const;
export const Radius = { md: 18, lg: 26, full: 999 } as const;
