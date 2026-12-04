interface BrandMarkProps {
  size?: number;
  className?: string;
}

/**
 * Architectural Siluet brand emblem matching favicon.svg: rounded forest-pine
 * aperture, warm alabaster frame line, posture silhouette, and safe signal dot.
 */
export function BrandMark({ size = 28, className = "" }: BrandMarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      <rect x="1" y="1" width="30" height="30" rx="8" fill="#0D4A3A" />
      <rect
        x="3.5"
        y="3.5"
        width="25"
        height="25"
        rx="5.5"
        stroke="#F6F4EF"
        strokeOpacity="0.22"
        strokeWidth="1"
      />
      <circle cx="16" cy="9.25" r="2.5" fill="#FFFFFF" />
      <path
        d="M11 16.25C11 14.0409 12.7909 12.25 15 12.25H17C19.2091 12.25 21 14.0409 21 16.25V18.75C21 19.4404 20.4404 20 19.75 20H18.8V24.75C18.8 25.4404 18.2404 26 17.55 26C16.8596 26 16.3 25.4404 16.3 24.75V20.5H15.7V24.75C15.7 25.4404 15.1404 26 14.45 26C13.7596 26 13.2 25.4404 13.2 24.75V20H12.25C11.5596 20 11 19.4404 11 18.75V16.25Z"
        fill="#FFFFFF"
      />
      <circle
        cx="24"
        cy="8"
        r="2.25"
        fill="#157A5E"
        stroke="#F6F4EF"
        strokeOpacity="0.4"
        strokeWidth="0.75"
      />
    </svg>
  );
}

export function BrandLockup({
  showSubtitle = false,
  size = 28,
}: {
  showSubtitle?: boolean;
  size?: number;
}) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <BrandMark size={size} />
      <span className="flex flex-col leading-none">
        <span className="font-display text-[17px] font-bold tracking-tight text-[var(--ink)]">
          Siluet
        </span>
        {showSubtitle && (
          <span className="mt-0.5 text-[10px] font-medium text-[var(--ink-muted)]">
            Private Safety Monitor
          </span>
        )}
      </span>
    </span>
  );
}
