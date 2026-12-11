export function Logo({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden>
      <rect width="36" height="36" rx="9" fill="var(--fg)" />
      <rect x="8" y="20" width="4" height="8" rx="1.5" fill="var(--bg)" opacity=".45" />
      <rect x="16" y="14" width="4" height="14" rx="1.5" fill="var(--bg)" opacity=".7" />
      <rect x="24" y="8" width="4" height="20" rx="1.5" fill="var(--bg)" />
    </svg>
  );
}
