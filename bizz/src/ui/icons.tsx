import type { FunctionComponent } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Svg, { G, Path, Polygon, Rect } from 'react-native-svg';

import { colors } from '@/theme/theme';

/**
 * Bizz icon set. Drawn for the app on a 24 grid: 2 px stroke, sharp joins, no curves, and the same
 * clipped corner as the logo. Each icon keeps the name and props of the generic icon it replaced
 * (color, size, strokeWidth, fill), so screens only change their import.
 */
export interface IconProps {
  color?: string;
  size?: number;
  strokeWidth?: number;
  /** Fills closed shapes (liked heart, saved bookmark). */
  fill?: string;
  style?: StyleProp<ViewStyle>;
}

export type Icon = FunctionComponent<IconProps>;

/** Path data on a 24 x 24 grid. Several sub-paths per icon are separated by a space before `M`. */
export const ICON_PATHS = {
  Search: 'M4 4H12L16 8V16H4Z M16 16L21 21',
  SearchX: 'M4 4H12L16 8V16H4Z M16 16L21 21 M7 7.5L12 12.5 M12 7.5L7 12.5',
  Plus: 'M12 4V20 M4 12H20',
  MessageCircle: 'M3 4H16L21 9V17H10L5 21V17H3Z',
  User: 'M10 3H14L16 5V9L14 11H10L8 9V5Z M4 21V17L7 14H17L20 17V21',
  Heart: 'M12 21L3 12V7L7 3H9L12 6L15 3H17L21 7V12Z',
  Bookmark: 'M6 3H15L18 6V21L12 16L6 21Z',
  Share2: 'M4 13V20H20V13 M7 9L12 4L17 9 M12 4V15',
  MapPin: 'M12 22L5 13V6L8 3H16L19 6V13Z M10 8H14V12H10Z',
  LocateFixed: 'M12 2V6 M12 18V22 M2 12H6 M18 12H22 M8 8H14L16 10V16H8Z',
  Bell: 'M6 17V9L9 5H15L18 9V17 M4 17H20 M10 20H14',
  BellPlus: 'M5 18V10L8 6H12 M17 12V18 M3 18H19 M9 21H13 M18 3V9 M15 6H21',
  SlidersHorizontal: 'M4 7H10 M14 7H20 M4 17H8 M12 17H20 M10 5H14V9H10Z M8 15H12V19H8Z',
  ArrowRight: 'M4 12H19 M13 6L19 12L13 18',
  ChevronRight: 'M9 5L16 12L9 19',
  ChevronLeft: 'M15 5L8 12L15 19',
  ChevronDown: 'M5 9L12 16L19 9',
  X: 'M5 5L19 19 M19 5L5 19',
  Check: 'M4 12L10 18L20 6',
  CircleCheck: 'M4 4H16L20 8V20H4Z M8 12L11 15L16 9',
  BadgeCheck: 'M12 2L15 4H19V8L21 12L19 16V20H15L12 22L9 20H5V16L3 12L5 8V4H9Z M8.5 12L11 14.5L15.5 9.5',
  ShieldCheck: 'M12 3L20 6V13L12 21L4 13V6Z M8.5 11.5L11 14L15.5 9',
  Ban: 'M4 4H16L20 8V20H4Z M7 17L17 7',
  Flag: 'M5 3V21 M5 4H19L16 8L19 12H5',
  Store: 'M4 10V20H20V10 M3 10L5 4H19L21 10Z M10 20V14H14V20',
  Trash2: 'M4 7H20 M9 7V4H15V7 M6 7L7 21H17L18 7 M10 11V17 M14 11V17',
  Pencil: 'M4 20L5 15L16 4L20 8L9 19Z M14 6L18 10',
  Camera: 'M3 7H7L9 4H15L17 7H21V20H3Z M9 11H15V16H9Z',
  Images: 'M7 4H18L21 7V17H7Z M3 8V21H17 M7 14L11 11L14 13L17 10L21 13',
  FileText: 'M6 3H14L18 7V21H6Z M9 11H15 M9 15H15',
  Eye: 'M2 12L7 7H17L22 12L17 17H7Z M10 10H14V14H10Z',
  Clock: 'M4 4H16L20 8V20H4Z M12 8V13H16',
  Repeat: 'M4 11V7H18 M15 4L18 7L15 10 M20 13V17H6 M9 14L6 17L9 20',
  LogOut: 'M10 4H4V20H10 M9 12H20 M16 8L20 12L16 16',
  Inbox: 'M4 13L6 5H18L20 13V20H4Z M4 13H9L10 16H14L15 13H20',
  LayoutGrid: 'M4 4H10V10H4Z M14 4H17L20 7V10H14Z M4 14H10V20H4Z M14 14H20V20H14Z',
  LayoutDashboard: 'M4 4H11V13H4Z M13 4H17L20 7V9H13Z M13 11H20V20H13Z M4 15H11V20H4Z',
  Ellipsis: 'M4 11H6V13H4Z M11 11H13V13H11Z M18 11H20V13H18Z',
  AtSign: 'M9 9H15V15H9Z M15 15H19V6L16 3H5V21H17',
  WifiOff: 'M3 10L12 5L21 10 M7 14L12 11L17 14 M11 17H13V19H11Z M4 3L20 21',
  Compass: 'M12 3L21 12L12 21L3 12Z M10 14L11 11L14 10L13 13Z',
  Sparkles: 'M11 4L13 10L19 12L13 14L11 20L9 14L3 12L9 10Z M19 3V7 M17 5H21',
  // categories
  Cake: 'M3 21V14H21V21Z M7 14V9H17V14 M12 9V4',
  Scissors: 'M4 4H8V8H4Z M4 16H8V20H4Z M8 7L20 18 M8 17L20 6',
  Shirt: 'M8 3L3 6L5 10L8 9V21H16V9L19 10L21 6L16 3L14 5H10Z',
  Palette: 'M4 4H16L20 8V20H4Z M8 8H10V10H8Z M13 9H15V11H13Z M8 14H10V16H8Z M14 15H16V17H14Z',
  Lamp: 'M8 3H16L19 12H5Z M12 12V19 M8 20H16',
  Smartphone: 'M7 2H14L17 5V22H7Z M11 18H13',
  Baby: 'M3 12H12V21H3Z M12 12H21V21H12Z M7.5 3H16.5V12H7.5Z',
  Wrench: 'M5 5H15L18 8V10H5Z M11 10V21',
  PartyPopper: 'M4 20L8 9L15 16Z M13 4V7 M18 6L16 8 M20 11H17',
  Car: 'M3 17V12L6 11L8 6H15L18 11L21 12V17Z M6 17V19H9V17 M15 17V19H18V17',
  KeyRound: 'M3 9H9V15H3Z M9 12H21 M17 12V16 M20 12V15',
  Dumbbell: 'M3 9V15 M6 7V17 M18 7V17 M21 9V15 M6 12H18',
  Package: 'M4 8L12 4L20 8V17L12 21L4 17Z M4 8L12 12L20 8 M12 12V21',
  // reviews and referral
  Star: 'M12 3L14.7 9.1L21 9.8L16.3 14.2L17.6 21L12 17.5L6.4 21L7.7 14.2L3 9.8L9.3 9.1Z',
  Gift: 'M4 11H20V21H4Z M3 7H21V11H3Z M12 7V21 M12 7L8 3 M12 7L16 3',
} as const;

