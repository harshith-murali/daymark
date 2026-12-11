import { Logo } from "@/components/app/logo";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex min-h-dvh items-center justify-center overflow-hidden px-4">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-60"
        style={{ background: "radial-gradient(600px 300px at 50% 0%, var(--accent-soft), transparent 70%)" }}
      />
      <div className="relative w-full max-w-[360px]">
        <div className="mb-7 flex flex-col items-center gap-3 text-center">
          <Logo />
          <div>
            <h1 className="text-lg font-semibold tracking-tight">Daymark</h1>
            <p className="text-[13px] text-muted">Your personal operating system for daily progress.</p>
          </div>
        </div>
        {children}
      </div>
    </div>
  );
}

