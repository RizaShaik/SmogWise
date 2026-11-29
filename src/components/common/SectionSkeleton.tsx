interface SectionSkeletonProps {
  /** Height Tailwind class, e.g. "h-72" (default). */
  heightClass?: string;
}

/**
 * Minimal animated skeleton used as the React.Suspense fallback while
 * lazy-loaded section components are being fetched.
 */
export function SectionSkeleton({ heightClass = "h-72" }: SectionSkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse rounded-2xl border border-slate-200 bg-white shadow-sm ${heightClass}`}
    />
  );
}
