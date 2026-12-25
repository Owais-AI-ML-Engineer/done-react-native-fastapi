import { createContext, useContext } from 'react';

import type { Category } from '../logic/tasks.ts';

export type Theme = 'DARK' | 'LIGHT' | 'SYSTEM';

const dark = {
  primary: '#FFFFFF',
  onPrimary: '#000000',
  good: '#7CC8A0', // Progress and "valid"
  background: '#181818',
  onSurface: '#ECECEC',
  secondary: '#B4B4B4', // Secondary text
  card: '#252525',
  raised: '#303030', // Menus, dialogs and the input bar
  track: '#424242',
  outline: '#8E8E8E',
  line: '#3D3D3D',
  error: '#FF8583',
  inverse: '#ECECEC',
  onInverse: '#212121',
  ripple: '#FFFFFF1A',
  disabled: '#ECECEC1F',
  onDisabled: '#ECECEC61',
};

export type Colors = typeof dark;

const light: Colors = {
  primary: '#0D0D0D',
  onPrimary: '#FFFFFF',
  good: '#1F8A5B',
  background: '#FFFFFF',
  onSurface: '#0D0D0D',
  secondary: '#5D5D5D',
  card: '#F4F4F4',
  raised: '#EBEBEB',
  track: '#DEDEDE',
  outline: '#8E8E8E',
  line: '#D9D9D9',
  error: '#C62828',
  inverse: '#212121',
  onInverse: '#ECECEC',
  ripple: '#0D0D0D1A',
  disabled: '#0D0D0D1F',
  onDisabled: '#0D0D0D61',
};

export const COLORS = { dark, light };
export const ColorsContext = createContext<Colors>(dark);
export const useColors = () => useContext(ColorsContext);

export const CATEGORY_COLOR: Record<Category, string> = {
  IMPORTANT_URGENT: '#EF6A6A',
  NOT_IMPORTANT_URGENT: '#E9B44C',
  IMPORTANT_NOT_URGENT: '#5AA9E6',
  NOT_IMPORTANT_NOT_URGENT: '#8E8E8E',
};

/** The only text sizes used in the app, so that every screen matches. */
export const TEXT = {
  heading: { fontSize: 20, lineHeight: 26, fontWeight: '600' },
  body: { fontSize: 14, lineHeight: 20 },
  secondary: { fontSize: 12, lineHeight: 18 },
  small: { fontSize: 11, lineHeight: 16 },
} as const;

export const CARD_RADIUS = 16;
