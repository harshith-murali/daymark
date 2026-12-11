import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-2 p-6 text-center">
      <p className="font-mono text-[12px] text-faint">404</p>
      <h1 className="text-lg font-semibold">This page doesn&apos;t exist</h1>
      <Link href="/" className="mt-2 text-[13px] text-accent hover:underline">
        Back to Daymark
      </Link>
    </div>
  );
}
