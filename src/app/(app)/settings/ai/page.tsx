import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { PageHeader } from "@/components/ui/misc";
import { SettingsNav } from "../nav";
import { AiSettings } from "../settings-client";

export const metadata: Metadata = { title: "AI Configuration" };

export default async function Page() {
  const user = await requireUser();
  return (
    <div className="max-w-3xl">
      <PageHeader title="Settings">
        <SettingsNav value="ai" />
      </PageHeader>
      <AiSettings provider={user.settings.aiProvider === "none" ? "none" : "ollama"} model={user.settings.aiModel} includeJournal={user.settings.aiIncludeJournal} />
    </div>
  );
}
