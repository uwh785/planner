import { useWindowDimensions } from 'react-native';

/** From this window width (a desktop window) screens spread into columns. */
export const WIDE_MIN_WIDTH = 1000;

export function useWideLayout(): boolean {
  return useWindowDimensions().width >= WIDE_MIN_WIDTH;
}
