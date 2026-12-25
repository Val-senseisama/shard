/**
 * The drawing data for achievement badges and rank marks.
 *
 * Keyed by achievement id, not by the `icon` the server sends: that field is an
 * emoji, which each phone maker draws differently and which push text still uses.
 */
import type { Ionicons } from '@expo/vector-icons';

export type Glyph = keyof typeof Ionicons.glyphMap;

/** Six rim facets clockwise from the top point, then the face, its lit half, and the glyph. */
export interface Stone {
  rim: [string, string, string, string, string, string];
  face: string;
  faceLit: string;
  glyph: string;
}

export const STONES = {
  common: { rim: ['#B4BCCB', '#8D97A9', '#515969', '#6A7386', '#A3ACBC', '#D7DCE5'], face: '#363D4B', faceLit: '#424A5A', glyph: '#EEF1F6' },
  rare: { rim: ['#6FB1FB', '#3F86E8', '#1B4A93', '#2560B8', '#5A9FF2', '#A9D2FF'], face: '#173A72', faceLit: '#1F4A8E', glyph: '#E6F1FF' },
  epic: { rim: ['#B794FB', '#8B5CF6', '#4F1DA3', '#6D28D9', '#A27BF9', '#DCC8FF'], face: '#35146F', faceLit: '#451C8D', glyph: '#F2EBFF' },
  legendary: { rim: ['#FBD566', '#E9AE2C', '#8A590C', '#B97C14', '#F3C247', '#FFF0B8'], face: '#5A3A08', faceLit: '#73490B', glyph: '#FFF3CC' },
  bronze: { rim: ['#DE9F6B', '#B97440', '#6B3C1B', '#8C5228', '#CC8953', '#F5CBA6'], face: '#47260F', faceLit: '#5A3116', glyph: '#FFE7D3' },
  lockedDark: { rim: ['#3A3A40', '#313136', '#222226', '#28282C', '#36363B', '#44444B'], face: '#18181B', faceLit: '#1F1F23', glyph: '#7C7B83' },
  lockedLight: { rim: ['#E3DFEE', '#D6D1E5', '#BDB7D1', '#C9C3DA', '#DDD8EA', '#EEEBF6'], face: '#F6F4FB', faceLit: '#FFFFFF', glyph: '#8F8AA0' },
} satisfies Record<string, Stone>;

export const GLYPHS: Record<string, Glyph> = {
  xp_100: 'footsteps',
  xp_500: 'star',
  xp_1000: 'trail-sign',
  xp_5000: 'ribbon',
  xp_10000: 'speedometer',
  xp_50000: 'flash',
  xp_100000: 'trophy',
  level_5: 'trending-up',
  level_10: 'arrow-up',
  level_25: 'shield',
  level_50: 'diamond',
  level_100: 'rocket',
  streak_3: 'flame',
  streak_7: 'calendar-clear',
  streak_14: 'barbell',
  streak_30: 'calendar-number',
  streak_60: 'infinite',
  streak_100: 'bonfire',
  streak_365: 'sunny',
  longest_streak_30: 'medal',
  friends_1: 'person-add',
  friends_5: 'people',
  friends_10: 'chatbubbles',
  friends_25: 'globe',
  collab_1: 'link',
  collab_5: 'extension-puzzle',
  shard_created_1: 'prism',
  shard_created_5: 'flag',
  shard_created_10: 'construct',
  shard_created_25: 'eye',
  shard_completed_1: 'checkmark-done',
  shard_completed_3: 'podium',
  shard_completed_10: 'school',
  shard_completed_25: 'planet',
  tasks_1: 'checkmark',
  tasks_10: 'list',
  tasks_50: 'cog',
  tasks_100: 'layers',
  tasks_500: 'hardware-chip',
  tasks_1000: 'cube',
  minigoals_1: 'map',
  minigoals_10: 'compass',
  minigoals_50: 'navigate',
};

/** For an achievement the server has and this build doesn't know yet. */
export const FALLBACK_GLYPH: Glyph = 'ribbon';

/** Pointy-top hexagon in a 100x100 box. */
const hex = (r: number) =>
  [0, 1, 2, 3, 4, 5].map((i) => {
    const a = ((-90 + 60 * i) * Math.PI) / 180;
    return [50 + r * Math.cos(a), 50 + r * Math.sin(a)];
  });
const path = (pts: number[][]) => pts.map((p) => p.map((n) => n.toFixed(2)).join(',')).join(' ');
const outer = hex(49);
const inner = hex(37);

export const RIM = outer.map((p, i) => {
  const j = (i + 1) % 6;
  return path([p, outer[j], inner[j], inner[i]]);
});
export const FACE = path(inner);
/** The half of the face the light falls on. */
export const FACE_LIT = path([inner[0], inner[1], inner[4], inner[5]]);
