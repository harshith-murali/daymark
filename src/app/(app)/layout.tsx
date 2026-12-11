import { requireUser } from "@/lib/auth";
import { UserProvider } from "@/components/app/user-context";
import { AppShell } from "@/components/app/shell";
import { DemoBanner } from "@/components/app/demo-banner";
import { AutoSync } from "@/components/app/auto-sync";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  return (
    <UserProvider
      user={{
        id: user.id,
        name: user.name,
        email: user.email,
        timezone: user.timezone,
        weekStartsOn: user.settings.weekStartsOn,
        theme: user.settings.theme,
        isDemo: user.isDemo,
        customMeals: user.settings.customMeals,
      }}
    >
      <AppShell>
        {user.isDemo ? <DemoBanner /> : <AutoSync />}
        {children}
      </AppShell>
    </UserProvider>
  );
}
