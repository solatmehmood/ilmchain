import React from "react";
import {
  TrendingUp,
  AlertCircle,
  Award,
  BarChart2,
  Bell,
  BookOpen,
  Box,
  Briefcase,
  Building,
  Calendar as CalendarGlyph,
  CheckSquare,
  ClipboardList,
  CreditCard,
  FileText,
  GraduationCap,
  HelpCircle,
  Home,
  Inbox,
  LayoutGrid,
  Link2,
  Mail,
  MessageSquare,
  Settings,
  SlidersHorizontal,
  Sun,
  ToggleLeft,
  Trash2,
  Receipt,
  Users,
  Video,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import type { NavIconName, TickerIcon } from "@/lib/config/navigation";

// Glyphs match the design-preview sidebar set (feather-style, 1.75 stroke).
const ICONS: Record<NavIconName | TickerIcon, LucideIcon> = {
  trend: TrendingUp,
  home: Home,
  chart: BarChart2,
  grid: LayoutGrid,
  box: Box,
  toggle: ToggleLeft,
  sliders: SlidersHorizontal,
  trash: Trash2,
  receipt: Receipt,
  help: HelpCircle,
  settings: Settings,
  building: Building,
  users: Users,
  wallet: Wallet,
  alert: AlertCircle,
  mail: Mail,
  message: MessageSquare,
  link: Link2,
  video: Video,
  clip: ClipboardList,
  calendar: CalendarGlyph,
  file: FileText,
  briefcase: Briefcase,
  inbox: Inbox,
  check: CheckSquare,
  book: BookOpen,
  award: Award,
  card: CreditCard,
  graduation: GraduationCap,
  sun: Sun,
  bell: Bell,
};

export function NavIcon({
  name,
  className = "h-4 w-4",
}: {
  name: NavIconName | TickerIcon;
  className?: string;
}) {
  const Icon = ICONS[name];
  return <Icon className={className} strokeWidth={1.75} aria-hidden="true" />;
}
