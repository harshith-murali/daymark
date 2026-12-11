import {
  Activity,
  Apple,
  Award,
  Binary,
  Bot,
  CalendarDays,
  ChartColumn,
  Code,
  Download,
  Dumbbell,
  Flame,
  FolderGit2,
  GraduationCap,
  Grid3x3,
  LayoutDashboard,
  ListTree,
  NotebookPen,
  Repeat,
  ScrollText,
  Shapes,
  SlidersHorizontal,
  Tags,
  Target,
  Trophy,
  User,
  Cpu,
  type LucideIcon,
} from "lucide-react";
import { MODULES } from "@/lib/constants";

export type NavItem = { href: string; label: string; icon: LucideIcon; color?: string; keys?: string };
export type NavSection = { title: string; items: NavItem[] };

export const NAV: NavSection[] = [
  {
    title: "Home",
    items: [
      { href: "/", label: "Overview", icon: LayoutDashboard, keys: "g h" },
      { href: "/journal", label: "Daily Journal", icon: NotebookPen, color: MODULES.journal.color, keys: "g j" },
      { href: "/timeline", label: "Activity Timeline", icon: ListTree, keys: "g t" },
      { href: "/calendar", label: "Calendar", icon: CalendarDays, keys: "g c" },
    ],
  },
  {
    title: "Tracking",
    items: [
      { href: "/nutrition", label: "Nutrition", icon: Apple, color: MODULES.nutrition.color, keys: "g n" },
      { href: "/fitness", label: "Fitness", icon: Dumbbell, color: MODULES.fitness.color, keys: "g f" },
      { href: "/habits", label: "Habits", icon: Repeat, color: MODULES.habits.color },
      { href: "/dsa", label: "DSA", icon: Binary, color: MODULES.dsa.color, keys: "g d" },
      { href: "/leetcode", label: "LeetCode", icon: Code, color: MODULES.leetcode.color },
      { href: "/codeforces", label: "Codeforces", icon: Trophy, color: MODULES.codeforces.color },
      { href: "/college", label: "College", icon: GraduationCap, color: MODULES.college.color },
      { href: "/projects", label: "Projects", icon: FolderGit2, color: MODULES.projects.color, keys: "g p" },
      { href: "/activities", label: "Custom Activities", icon: Shapes, color: MODULES.custom.color },
    ],
  },
  {
    title: "Insights",
    items: [
      { href: "/analytics", label: "Analytics", icon: ChartColumn },
      { href: "/heatmap", label: "Consistency Heatmap", icon: Grid3x3 },
      { href: "/streaks", label: "Streaks", icon: Flame },
      { href: "/achievements", label: "Achievements", icon: Award },
      { href: "/reviews", label: "Weekly Reviews", icon: ScrollText, keys: "g r" },
      { href: "/assistant", label: "AI Assistant", icon: Bot, keys: "g a" },
    ],
  },
  {
    title: "Settings",
    items: [
      { href: "/settings/profile", label: "Profile", icon: User },
      { href: "/settings/goals", label: "Goals", icon: Target },
      { href: "/settings/categories", label: "Categories", icon: Tags },
      { href: "/settings/ai", label: "AI Configuration", icon: Cpu },
      { href: "/settings/preferences", label: "Preferences", icon: SlidersHorizontal },
      { href: "/settings/export", label: "Data Export", icon: Download },
    ],
  },
];

export const ALL_NAV = NAV.flatMap((s) => s.items);
export { Activity };
