"use client";
import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronsUpDown, LogOut, Menu, Moon, PanelLeftClose, PanelLeftOpen, Plus, Search, Sun, X } from "lucide-react";
import { NAV, ALL_NAV } from "./nav";
import { Logo } from "./logo";
import { useUser } from "./user-context";
import { CommandPalette, useCommandPalette } from "./command-palette";
import { AiStatusDot } from "./ai-status";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/misc";
import { Dropdown, DropdownContent, DropdownItem, DropdownSeparator, DropdownTrigger, Tooltip, TooltipProvider } from "@/components/ui/overlay";
import { logout } from "@/lib/actions/auth";
import { setTheme } from "@/lib/actions/settings";
import { cn } from "@/lib/utils";

const COLLAPSE_KEY = "daymark:sidebar-collapsed";

const collapseListeners = new Set<() => void>();
function subscribeCollapse(l: () => void) {
  collapseListeners.add(l);
  return () => collapseListeners.delete(l);
}
function readCollapse() {
  try {
    return localStorage.getItem(COLLAPSE_KEY) === "1";
  } catch {
    return false;
  }
}
function writeCollapse(v: boolean) {
  try {
    localStorage.setItem(COLLAPSE_KEY, v ? "1" : "0");
  } catch {}
  collapseListeners.forEach((l) => l());
}

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/");
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const user = useUser();
  const palette = useCommandPalette();
  const collapsed = React.useSyncExternalStore(subscribeCollapse, readCollapse, () => false);
  const toggle = React.useCallback(() => writeCollapse(!readCollapse()), []);
  // The mobile drawer closes itself on navigation: it is only "open" on the path it was opened from.
  const [drawerPath, setDrawerPath] = React.useState<string | null>(null);
  const mobileOpen = drawerPath === pathname;
  const setMobileOpen = (o: boolean) => setDrawerPath(o ? pathname : null);

  // Keyboard: ⌘K palette, / search, [ toggle sidebar, g+key navigation.
  React.useEffect(() => {
    let gPressed = 0;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      const typing = t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable);
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        palette.toggle();
        return;
      }
      if (typing || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "/") {
        e.preventDefault();
        palette.open("search");
      } else if (e.key === "[") {
        toggle();
      } else if (e.key === "g") {
        gPressed = Date.now();
      } else if (gPressed && Date.now() - gPressed < 1200) {
        const item = ALL_NAV.find((n) => n.keys === `g ${e.key}`);
        gPressed = 0;
        if (item) {
          e.preventDefault();
          router.push(item.href);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [palette, router, toggle]);

  const sidebar = (mobile: boolean) => (
    <aside
      className={cn(
        "flex h-full flex-col border-r border-border bg-bg",
        mobile ? "w-[260px]" : collapsed ? "w-[56px]" : "w-[232px]",
        "transition-[width] duration-200 ease-out",
      )}
    >
      <div className={cn("flex h-12 shrink-0 items-center gap-2 px-3", collapsed && !mobile && "justify-center px-0")}>
        <Link href="/" className="flex items-center gap-2" aria-label="Daymark home">
          <Logo size={22} />
          {(!collapsed || mobile) && <span className="text-[13.5px] font-semibold tracking-tight">Daymark</span>}
        </Link>
        {mobile && (
          <button className="ml-auto rounded p-1 text-faint hover:text-fg" onClick={() => setMobileOpen(false)} aria-label="Close menu">
            <X className="size-4" />
          </button>
        )}
      </div>
      <div className={cn("px-2 pb-2", collapsed && !mobile && "px-1.5")}>
        <button
          onClick={() => palette.open("add")}
          className={cn(
            "flex h-8 w-full items-center gap-2 rounded-md border border-border bg-panel px-2.5 text-[13px] text-muted shadow-card transition-colors hover:border-border-strong hover:text-fg",
            collapsed && !mobile && "justify-center px-0",
          )}
          aria-label="Quick add"
        >
          <Plus className="size-3.5" />
          {(!collapsed || mobile) && (
            <>
              <span>Quick add</span>
              <span className="ml-auto flex gap-0.5">
                <Kbd>⌘</Kbd>
                <Kbd>K</Kbd>
              </span>
            </>
          )}
        </button>
      </div>
      <nav className="flex-1 overflow-y-auto px-2 pb-4" aria-label="Main">
        {NAV.map((section) => (
          <div key={section.title} className="mt-3 first:mt-1">
            {(!collapsed || mobile) ? (
              <div className="px-2 pb-1 text-[10.5px] font-medium uppercase tracking-[0.08em] text-faint">{section.title}</div>
            ) : (
              <div className="mx-auto my-2 h-px w-5 bg-border" />
            )}
            <ul className="flex flex-col gap-px">
              {section.items.map((item) => {
                const active = isActive(pathname, item.href);
                const link = (
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "group flex h-7 items-center gap-2.5 rounded-md px-2 text-[13px] transition-colors",
                      active ? "bg-hover text-fg font-medium" : "text-muted hover:bg-hover/60 hover:text-fg",
                      collapsed && !mobile && "justify-center px-0",
                    )}
                  >
                    <item.icon className="size-[15px] shrink-0" style={{ color: active ? (item.color ?? "var(--fg)") : item.color ? `${item.color}` : undefined, opacity: active || !item.color ? 1 : 0.75 }} />
                    {(!collapsed || mobile) && <span className="truncate">{item.label}</span>}
                  </Link>
                );
                return <li key={item.href}>{collapsed && !mobile ? <Tooltip content={item.label} side="right">{link}</Tooltip> : link}</li>;
              })}
            </ul>
          </div>
        ))}
      </nav>
      <div className={cn("border-t border-border p-2", collapsed && !mobile && "px-1.5")}>
        <Dropdown>
          <DropdownTrigger asChild>
            <button className={cn("flex w-full items-center gap-2 rounded-md p-1.5 text-left hover:bg-hover", collapsed && !mobile && "justify-center")}>
              <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-accent-soft text-[11px] font-semibold text-accent">{user.name.slice(0, 1).toUpperCase()}</span>
              {(!collapsed || mobile) && (
                <>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[12.5px] font-medium">{user.name}</span>
                    <span className="block truncate text-[11px] text-faint">{user.email}</span>
                  </span>
                  <ChevronsUpDown className="size-3.5 text-faint" />
                </>
              )}
            </button>
          </DropdownTrigger>
          <DropdownContent align="start" side="top" className="w-56">
            <DropdownItem asChild>
              <Link href="/settings/profile">Profile & account</Link>
            </DropdownItem>
            <DropdownItem asChild>
              <Link href="/settings/preferences">Preferences</Link>
            </DropdownItem>
            <DropdownSeparator />
            <DropdownItem onSelect={() => logout()}>
              <LogOut /> Sign out
            </DropdownItem>
          </DropdownContent>
        </Dropdown>
      </div>
    </aside>
  );

  return (
    <TooltipProvider delayDuration={300}>
      <div className="flex h-dvh overflow-hidden">
        <div className="hidden md:block">{sidebar(false)}</div>
        <AnimatePresence>
          {mobileOpen && (
            <>
              <motion.div className="fixed inset-0 z-40 bg-black/50 md:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setMobileOpen(false)} />
              <motion.div className="fixed inset-y-0 left-0 z-50 md:hidden" initial={{ x: -280 }} animate={{ x: 0 }} exit={{ x: -280 }} transition={{ type: "spring", damping: 30, stiffness: 300 }}>
                {sidebar(true)}
              </motion.div>
            </>
          )}
        </AnimatePresence>
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-3 md:px-4">
            <Button variant="ghost" size="icon-sm" className="md:hidden" onClick={() => setMobileOpen(true)} aria-label="Open menu">
              <Menu />
            </Button>
            <Tooltip content={<span>Toggle sidebar <Kbd>[</Kbd></span>}>
              <Button variant="ghost" size="icon-sm" className="hidden md:inline-flex" onClick={toggle} aria-label="Toggle sidebar">
                {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
              </Button>
            </Tooltip>
            <button
              onClick={() => palette.open("search")}
              className="flex h-7 w-full max-w-[340px] items-center gap-2 rounded-md border border-border bg-subtle/60 px-2.5 text-[12.5px] text-faint transition-colors hover:border-border-strong hover:text-muted"
            >
              <Search className="size-3.5" />
              <span className="truncate">Search or jump to…</span>
              <Kbd className="ml-auto">/</Kbd>
            </button>
            <div className="ml-auto flex items-center gap-1">
              <AiStatusDot />
              <Tooltip content="Toggle theme">
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Toggle theme"
                  onClick={() => {
                    const dark = document.documentElement.classList.toggle("dark");
                    setTheme(dark ? "dark" : "light");
                  }}
                >
                  <Sun className="hidden dark:block" />
                  <Moon className="dark:hidden" />
                </Button>
              </Tooltip>
              <Button variant="primary" size="sm" onClick={() => palette.open("add")} className="ml-1">
                <Plus /> <span className="hidden sm:inline">Log</span>
              </Button>
            </div>
          </header>
          <main id="main" className="flex-1 overflow-y-auto">
            <div className="mx-auto w-full max-w-[1240px] px-4 py-5 md:px-6 md:py-6">{children}</div>
          </main>
        </div>
      </div>
      <CommandPalette />
    </TooltipProvider>
  );
}
