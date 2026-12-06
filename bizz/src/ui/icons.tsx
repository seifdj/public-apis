import type { FunctionComponent } from 'react';
import { type StyleProp, Text as RNText, type ViewStyle } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { APP_NAME } from '@/config/brand';
import { colors, fonts } from '@/theme/theme';

/**
 * Bizz icon set. Drawn for the app on a 24 grid: 2 px stroke, round caps and joins, soft curves.
 * Each icon keeps the name and props of the generic icon it replaced (color, size, strokeWidth,
 * fill), so screens only change their import. The icons of the bottom bar are apart (see `Nav*`):
 * each carries a dot, the one of the "bizz." logo, orange when its tab is open.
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

/** Closed shape used by several icons: three round corners, one square (bottom left), like a message bubble. */
const LEAF = 'M9 4h6a5 5 0 0 1 5 5v6a5 5 0 0 1-5 5H4V9a5 5 0 0 1 5-5z';
const BUBBLE = 'M9 4h6a5 5 0 0 1 5 5v4a5 5 0 0 1-5 5H4V9a5 5 0 0 1 5-5z';
const CIRCLE = 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18';
const LENS = 'M10 3.5h1a6.5 6.5 0 0 1 6.5 6.5v1a6.5 6.5 0 0 1-6.5 6.5h-1a6.5 6.5 0 0 1-6.5-6.5v-1a6.5 6.5 0 0 1 6.5-6.5z M16 16l4.5 4.5';
const AWNING = 'M4 10l1.6-5.5h12.8L20 10 M4 10a2.67 2.67 0 0 0 5.33 0a2.67 2.67 0 0 0 5.34 0a2.67 2.67 0 0 0 5.33 0 M5.5 13.5V20h13v-6.5';

