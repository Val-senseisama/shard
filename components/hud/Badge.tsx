import React from 'react';
import { View } from 'react-native';
import Svg, { Polygon } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { Num } from './index';
import { FACE, FACE_LIT, FALLBACK_GLYPH, GLYPHS, RIM, STONES, type Stone } from './badgeArt';

/** A cut stone with something set in it. */
const Gem = ({ stone, size, children }: { stone: Stone; size: number; children: React.ReactNode }) => (
  <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
    <Svg width={size} height={size} viewBox="0 0 100 100" style={{ position: 'absolute' }}>
      {RIM.map((points, i) => (
        // The hairline stroke closes the seams between neighbouring facets.
        <Polygon key={i} points={points} fill={stone.rim[i]} stroke={stone.rim[i]} strokeWidth={0.6} />
      ))}
      <Polygon points={FACE} fill={stone.face} />
      <Polygon points={FACE_LIT} fill={stone.faceLit} />
    </Svg>
    {children}
  </View>
);

/** An achievement. The stone says how rare it is; dark stone means not earned yet. */
export const AchievementBadge = ({
  id,
  rarity = 'common',
  earned = true,
  size = 48,
  isDark = true,
}: {
  id: string;
  rarity?: string;
  earned?: boolean;
  size?: number;
  isDark?: boolean;
}) => {
  const stone: Stone = !earned
    ? isDark
      ? STONES.lockedDark
      : STONES.lockedLight
    : ((STONES as Record<string, Stone>)[rarity] ?? STONES.common);
  return (
    <Gem stone={stone} size={size}>
      <Ionicons name={GLYPHS[id] ?? FALLBACK_GLYPH} size={Math.round(size * 0.42)} color={stone.glyph} />
    </Gem>
  );
};

/** First, second and third place: gold, steel, bronze. */
export const RankMark = ({ rank, size = 22 }: { rank: 1 | 2 | 3; size?: number }) => {
  const stone = [STONES.legendary, STONES.common, STONES.bronze][rank - 1];
  return (
    <Gem stone={stone} size={size}>
      <Num size={Math.round(size * 0.46)} color={stone.glyph}>
        {rank}
      </Num>
    </Gem>
  );
};
