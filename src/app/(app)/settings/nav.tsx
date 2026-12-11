import { LinkTabs } from "@/components/app/bits";

const ITEMS = [
  { value: "profile", label: "Profile", href: "/settings/profile" },
  { value: "goals", label: "Goals", href: "/settings/goals" },
  { value: "categories", label: "Categories", href: "/settings/categories" },
  { value: "ai", label: "AI", href: "/settings/ai" },
  { value: "preferences", label: "Preferences", href: "/settings/preferences" },
  { value: "export", label: "Data export", href: "/settings/export" },
];

export function SettingsNav({ value }: { value: string }) {
  return <LinkTabs value={value} options={ITEMS} />;
}
