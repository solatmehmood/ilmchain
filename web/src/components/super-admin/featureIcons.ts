import {
  Award,
  BarChart2, MessageCircle,
  BookOpen,
  Briefcase,
  Calendar,
  CheckSquare,
  ClipboardList,
  GraduationCap,
  HelpCircle,
  Layers,
  Link2,
  MessageSquare,
  Receipt,
  Video,
  type LucideIcon,
} from "lucide-react";
import type { FeatureKey } from "@/lib/types/domain";

/** Module → icon, matching design-preview MOD_IC. */
export const FEATURE_ICON: Record<FeatureKey, LucideIcon> = {
  fees: Receipt,
  attendance: CheckSquare,
  diary: BookOpen,
  exams: Award,
  expenses: Briefcase,
  complaints: MessageSquare,
  students: GraduationCap,
  campuses: Layers,
  siblings: Link2,
  online: Video,
  testsched: ClipboardList,
  testreports: BarChart2,
  ptm: Calendar,
  guides: HelpCircle,
  syllabus: BookOpen,
  timetable: Calendar,
  assistant: MessageCircle,
};