/** Path data on a 24 x 24 grid. Several sub-paths per icon are separated by a space before `M`. */
export const ICON_PATHS = {
  Search: LENS,
  SearchX: `${LENS} M8.5 8.5l4 4 M12.5 8.5l-4 4`,
  Plus: 'M12 5V19 M5 12H19',
  MessageCircle: BUBBLE,
  User: 'M12 4a4 4 0 1 0 0 8a4 4 0 1 0 0-8 M4 20.5c1-3.5 4-5.5 8-5.5s7 2 8 5.5',
  Heart: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z',
  Bookmark: 'M7 4h10a1 1 0 0 1 1 1v15l-6-4-6 4V5a1 1 0 0 1 1-1z',
  Share2: 'M12 15V4 M8 8l4-4 4 4 M5 13v5a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-5',
  MapPin: 'M12 21s-6-5.4-6-10a6 6 0 0 1 12 0c0 4.6-6 10-6 10z M12 9a2 2 0 1 0 0 4a2 2 0 1 0 0-4',
  LocateFixed: 'M12 2v3 M12 19v3 M2 12h3 M19 12h3 M12 7a5 5 0 1 0 0 10a5 5 0 1 0 0-10 M12 11.5v1',
  Bell: 'M6 16v-5a6 6 0 0 1 12 0v5l2 2H4z M10 21h4',
  BellPlus: 'M6 16v-5a6 6 0 0 1 7-5.9 M18 13v3l2 2H4l2-2 M10 21h4 M18 3v6 M15 6h6',
  SlidersHorizontal: 'M4 7h9 M19 7h1 M4 17h1 M11 17h9 M16 5a2 2 0 1 0 0 4a2 2 0 1 0 0-4 M8 15a2 2 0 1 0 0 4a2 2 0 1 0 0-4',
  ArrowRight: 'M5 12h14 M13 6l6 6-6 6',
  ChevronRight: 'M9 5l7 7-7 7',
  ChevronLeft: 'M15 5l-7 7 7 7',
  ChevronDown: 'M5 9l7 7 7-7',
  X: 'M6 6l12 12 M18 6L6 18',
  Check: 'M5 12.5l4.5 4.5L19 7.5',
  CircleCheck: `${CIRCLE} M8 12.5l2.8 2.8L16 9.5`,
  BadgeCheck: 'M8 3h8a5 5 0 0 1 5 5v8a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5V8a5 5 0 0 1 5-5z M8 12.5l2.8 2.8L16 9.5',
  ShieldCheck: 'M12 3l7 2.5V11c0 4.5-3 8-7 10c-4-2-7-5.5-7-10V5.5z M8.5 11.8l2.5 2.5 4.5-5',
  Ban: `${CIRCLE} M5.6 18.4L18.4 5.6`,
  Flag: 'M5 21V4 M5 4h12l-2.5 4 2.5 4H5',
  Store: AWNING,
  Trash2: 'M4 7h16 M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2 M6 7l1 12a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-12 M10 11v5 M14 11v5',
  Pencil: 'M4 20l1-4L16 5l3 3L8 19z M14 7l3 3',
  Camera: 'M4 8h3l1.5-3h7L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z M12 10.5a3 3 0 1 0 0 6a3 3 0 1 0 0-6',
  Images: 'M9 4h10a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z M3 8v10a2 2 0 0 0 2 2h11 M7 14l3.5-3 3 2.5 3-3.5 4.5 4',
  FileText: 'M7 3h7l4 4v13a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z M9 12h6 M9 16h6',
  Download: 'M12 4v11 M7.5 10.5L12 15l4.5-4.5 M5 20h14',
  ArrowUpDown: 'M8 19V5 M4.5 8.5L8 5l3.5 3.5 M16 5v14 M12.5 15.5L16 19l3.5-3.5',
  Eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6',
  Clock: `${CIRCLE} M12 7.5V12l3 2`,
  Repeat: 'M4 11V9a2 2 0 0 1 2-2h12 M15 4l3 3-3 3 M20 13v2a2 2 0 0 1-2 2H6 M9 14l-3 3 3 3',
  LogOut: 'M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4 M9 12h11 M16 8l4 4-4 4',
  Inbox: 'M4 13l2-7a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1l2 7v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z M4 13h5l1 2.5h4l1-2.5h5',
  LayoutGrid:
    'M6 4h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z M15 4h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2h-3a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z M6 13h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2z M15 13h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2h-3a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2z',
  LayoutDashboard: `${LEAF} M8 15l3-3.2 2.2 2 2.6-3.6`,
  Users: 'M9.5 5a3.5 3.5 0 1 0 0 7a3.5 3.5 0 1 0 0-7 M3 20c.8-3.2 3.3-5 6.5-5s5.7 1.8 6.5 5 M15.5 5.4a3.2 3.2 0 0 1 0 6.2 M17.5 15.2c1.8.6 3 2.2 3.5 4.8',
  Megaphone: 'M4 10v4a1 1 0 0 0 1 1h3l7 4V5L8 9H5a1 1 0 0 0-1 1z M8 15l1.2 4.5 M18.5 9.5a3.5 3.5 0 0 1 0 5',
  Ellipsis: 'M5 11.5v1 M12 11.5v1 M19 11.5v1',
  AtSign: 'M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8 M16 8v5a2.5 2.5 0 0 0 5 0v-1a9 9 0 1 0-3.5 7.1',
  WifiOff: 'M3 9.5a13 13 0 0 1 18 0 M6.5 13a8 8 0 0 1 11 0 M12 17.5v1 M4 4l16 16',
  Compass: `${CIRCLE} M15.5 8.5l-2 5-5 2 2-5z`,
  Sparkles: 'M11 4l1.8 5.2L18 11l-5.2 1.8L11 18l-1.8-5.2L4 11l5.2-1.8z M18.5 3v4 M16.5 5h4',
  // categories
  Cake: 'M4 20h16 M5 20v-6a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v6 M5 16.5c2-1.5 3 1.5 5 0s3 1.5 4.5 0 3 1 4.5 0 M12 13V9 M12 5.5v.5',
  Scissors: 'M6 4a2.5 2.5 0 1 0 0 5a2.5 2.5 0 1 0 0-5 M6 15a2.5 2.5 0 1 0 0 5a2.5 2.5 0 1 0 0-5 M8 8l12 10 M8 16L20 6',
  Shirt: 'M8.5 4L3 7l2 4 2-1v9a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1v-9l2 1 2-4-5.5-3a3.5 3.5 0 0 1-7 0z',
  Palette: 'M12 3a9 9 0 1 0 0 18c1.5 0 2-1 2-2s-.5-2 1-2h2a4 4 0 0 0 4-4c0-5-4-10-9-10z M8 10.5v.5 M12 7.5v.5 M16 10.5v.5',
  Lamp: 'M8 3h8l3 9H5z M12 12v8 M8 20h8',
  Smartphone: 'M8 2h8a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1z M11 18h2',
  Baby: 'M12 4a8 8 0 1 0 0 16a8 8 0 1 0 0-16 M9 11v.5 M15 11v.5 M9.5 15c1.5 1.3 3.5 1.3 5 0',
  Wrench: 'M14.5 5a4.5 4.5 0 0 0-4.2 6.2L4 17.5 6.5 20l6.3-6.3A4.5 4.5 0 0 0 19 9.5l-3 3-2.5-2.5 3-3A4.5 4.5 0 0 0 14.5 5z',
  PartyPopper: 'M4 20l4-11 7 7z M13 4v3 M18 6l-2 2 M20 11h-3',
  Car: 'M3 17v-4l2-1 2-5a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1l2 5 2 1v4z M6 17v2 M18 17v2 M7.5 14h.5 M16 14h.5',
  KeyRound: 'M7 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6 M10 12h11 M17 12v4 M20 12v3',
  Dumbbell: 'M3 9v6 M6 7v10 M18 7v10 M21 9v6 M6 12h12',
  Package: 'M4 8l8-4 8 4v9l-8 4-8-4z M4 8l8 4 8-4 M12 12v9',
  Wallet: 'M4 7.5h14.5a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5H5.5A1.5 1.5 0 0 1 4 18z M4 7.5V6a1.5 1.5 0 0 1 1.5-1.5H16 M16 13.5h.01',
  Globe: `${CIRCLE} M3 12h18 M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9s1.3-6.4 3.8-9z`,
  ExternalLink: 'M14 4h6v6 M20 4l-9 9 M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4',
  Truck: 'M2.5 6.5h11v10h-11z M13.5 10h3.7l3.3 3.3v3.2h-7 M7 16.2a1.9 1.9 0 1 0 0 3.8a1.9 1.9 0 1 0 0-3.8 M17 16.2a1.9 1.9 0 1 0 0 3.8a1.9 1.9 0 1 0 0-3.8',
  // reviews and referral
  Star: 'M12 3L14.7 9.1L21 9.8L16.3 14.2L17.6 21L12 17.5L6.4 21L7.7 14.2L3 9.8L9.3 9.1Z',
  Gift: 'M5 11h14v9a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1z M3 7h18v4H3z M12 7v14 M12 7c-1-3-5-3-4 0 M12 7c1-3 5-3 4 0',
  // video
  Play: 'M8 5.5v13l11-6.5z',
  Video: 'M4 7h11a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1z M16 10.5l5-3v9l-5-3',
  Volume: 'M4 10v4h3l5 4V6L7 10z M16 9a4.5 4.5 0 0 1 0 6',
  VolumeOff: 'M4 10v4h3l5 4V6L7 10z M16 9.5l5 5 M21 9.5l-5 5',
  // the seller's networks, drawn in the same line style (not the brands' logos)
  Instagram: 'M8.5 4h7A4.5 4.5 0 0 1 20 8.5v7a4.5 4.5 0 0 1-4.5 4.5h-7A4.5 4.5 0 0 1 4 15.5v-7A4.5 4.5 0 0 1 8.5 4z M12 8.4a3.6 3.6 0 1 0 0 7.2a3.6 3.6 0 1 0 0-7.2 M16.8 7.2h.01',
  TikTok: 'M14 3v11.5a3.5 3.5 0 1 1-3.5-3.5 M14 3c.5 2.6 2.4 4.5 5 4.8',
  Snapchat:
    'M12 3.5c2.8 0 4.7 2 4.7 4.8v2.6l1.9.9-1.8.9c.5 1.7 1.6 2.6 2.9 3-1.2.8-2.6.6-3.3 1.4-.6.8-1.6 1.4-4.4 1.4s-3.8-.6-4.4-1.4C6.9 16.3 5.5 16.5 4.3 15.7c1.3-.4 2.4-1.3 2.9-3l-1.8-.9 1.9-.9V8.3c0-2.8 1.9-4.8 4.7-4.8z',
  WhatsApp: 'M20.5 12a8.5 8.5 0 0 1-12.5 7.5L3.5 20.5l1-4.4A8.5 8.5 0 1 1 20.5 12z M9.2 8.3c-.4 2.9 3.6 6.9 6.5 6.5l.6-1.6-1.8-.9-.9.8c-1-.4-2.1-1.5-2.5-2.5l.8-.9-.9-1.8z',
} as const;

