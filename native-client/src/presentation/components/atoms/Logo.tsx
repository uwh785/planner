import React from 'react';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

/** The Planner mark (web/static/logo.svg, without its grid and shadow). */
export function Logo({ size = 56 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 512 512" accessible={false}>
      <Defs>
        <LinearGradient id="logoBg" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#45a8ff" />
          <Stop offset="0.55" stopColor="#0a84ff" />
          <Stop offset="1" stopColor="#0050b8" />
        </LinearGradient>
      </Defs>
      <Rect width={512} height={512} rx={115} fill="url(#logoBg)" />
      <Path
        fill="#ffffff"
        d="M128 148 a32 32 0 0 1 32 -32 H278 a106 106 0 0 1 0 212 H192 V396 a32 32 0 0 1 -64 0 Z"
      />
      <Path
        d="M224 222 L258 256 L324 186"
        fill="none"
        stroke="#0a6bde"
        strokeWidth={32}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}
