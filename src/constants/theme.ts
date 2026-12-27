export const INK = '#1B1440';

export const Colors = {
  light: {
    background: '#F3F2FC',
    surface: '#FFFFFF',
    surfaceStrong: '#E6E4F7',
    text: INK,
    textMuted: '#5F5985',
    accent: '#3A4BF0',
    onAccent: '#FFFFFF',
    highlight: '#FFCB2E',
    onHighlight: INK,
    danger: '#C22A21',
  },
  dark: {
    background: '#120D2E',
    surface: '#1F1845',
    surfaceStrong: '#352C69',
    text: '#FFFFFF',
    textMuted: '#BDB7E0',
    accent: '#FFCB2E',
    onAccent: INK,
    highlight: '#FFCB2E',
    onHighlight: INK,
    danger: '#FF9A90',
  },
} as const;

export type Theme = { [K in keyof typeof Colors.light]: string };

/** The bright page colors. They stay the same in dark mode. `soft` is for shapes on top of `fill`. */
export const Brights = {
  sun: { fill: '#FFCB2E', soft: '#FFD95E', ink: INK, bar: 'dark' },
  blue: { fill: '#3A4BF0', soft: '#5564F6', ink: '#FFFFFF', bar: 'light' },
  mint: { fill: '#19C99A', soft: '#48D8B2', ink: INK, bar: 'dark' },
  orange: { fill: '#FF8A3D', soft: '#FFA367', ink: INK, bar: 'dark' },
  sky: { fill: '#8FB4FF', soft: '#ABC7FF', ink: INK, bar: 'dark' },
} as const;

export type Bright = keyof typeof Brights;

export const Space = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 } as const;
export const Radius = { md: 18, lg: 28, full: 999 } as const;
export const FONT = 'Rubik';