export type IconName = keyof typeof ICON_PATHS;

function make(name: IconName): Icon {
  const d = ICON_PATHS[name];
  function BizzIcon({ color = colors.text, size = 24, strokeWidth = 2, fill = 'none', style }: IconProps) {
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={style}>
        <Path d={d} stroke={color} strokeWidth={strokeWidth} strokeLinejoin="miter" strokeLinecap="butt" fill={fill === 'transparent' ? 'none' : fill} />
      </Svg>
    );
  }
  BizzIcon.displayName = `Icon(${name})`;
  return BizzIcon;
}

export const Search = make('Search');
export const SearchX = make('SearchX');
export const Plus = make('Plus');
export const MessageCircle = make('MessageCircle');
export const User = make('User');
export const Heart = make('Heart');
export const Bookmark = make('Bookmark');
export const Share2 = make('Share2');
export const MapPin = make('MapPin');
export const LocateFixed = make('LocateFixed');
export const Bell = make('Bell');
export const BellPlus = make('BellPlus');
export const SlidersHorizontal = make('SlidersHorizontal');
export const ArrowRight = make('ArrowRight');
export const ChevronRight = make('ChevronRight');
export const ChevronLeft = make('ChevronLeft');
export const ChevronDown = make('ChevronDown');
export const X = make('X');
export const Check = make('Check');
export const CircleCheck = make('CircleCheck');
export const BadgeCheck = make('BadgeCheck');
export const ShieldCheck = make('ShieldCheck');
export const Ban = make('Ban');
export const Flag = make('Flag');
export const Store = make('Store');
export const Trash2 = make('Trash2');
export const Pencil = make('Pencil');
export const Camera = make('Camera');
export const Images = make('Images');
export const FileText = make('FileText');
export const Eye = make('Eye');
export const Clock = make('Clock');
export const Repeat = make('Repeat');
export const LogOut = make('LogOut');
export const Inbox = make('Inbox');
export const LayoutGrid = make('LayoutGrid');
export const LayoutDashboard = make('LayoutDashboard');
export const Ellipsis = make('Ellipsis');
export const AtSign = make('AtSign');
export const WifiOff = make('WifiOff');
export const Compass = make('Compass');
export const Sparkles = make('Sparkles');
export const Cake = make('Cake');
export const Scissors = make('Scissors');
export const Shirt = make('Shirt');
export const Palette = make('Palette');
export const Lamp = make('Lamp');
export const Smartphone = make('Smartphone');
export const Baby = make('Baby');
export const Wrench = make('Wrench');
export const PartyPopper = make('PartyPopper');
export const Car = make('Car');
export const KeyRound = make('KeyRound');
export const Dumbbell = make('Dumbbell');
export const Package = make('Package');
export const Star = make('Star');
export const Gift = make('Gift');

