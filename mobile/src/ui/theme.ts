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

/** The only text sizes used in the app, so that every screen matches. All grow with the main one. */
const SIZES = {
  title: { size: 22, line: 28, weight: '600' },
  heading: { size: 19, line: 25, weight: '600' },
  body: { size: 13, line: 19, weight: undefined },
  secondary: { size: 11, line: 16, weight: undefined },
  small: { size: 10, line: 14, weight: undefined },
} as const;

export type Kind = keyof typeof SIZES;

export const textOf = (kind: Kind, main: number) => {
  const { size, line, weight } = SIZES[kind];
  return { fontSize: (size * main) / 13, lineHeight: (line * main) / 13, fontWeight: weight };
};

/** The size of the main text. */
export const TextContext = createContext(13);
export const useText = (kind: Kind) => textOf(kind, useContext(TextContext));

export const CARD_RADIUS = 16;