export type IconName = keyof typeof ICON_PATHS;

function make(name: IconName): Icon {
  const d = ICON_PATHS[name];
  function BizzIcon({ color = colors.text, size = 24, strokeWidth = 2, fill = 'none', style }: IconProps) {
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={style}>
        <Path d={d} stroke={color} strokeWidth={strokeWidth} strokeLinejoin="round" strokeLinecap="round" fill={fill === 'transparent' ? 'none' : fill} />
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
export const Globe = make('Globe');
export const ExternalLink = make('ExternalLink');
export const Ban = make('Ban');
export const Flag = make('Flag');
export const Store = make('Store');
export const Trash2 = make('Trash2');
export const Pencil = make('Pencil');
export const Camera = make('Camera');
export const Images = make('Images');
export const FileText = make('FileText');
export const Download = make('Download');
export const ArrowUpDown = make('ArrowUpDown');
export const Eye = make('Eye');
export const Clock = make('Clock');
export const Repeat = make('Repeat');
export const LogOut = make('LogOut');
export const Inbox = make('Inbox');
export const LayoutGrid = make('LayoutGrid');
export const LayoutDashboard = make('LayoutDashboard');
export const Users = make('Users');
export const Megaphone = make('Megaphone');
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
export const Truck = make('Truck');
export const Wallet = make('Wallet');
export const Star = make('Star');
export const Gift = make('Gift');
export const Play = make('Play');
export const Video = make('Video');
export const Volume = make('Volume');
export const VolumeOff = make('VolumeOff');

// --- Bottom bar -----------------------------------------------------------------------------

export interface NavIconProps extends IconProps {
  /** The tab is open: the dot turns orange. */
  active?: boolean;
}

/** One icon of the bottom bar: its lines, then its dot. */
function nav(name: string, d: string, dot: [number, number] | null, dotRadius = 1.6): FunctionComponent<NavIconProps> {
  function NavIcon({ color = colors.text, size = 24, strokeWidth = 2, active = false, style }: NavIconProps) {
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={style}>
        <Path d={d} stroke={color} strokeWidth={strokeWidth} strokeLinejoin="round" strokeLinecap="round" />
        {dot ? <Circle cx={dot[0]} cy={dot[1]} r={dotRadius} fill={active ? colors.accent : color} /> : null}
      </Svg>
    );
  }
  NavIcon.displayName = `NavIcon(${name})`;
  return NavIcon;
}

/** The "b." of the logo. */
export const NavHome = nav('Home', 'M7 3.5v16.5 M7 14.5a5.5 5.5 0 1 0 11 0a5.5 5.5 0 1 0 -11 0', [20.3, 19.6]);
/** A podium, the dot on the first step. */
export const NavTop = nav('Top', 'M3 20v-6h6V8.5h6V17h6v3z', [12, 4.2]);
export const NavSearch = nav('Search', LENS, [10.5, 10.5]);
export const NavMessages = nav('Messages', `${BUBBLE} M12.5 11h3.5`, [8.7, 11]);
/** The dot is the head. */
export const NavProfile = nav('Profile', 'M3.8 20.5v-.5a6.7 6.7 0 0 1 6.7-6.7h3a6.7 6.7 0 0 1 6.7 6.7v.5', [12, 6.8], 3.5);
export const NavSpace = nav('Space', `${LEAF} M8 15l3-3.2 2.2 2 2.6-3.6`, [15.8, 10.2]);
export const NavPosts = nav('Posts', 'M8.5 4H15a5 5 0 0 1 5 5v6.5 M8 8.5h4a4 4 0 0 1 4 4v3.5a4 4 0 0 1-4 4H4v-7.5a4 4 0 0 1 4-4z', [10, 14.2]);
export const NavShop = nav('Shop', AWNING, [12, 17]);
export const NavPlus = nav('Plus', 'M12 5v14 M5 12h14', null);

// --- Brand mark -----------------------------------------------------------------------------

/** Symbol alone: the "b." of the logo, its dot in orange. `size` is the height. */
export function BizzMark({ color = colors.text, size = 24, style }: Pick<IconProps, 'color' | 'size' | 'style'>) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={style}>
      <Path d="M7 3.5v16.5 M7 14.5a5.5 5.5 0 1 0 11 0a5.5 5.5 0 1 0 -11 0" stroke={color} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" />
      <Circle cx={20.6} cy={19.4} r={1.9} fill={colors.accent} />
    </Svg>
  );
}

/** Home tab of the previous look; kept as an alias. */
export const Home = NavHome;

/** Full logo: "bizz." in the app typeface, the dot in orange. `size` is the height of the letters. */
export function BizzLogo({ color = colors.text, size = 28 }: Pick<IconProps, 'color' | 'size' | 'style'>) {
  return (
    <RNText allowFontScaling={false} style={{ fontFamily: fonts.titleStrong, fontSize: size, lineHeight: size * 1.2, letterSpacing: -size * 0.04, color }}>
      {APP_NAME.toLowerCase()}
      <RNText style={{ color: colors.accent }}>.</RNText>
    </RNText>
  );
}

export const Instagram = make('Instagram');
export const TikTok = make('TikTok');
export const Snapchat = make('Snapchat');
export const WhatsApp = make('WhatsApp');
