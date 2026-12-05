import { Camera, Check, ChevronDown, ChevronLeft, ChevronRight, ImagePlus, MapPin, RotateCcw, X, type LucideProps } from 'lucide-react';

const ICONS = {
  'map-pin': MapPin,
  camera: Camera,
  x: X,
  'chevron-down': ChevronDown,
  'chevron-left': ChevronLeft,
  'chevron-right': ChevronRight,
  check: Check,
  'image-plus': ImagePlus,
  retry: RotateCcw,
} as const;

export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 18, ...rest }: { name: IconName } & LucideProps) {
  const C = ICONS[name];
  return <C size={size} aria-hidden {...rest} />;
}
