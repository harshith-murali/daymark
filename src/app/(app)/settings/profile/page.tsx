import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { PageHeader } from "@/components/ui/misc";
import { SettingsNav } from "../nav";
import { ProfileForms } from "../settings-client";

export const metadata: Metadata = { title: "Profile" };

export default async function Page() {
  const user = await requireUser();
  return (
    <div className="max-w-3xl">
      <PageHeader title="Settings">
        <SettingsNav value="profile" />
      </PageHeader>
      <ProfileForms name={user.name} email={user.email} timezone={user.timezone} />
    </div>
  );
}
