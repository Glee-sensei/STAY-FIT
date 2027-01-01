export function ProgrammeSkeletonGrid({ count = 6 }: { count?: number }) {
  return (
    <div className="programme-grid" aria-busy="true" aria-label="Loading programmes">
      {Array.from({ length: count }).map((_, idx) => (
        <div className="programme-card skeleton-card" key={idx}>
          <div className="skeleton-row between">
            <span className="skeleton-bar w-28 h-3" />
            <span className="skeleton-bar w-16 h-5 pill" />
          </div>
          <span className="skeleton-bar w-70 h-5" />
          <span className="skeleton-bar w-full h-3" />
          <span className="skeleton-bar w-85 h-3" />
          <div className="skeleton-row">
            <span className="skeleton-bar w-16 h-3" />
            <span className="skeleton-bar w-20 h-3" />
          </div>
          <div className="skeleton-row between" style={{ marginTop: 6 }}>
            <span className="skeleton-bar w-20 h-4" />
            <span className="skeleton-bar w-28 h-8" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function AppBootSkeleton() {
  return (
    <div className="loading boot-skeleton" aria-busy="true">
      <b>S.</b>
      <span className="boot-title">Preparing your Stay Fit space…</span>
      <div className="boot-bars">
        <span className="skeleton-bar w-full h-3" />
        <span className="skeleton-bar w-70 h-3" />
      </div>
    </div>
  );
}
