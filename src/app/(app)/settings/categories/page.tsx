import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui/misc";
import { SettingsNav } from "../nav";
import { CategoriesManager } from "../settings-client";

export const metadata: Metadata = { title: "Categories" };

export default async function Page() {
  const user = await requireUser();
  const cats = await db.category.findMany({ where: { userId: user.id }, orderBy: [{ archived: "asc" }, { name: "asc" }], include: { _count: { select: { activities: true } } } });
  return (
    <div className="max-w-3xl">
      <PageHeader title="Settings" description="Categories for the universal activity logger, with optional custom fields.">
        <SettingsNav value="categories" />
      </PageHeader>
      <CategoriesManager categories={cats.map((c) => ({ id: c.id, name: c.name, icon: c.icon, color: c.color, productive: c.productive, archived: c.archived, fields: Array.isArray(c.fields) ? (c.fields as never) : [], count: c._count.activities }))} />
    </div>
  );
}
