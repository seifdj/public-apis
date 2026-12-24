import type { FunctionComponent } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { colors } from '@/theme/theme';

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
  ShoppingBag: 'M5.5 8h13l1 12h-15z M9 8V6.5a3 3 0 0 1 6 0V8',
  Zap: 'M13 2.5L4.5 13.5H11l-1 8 8.5-11H12z',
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
export const ShoppingBag = make('ShoppingBag');
export const Zap = make('Zap');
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

/**
 * The logo symbol. At rest it takes the tab colour, dot included; open, it shows the logo's own
 * colours: the top stroke in the tab colour, the bottom stroke and the dot in orange.
 */
export function NavHome({ color = colors.text, size = 24, active = false, style }: NavIconProps) {
  const orange = active ? colors.accent : color;
  return (
    <Svg width={size} height={size} viewBox="34 17 154 154" style={style}>
      <Path d={MARK_TOP} fill={color} />
      <Path d={MARK_BOTTOM} fill={orange} />
      <Circle cx={174} cy={29} r={8} fill={orange} />
    </Svg>
  );
}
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

/** Logo shapes (drawn on a 200 grid): the dark stroke on top, the orange one below, and the dot. */
const MARK_TOP =
  'M133.92 34.24C132.76 34.27 131.65 34.34 130.50 34.42C129.35 34.50 128.17 34.61 127.00 34.72C125.83 34.84 124.67 34.98 123.50 35.13C122.33 35.28 121.15 35.44 120.00 35.61C118.85 35.79 117.74 35.96 116.58 36.16C115.43 36.35 114.25 36.56 113.08 36.77C111.92 36.97 110.75 37.19 109.58 37.41C108.42 37.64 107.25 37.86 106.08 38.09C104.92 38.32 103.74 38.55 102.58 38.78C101.43 39.01 100.32 39.24 99.17 39.47C98.01 39.71 96.83 39.96 95.67 40.21C94.50 40.45 93.33 40.70 92.17 40.95C91.00 41.20 89.83 41.45 88.67 41.70C87.50 41.94 86.32 42.19 85.17 42.44C84.01 42.68 82.90 42.91 81.75 43.15C80.60 43.38 79.42 43.62 78.25 43.86C77.08 44.09 75.92 44.31 74.75 44.53C73.58 44.75 72.42 44.97 71.25 45.18C70.08 45.38 68.90 45.59 67.75 45.77C66.60 45.94 65.49 46.14 64.33 46.23C63.18 46.31 62.00 46.44 60.83 46.27C59.67 46.11 58.50 45.75 57.33 45.22C56.17 44.70 54.99 43.64 53.83 43.12C52.68 42.60 51.56 42.09 50.42 42.12C49.27 42.15 48.03 42.63 46.96 43.30C45.90 43.98 44.77 45.10 44.02 46.14C43.28 47.19 42.71 48.43 42.49 49.58C42.27 50.74 42.32 51.97 42.71 53.06C43.09 54.15 43.90 55.27 44.80 56.13C45.69 57.00 46.96 57.70 48.09 58.24C49.22 58.78 50.42 59.08 51.58 59.38C52.75 59.68 53.92 59.87 55.08 60.05C56.25 60.22 57.43 60.35 58.58 60.45C59.74 60.56 60.85 60.62 62.00 60.68C63.15 60.74 64.33 60.77 65.50 60.79C66.67 60.81 67.83 60.80 69.00 60.79C70.17 60.77 71.33 60.73 72.50 60.69C73.67 60.65 74.85 60.60 76.00 60.54C77.15 60.48 78.26 60.42 79.42 60.35C80.57 60.28 81.75 60.20 82.92 60.12C84.08 60.04 85.25 59.96 86.42 59.88C87.58 59.80 88.75 59.72 89.92 59.64C91.08 59.56 92.26 59.48 93.42 59.40C94.57 59.33 95.68 59.26 96.83 59.18C97.99 59.11 99.17 59.04 100.33 58.97C101.50 58.90 102.67 58.83 103.83 58.76C105.00 58.70 106.18 58.62 107.33 58.60C108.49 58.57 109.60 58.49 110.75 58.62C111.90 58.74 113.15 58.86 114.22 59.36C115.29 59.86 116.48 60.68 117.17 61.61C117.86 62.53 118.32 63.79 118.36 64.92C118.40 66.06 118.00 67.26 117.40 68.42C116.81 69.57 115.79 70.68 114.81 71.83C113.84 72.99 112.57 74.17 111.54 75.33C110.51 76.50 109.50 77.67 108.63 78.83C107.77 80.00 107.03 81.17 106.38 82.33C105.74 83.50 105.20 84.68 104.77 85.83C104.34 86.99 104.03 88.10 103.82 89.25C103.62 90.40 103.51 91.58 103.55 92.75C103.58 93.92 103.73 95.08 104.05 96.25C104.37 97.42 104.83 98.59 105.47 99.75C106.12 100.90 106.99 102.11 107.93 103.18C108.87 104.25 109.99 105.27 111.10 106.17C112.21 107.07 113.42 107.87 114.58 108.59C115.75 109.31 116.92 109.92 118.08 110.50C119.25 111.08 120.43 111.59 121.58 112.07C122.74 112.54 123.85 112.95 125.00 113.35C126.15 113.76 127.33 114.13 128.50 114.49C129.67 114.85 130.83 115.18 132.00 115.52C133.17 115.85 134.33 116.17 135.50 116.50C136.67 116.83 137.85 117.15 139.00 117.49C140.15 117.83 141.26 118.14 142.42 118.56C143.57 118.97 144.75 119.40 145.92 119.99C147.08 120.57 148.25 121.46 149.42 122.06C150.58 122.67 151.81 123.52 152.90 123.59C153.98 123.67 155.21 123.19 155.94 122.50C156.68 121.82 157.18 120.57 157.31 119.48C157.43 118.40 157.17 117.16 156.69 116.00C156.21 114.85 155.34 113.65 154.42 112.55C153.50 111.46 152.28 110.39 151.16 109.44C150.03 108.49 148.82 107.66 147.67 106.87C146.52 106.08 145.40 105.40 144.25 104.70C143.10 104.00 141.92 103.32 140.75 102.66C139.58 101.99 138.42 101.36 137.25 100.70C136.08 100.04 134.90 99.43 133.75 98.68C132.61 97.94 131.35 97.15 130.40 96.23C129.45 95.31 128.53 94.23 128.08 93.14C127.62 92.04 127.44 90.81 127.66 89.67C127.88 88.53 128.56 87.33 129.37 86.28C130.18 85.23 131.43 84.25 132.52 83.35C133.61 82.45 134.77 81.70 135.92 80.86C137.07 80.03 138.25 79.19 139.42 78.32C140.58 77.44 141.75 76.56 142.92 75.62C144.08 74.68 145.25 73.72 146.42 72.69C147.58 71.66 148.78 70.56 149.88 69.45C150.99 68.35 152.06 67.23 153.04 66.08C154.02 64.94 154.96 63.75 155.76 62.58C156.57 61.42 157.28 60.25 157.88 59.08C158.49 57.92 158.99 56.75 159.37 55.58C159.75 54.42 160.03 53.24 160.18 52.08C160.34 50.93 160.39 49.82 160.29 48.67C160.18 47.51 159.99 46.33 159.56 45.17C159.14 44.01 158.55 42.79 157.75 41.71C156.96 40.63 155.85 39.53 154.78 38.69C153.71 37.85 152.48 37.19 151.33 36.65C150.19 36.12 149.07 35.78 147.92 35.46C146.76 35.14 145.58 34.93 144.42 34.74C143.25 34.55 142.08 34.44 140.92 34.34C139.75 34.25 138.58 34.21 137.42 34.20C136.25 34.18 135.07 34.20 133.92 34.24Z';
