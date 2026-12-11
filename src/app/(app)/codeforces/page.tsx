import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { PlatformView } from "../platform-view";

export const metadata: Metadata = { title: "Codeforces" };

export default async function Page() {
  const user = await requireUser();
  return <PlatformView user={user} platform="CODEFORCES" />;
}
