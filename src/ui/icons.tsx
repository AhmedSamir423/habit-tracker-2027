import {
  Activity, Apple, Archive, Award, BadgeCheck, Banknote, Bath, Bed, Beef, Bike, Book, BookMarked, BookOpen, BookOpenText, Brain, Briefcase, Brush, Calendar, Camera, Car, Carrot, ChartColumn,
  ChartLine, Clock, CloudSun, Code, Coffee, Coins, Droplets, Dumbbell, Earth, FileText, Flag, Flame, Flower, Footprints, Gift, GlassWater, GraduationCap, HandCoins, HandHeart, Headphones,
  Heart, HeartPulse, House, Languages, Laptop, Layers, LayoutDashboard, Leaf, LifeBuoy, Lightbulb, ListChecks, Medal, Mic, Moon, MoonStar, Mountain, Music, Notebook, NotebookPen, Palette, Phone,
  Pill, Plane, Puzzle, Salad, Scale, Settings, Shield, ShowerHead, Smartphone, Smile, Sparkles, Star, Stethoscope, Sun, Sunrise, Sunset, Target, Timer, TreePine, Trophy, Tv, Users, Utensils,
  UtensilsCrossed, Wallet, Waves, Weight, Wind, Zap, type LucideIcon,
} from 'lucide-react';

export const ICONS: Record<string, LucideIcon> = {
  star: Star, target: Target, heart: Heart, 'heart-pulse': HeartPulse, smile: Smile, zap: Zap, flame: Flame, sparkles: Sparkles, trophy: Trophy, medal: Medal, award: Award, flag: Flag, 'badge-check': BadgeCheck, mountain: Mountain,
  'moon-star': MoonStar, moon: Moon, sun: Sun, sunrise: Sunrise, sunset: Sunset, 'cloud-sun': CloudSun, 'hand-heart': HandHeart, 'hand-coins': HandCoins, gift: Gift, users: Users, phone: Phone,
  dumbbell: Dumbbell, bike: Bike, footprints: Footprints, activity: Activity, waves: Waves, wind: Wind, timer: Timer, clock: Clock, weight: Weight, scale: Scale,
  salad: Salad, apple: Apple, carrot: Carrot, beef: Beef, utensils: Utensils, 'utensils-crossed': UtensilsCrossed, coffee: Coffee, 'glass-water': GlassWater, droplets: Droplets, pill: Pill,
  stethoscope: Stethoscope, 'graduation-cap': GraduationCap, book: Book, 'book-open': BookOpen, 'book-open-text': BookOpenText, 'book-marked': BookMarked, notebook: Notebook, 'notebook-pen': NotebookPen, 'file-text': FileText, 'list-checks': ListChecks, layers: Layers, brain: Brain, languages: Languages, lightbulb: Lightbulb, puzzle: Puzzle,
  bed: Bed, bath: Bath, 'shower-head': ShowerHead, smartphone: Smartphone, tv: Tv, laptop: Laptop, code: Code, headphones: Headphones, music: Music, mic: Mic, palette: Palette, brush: Brush, camera: Camera,
  house: House, briefcase: Briefcase, wallet: Wallet, banknote: Banknote, coins: Coins, car: Car, plane: Plane, earth: Earth, calendar: Calendar, leaf: Leaf, flower: Flower, 'tree-pine': TreePine, shield: Shield, archive: Archive,
  dashboard: LayoutDashboard, chart: ChartColumn, line: ChartLine, settings: Settings, help: LifeBuoy,
};
export const PICKABLE = Object.keys(ICONS).filter((k) => !['dashboard', 'chart', 'line', 'settings', 'help', 'archive'].includes(k));
export function Icon({ name, size = 18, color, className }: { name: string; size?: number; color?: string; className?: string }) {
  const C = ICONS[name] ?? Star;
  return <C size={size} color={color} className={className} strokeWidth={2} aria-hidden />;
}