const MARK_BOTTOM =
  'M46.06 76.33C45.05 76.47 43.99 77.27 43.41 78.12C42.83 78.97 42.54 80.29 42.59 81.42C42.65 82.55 43.09 83.76 43.72 84.91C44.35 86.06 45.38 87.26 46.37 88.31C47.36 89.35 48.54 90.30 49.67 91.19C50.80 92.09 52.00 92.88 53.17 93.65C54.33 94.42 55.50 95.12 56.67 95.82C57.83 96.51 59.00 97.16 60.17 97.82C61.33 98.48 62.52 99.11 63.67 99.78C64.82 100.44 65.97 101.03 67.07 101.82C68.18 102.61 69.45 103.50 70.31 104.50C71.16 105.50 71.92 106.70 72.20 107.84C72.47 108.98 72.36 110.20 71.95 111.32C71.54 112.44 70.66 113.54 69.74 114.54C68.81 115.54 67.55 116.43 66.41 117.32C65.27 118.20 64.08 118.98 62.92 119.83C61.75 120.68 60.58 121.53 59.42 122.42C58.25 123.31 57.07 124.23 55.92 125.18C54.76 126.13 53.64 127.08 52.50 128.12C51.36 129.16 50.16 130.30 49.07 131.44C47.98 132.57 46.91 133.75 45.97 134.92C45.03 136.08 44.17 137.26 43.43 138.42C42.69 139.57 42.07 140.68 41.54 141.83C41.01 142.99 40.56 144.17 40.24 145.33C39.92 146.50 39.71 147.67 39.63 148.83C39.55 150.00 39.57 151.17 39.76 152.33C39.95 153.50 40.26 154.70 40.78 155.83C41.31 156.97 42.03 158.13 42.91 159.14C43.80 160.16 44.99 161.15 46.10 161.91C47.21 162.66 48.42 163.20 49.58 163.67C50.75 164.14 51.92 164.44 53.08 164.72C54.25 164.99 55.43 165.17 56.58 165.33C57.74 165.48 58.85 165.57 60.00 165.63C61.15 165.70 62.33 165.72 63.50 165.73C64.67 165.73 65.83 165.69 67.00 165.64C68.17 165.59 69.35 165.50 70.50 165.41C71.65 165.32 72.76 165.21 73.92 165.09C75.07 164.96 76.25 164.81 77.42 164.66C78.58 164.50 79.75 164.33 80.92 164.15C82.08 163.97 83.25 163.78 84.42 163.58C85.58 163.38 86.76 163.17 87.92 162.95C89.07 162.74 90.18 162.53 91.33 162.31C92.49 162.09 93.67 161.86 94.83 161.63C96.00 161.40 97.17 161.17 98.33 160.93C99.50 160.70 100.68 160.46 101.83 160.22C102.99 159.98 104.10 159.75 105.25 159.51C106.40 159.27 107.58 159.02 108.75 158.77C109.92 158.53 111.08 158.29 112.25 158.05C113.42 157.80 114.58 157.56 115.75 157.33C116.92 157.09 118.10 156.85 119.25 156.62C120.40 156.39 121.51 156.17 122.67 155.94C123.82 155.72 125.00 155.49 126.17 155.28C127.33 155.06 128.50 154.84 129.67 154.64C130.83 154.43 132.00 154.21 133.17 154.04C134.33 153.87 135.51 153.66 136.67 153.62C137.82 153.58 138.93 153.53 140.08 153.81C141.24 154.08 142.42 154.67 143.58 155.25C144.75 155.83 145.92 156.89 147.08 157.30C148.25 157.70 149.45 157.89 150.58 157.66C151.71 157.43 152.90 156.73 153.89 155.93C154.87 155.12 155.89 153.91 156.50 152.81C157.11 151.71 157.51 150.49 157.56 149.33C157.61 148.18 157.35 146.95 156.78 145.89C156.22 144.84 155.16 143.77 154.16 143.00C153.17 142.23 151.97 141.73 150.83 141.28C149.69 140.83 148.50 140.56 147.33 140.31C146.17 140.05 145.00 139.88 143.83 139.73C142.67 139.58 141.49 139.47 140.33 139.38C139.18 139.29 138.07 139.24 136.92 139.19C135.76 139.15 134.58 139.12 133.42 139.11C132.25 139.10 131.08 139.13 129.92 139.15C128.75 139.17 127.58 139.21 126.42 139.26C125.25 139.31 124.07 139.37 122.92 139.43C121.76 139.49 120.65 139.56 119.50 139.63C118.35 139.71 117.17 139.79 116.00 139.87C114.83 139.95 113.67 140.03 112.50 140.11C111.33 140.19 110.15 140.27 109.00 140.34C107.85 140.42 106.74 140.50 105.58 140.57C104.43 140.65 103.25 140.72 102.08 140.80C100.92 140.87 99.75 140.94 98.58 141.01C97.42 141.08 96.25 141.15 95.08 141.21C93.92 141.26 92.74 141.35 91.58 141.35C90.43 141.34 89.31 141.41 88.17 141.20C87.03 140.99 85.75 140.71 84.75 140.08C83.76 139.45 82.70 138.43 82.18 137.42C81.66 136.40 81.46 135.15 81.62 134.00C81.78 132.85 82.40 131.65 83.14 130.50C83.87 129.35 85.01 128.24 86.03 127.08C87.05 125.93 88.27 124.75 89.26 123.58C90.26 122.42 91.19 121.25 91.99 120.08C92.79 118.92 93.48 117.74 94.06 116.58C94.64 115.43 95.10 114.32 95.46 113.17C95.83 112.01 96.10 110.83 96.25 109.67C96.39 108.50 96.42 107.33 96.31 106.17C96.19 105.00 95.97 103.83 95.56 102.67C95.15 101.50 94.57 100.30 93.84 99.17C93.12 98.04 92.19 96.91 91.19 95.88C90.18 94.85 88.97 93.84 87.83 92.99C86.69 92.13 85.50 91.41 84.33 90.73C83.17 90.06 81.99 89.48 80.83 88.94C79.68 88.39 78.57 87.93 77.42 87.48C76.26 87.03 75.08 86.61 73.92 86.22C72.75 85.83 71.58 85.47 70.42 85.12C69.25 84.77 68.08 84.45 66.92 84.11C65.75 83.78 64.57 83.46 63.42 83.14C62.26 82.81 61.15 82.51 60.00 82.15C58.85 81.80 57.67 81.46 56.50 81.00C55.33 80.54 54.17 80.02 53.00 79.39C51.83 78.77 50.66 77.76 49.50 77.25C48.34 76.74 47.08 76.18 46.06 76.33Z';

