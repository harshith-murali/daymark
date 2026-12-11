import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { PageHeader } from "@/components/ui/misc";
import { SettingsNav } from "../nav";
import { PreferencesForm } from "../settings-client";

export const metadata: Metadata = { title: "Preferences" };

export default async function Page() {
  const user = await requireUser();
  const theme = (["dark", "light", "system"].includes(user.settings.theme) ? user.settings.theme : "dark") as "dark" | "light" | "system";
  return (
    <div className="max-w-3xl">
      <PageHeader title="Settings">
        <SettingsNav value="preferences" />
      </PageHeader>
      <PreferencesForm theme={theme} weekStartsOn={user.settings.weekStartsOn} customMeals={user.settings.customMeals} />
    </div>
  );
}
