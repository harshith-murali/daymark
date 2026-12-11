"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ExternalLink, FolderGit2, MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react";
import { ProjectForm } from "@/components/forms/settings-forms";
import { deleteProject } from "@/lib/actions/settings";
import { useAction } from "@/components/app/use-action";
import { DialogButton, EditDialog } from "@/components/app/bits";
import { Badge, Card, EmptyState } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, Dropdown, DropdownContent, DropdownItem, DropdownSeparator, DropdownTrigger } from "@/components/ui/overlay";
import { formatDay, formatDuration } from "@/lib/time";
import { cn } from "@/lib/utils";

export type ProjectView = { id: string; name: string; description: string | null; status: "ACTIVE" | "PAUSED" | "COMPLETED" | "ARCHIVED"; color: string; repoUrl: string | null; techStack: string[]; totalMin: number; sessions: number; min30: number; lastDate: string | null };

export function ProjectList({ projects, selectedId }: { projects: ProjectView[]; selectedId: string | null; today: string }) {
  const [editing, setEditing] = React.useState<ProjectView | null>(null);
  const [deleting, setDeleting] = React.useState<ProjectView | null>(null);
  const router = useRouter();
  const { pending, run } = useAction();
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        {selectedId && (
          <Link href="/projects" className="text-[12.5px] text-muted hover:text-fg">
            ← All projects
          </Link>
        )}
        <DialogButton className="ml-auto" variant="primary" label={<><Plus /> New project</>} title="New project">
          {(close) => <ProjectForm onDone={close} onCancel={close} />}
        </DialogButton>
      </div>
      {projects.length ? (
        projects.map((p) => (
          <Card key={p.id} className={cn("group p-4 transition-colors", selectedId === p.id && "border-border-strong bg-hover/30")}>
            <div className="flex items-start gap-3">
              <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg" style={{ background: `${p.color}1f`, color: p.color }}>
                <FolderGit2 className="size-4" />
              </span>
              <Link href={selectedId === p.id ? "/projects" : `/projects?project=${p.id}`} scroll={false} className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="truncate text-[13.5px] font-medium">{p.name}</span>
                  <Badge className={p.status === "ACTIVE" ? "text-success" : ""}>{p.status.toLowerCase()}</Badge>
                </div>
                {p.description && <p className="mt-0.5 line-clamp-2 text-[12.5px] text-muted">{p.description}</p>}
                {p.techStack.length > 0 && <p className="mt-1 truncate text-[11.5px] text-faint">{p.techStack.join(" · ")}</p>}
              </Link>
              <Dropdown>
                <DropdownTrigger asChild>
                  <Button variant="ghost" size="icon-sm" className="opacity-50 group-hover:opacity-100" aria-label="Project actions">
                    <MoreHorizontal />
                  </Button>
                </DropdownTrigger>
                <DropdownContent>
                  <DropdownItem onSelect={() => setEditing(p)}>
                    <Pencil /> Edit
                  </DropdownItem>
                  {p.repoUrl && (
                    <DropdownItem asChild>
                      <a href={p.repoUrl} target="_blank" rel="noreferrer noopener">
                        <ExternalLink /> Repository
                      </a>
                    </DropdownItem>
                  )}
                  <DropdownSeparator />
                  <DropdownItem danger onSelect={() => setDeleting(p)}>
                    <Trash2 /> Delete
                  </DropdownItem>
                </DropdownContent>
              </Dropdown>
            </div>
            <div className="mt-3 grid grid-cols-4 gap-2 border-t border-border pt-2.5 text-[11.5px]">
              <div>
                <div className="text-faint">Total</div>
                <div className="font-medium">{formatDuration(p.totalMin) || "0m"}</div>
              </div>
              <div>
                <div className="text-faint">30 days</div>
                <div className="font-medium">{formatDuration(p.min30) || "0m"}</div>
              </div>
              <div>
                <div className="text-faint">Sessions</div>
                <div className="font-medium">{p.sessions}</div>
              </div>
              <div>
                <div className="text-faint">Last worked</div>
                <div className="font-medium">{p.lastDate ? formatDay(p.lastDate) : "—"}</div>
              </div>
            </div>
          </Card>
        ))
      ) : (
        <Card>
          <EmptyState icon={<FolderGit2 />} title="No projects yet" description="Create a project, then log work sessions against it. Time per project feeds your analytics and weekly review." />
        </Card>
      )}
      <EditDialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)} title="Edit project">
        {editing && <ProjectForm initial={editing} onDone={() => { setEditing(null); router.refresh(); }} onCancel={() => setEditing(null)} />}
      </EditDialog>
      <Dialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <DialogContent title={`Delete “${deleting?.name}”?`} description={`It has ${deleting?.sessions ?? 0} logged sessions.`}>
          <p className="text-[12.5px] text-muted">Keep the sessions on your timeline (unassigned), or delete them along with the project?</p>
          <DialogFooter>
            <Button variant="ghost" size="sm" onClick={() => setDeleting(null)}>
              Cancel
            </Button>
            <Button variant="secondary" size="sm" loading={pending} onClick={() => deleting && run(() => deleteProject(deleting.id, false), { onSuccess: () => { setDeleting(null); router.push("/projects"); } })}>
              Delete project only
            </Button>
            <Button variant="danger" size="sm" loading={pending} onClick={() => deleting && run(() => deleteProject(deleting.id, true), { onSuccess: () => { setDeleting(null); router.push("/projects"); } })}>
              Delete with sessions
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