/** Symbol alone: two strokes and a dot, cropped to the drawing. `color` is the top stroke; `size` is the height. */
export function BizzMark({ color = colors.text, size = 24, style }: Pick<IconProps, 'color' | 'size' | 'style'>) {
  return (
    <Svg width={size} height={size} viewBox="38 21 146 146" style={style}>
      <Path d={MARK_TOP} fill={color} />
      <Path d={MARK_BOTTOM} fill={colors.accent} />
      <Circle cx={174} cy={29} r={6.5} fill={colors.accent} />
    </Svg>
  );
}

/** One piece of the symbol, framed like `BizzMark`, so the pieces stacked on each other redraw it (launch animation). */
export function BizzMarkPart({ part, color, size = 24 }: { part: 'top' | 'bottom' | 'dot'; color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="38 21 146 146">
      {part === 'top' ? <Path d={MARK_TOP} fill={color} /> : part === 'bottom' ? <Path d={MARK_BOTTOM} fill={color} /> : <Circle cx={174} cy={29} r={6.5} fill={color} />}
    </Svg>
  );
}

/** Home tab of the previous look; kept as an alias. */
export const Home = NavHome;

export const Instagram = make('Instagram');
export const TikTok = make('TikTok');
export const Snapchat = make('Snapchat');
export const WhatsApp = make('WhatsApp');
