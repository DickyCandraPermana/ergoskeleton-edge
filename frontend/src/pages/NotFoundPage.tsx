import { Link } from "react-router-dom";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { BrandLockup } from "../components/BrandMark";

export function NotFoundPage() {
  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg-ground)] text-[var(--ink)]">
      <header className="border-b border-[var(--border)] bg-[var(--bg-surface)]">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3.5 sm:px-6">
          <Link to="/" aria-label="Siluet home">
            <BrandLockup />
          </Link>
          <Link
            to="/app"
            className="inline-flex min-h-10 items-center rounded-lg bg-[var(--primary)] px-4 py-2 text-xs font-semibold text-[var(--primary-ink)] hover:bg-[var(--primary-hover)]"
          >
            Open Safety Monitor
          </Link>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center px-4 py-16 text-center">
        <div className="surface-card w-full space-y-5 p-8 sm:p-10">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--primary-soft)] text-[var(--primary-text)]">
            <ShieldCheck className="h-6 w-6" aria-hidden="true" />
          </div>
          <div className="space-y-2">
            <h1 className="font-display text-2xl font-bold text-[var(--ink)] sm:text-3xl">
              404: Page not found
            </h1>
            <p className="text-sm leading-relaxed text-[var(--ink-muted)]">
              The room link or monitoring route may have moved. Head back to the live safety monitor
              or return to the Siluet overview.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Link
              to="/app"
              className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[var(--primary)] px-5 py-2.5 text-sm font-semibold text-[var(--primary-ink)] hover:bg-[var(--primary-hover)]"
            >
              Open Safety Monitor
            </Link>
            <Link
              to="/"
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-5 py-2.5 text-sm font-semibold text-[var(--ink)] hover:bg-[var(--bg-inset)]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to Home
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
