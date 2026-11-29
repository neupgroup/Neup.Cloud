export const Colors = {
  light: {
    text: '#f4f7fb', background: '#090d16', tint: '#4b9bff', icon: '#8f9bad',
  },
  dark: {
    text: '#f4f7fb', background: '#090d16', tint: '#4b9bff', icon: '#8f9bad',
  },
} as const;

export type ThemeColor = keyof typeof Colors.light;

export const colors = {
  background: '#090d16',
  surface: '#101722',
  iconSurface: '#17263a',
  border: '#253143',
  foreground: '#f4f7fb',
  muted: '#8f9bad',
  accent: '#4b9bff',
  success: '#35c98a',
};

export const spacing = { sm: 8, md: 16, lg: 22 };