// --- Brand mark -----------------------------------------------------------------------------

/** The double Z: the two Zs of the name stacked into a bolt. Drawn on 64 x 100, slanted 10 degrees. */
export const MARK_POINTS = '0,0 64,0 64,16 24,42 64,42 64,58 24,84 64,84 64,100 0,100 0,84 40,58 0,58 0,42 40,16 0,16';
const LETTER_B = 'M0 0H44L60 14V40L52 50L60 60V86L44 100H0Z M16 16V42H40L44 38V20L40 16Z M16 58V84H40L44 80V62L40 58Z';

/** Symbol alone. `size` is the height. */
export function BizzMark({ color = colors.text, size = 24, style }: Pick<IconProps, 'color' | 'size' | 'style'>) {
  return (
    <Svg width={(size * 84) / 100} height={size} viewBox="0 0 84 100" style={style}>
      <Polygon transform="translate(19 0) skewX(-10)" points={MARK_POINTS} fill={color} />
    </Svg>
  );
}

/** Home tab: the brand mark, slightly larger than the line icons so it weighs the same. */
export function Home({ color = colors.text, size = 24 }: IconProps) {
  return <BizzMark color={color} size={size + 3} />;
}

/** Full logo: hand-drawn B and I, then the double Z. `size` is the height. */
export function BizzLogo({ color = colors.text, size = 28, style }: Pick<IconProps, 'color' | 'size' | 'style'>) {
  return (
    <Svg width={(size * 188) / 100} height={size} viewBox="0 0 188 100" style={style}>
      <G transform="translate(18 0) skewX(-10)" fill={color}>
        <Path fillRule="evenodd" d={LETTER_B} />
        <Rect x={74} y={0} width={16} height={100} />
        <Polygon transform="translate(104 0)" points={MARK_POINTS} />
      </G>
    </Svg>
  );
}
