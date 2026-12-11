import type { ActivityTypeKey } from "@/lib/constants";

/** Module filter groups shared by the timeline and calendar. */
export const FILTER_GROUPS: { key: string; label: string; types: ActivityTypeKey[] }[] = [
  { key: "journal", label: "Journal", types: ["JOURNAL"] },
  { key: "nutrition", label: "Nutrition", types: ["MEAL"] },
  { key: "fitness", label: "Fitness", types: ["WORKOUT"] },
  { key: "dsa", label: "DSA & CP", types: ["PROBLEM", "REVISION", "CONTEST"] },
  { key: "college", label: "College", types: ["LECTURE", "ASSIGNMENT", "STUDY"] },
  { key: "projects", label: "Projects", types: ["PROJECT"] },
  { key: "habits", label: "Habits", types: ["HABIT"] },
  { key: "custom", label: "Custom", types: ["CUSTOM"] },
];

export function typesForGroups(keys: string[]): ActivityTypeKey[] {
  return FILTER_GROUPS.filter((g) => keys.includes(g.key)).flatMap((g) => g.types);
}
