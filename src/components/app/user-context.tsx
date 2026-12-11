"use client";
import * as React from "react";
import { todayIn, toLocalTime } from "@/lib/time";

export type ClientUser = {
  id: string;
  name: string;
  email: string;
  timezone: string;
  weekStartsOn: number;
  theme: string;
  isDemo: boolean;
  customMeals: string[];
};

const Ctx = React.createContext<ClientUser | null>(null);

export function UserProvider({ user, children }: { user: ClientUser; children: React.ReactNode }) {
  return <Ctx.Provider value={user}>{children}</Ctx.Provider>;
}

export function useUser() {
  const u = React.useContext(Ctx);
  if (!u) throw new Error("useUser must be used inside UserProvider");
  return u;
}

/** Current local date/time in the user's timezone (computed at call time). */
export function useNow() {
  const u = useUser();
  return React.useCallback(() => {
    const now = new Date();
    return { date: todayIn(u.timezone, now), time: toLocalTime(now, u.timezone) };
  }, [u.timezone]);
}
