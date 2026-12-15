/* Exact-dimension loading skeletons — every block matches the real
   component's width / aspect ratio / radius / padding so data swaps in
   with zero layout shift. */

const RAIL_PADDING = 'px-5 lg:px-10';

function RailHeaderSkeleton() {
  return (
    <div className="mb-4 flex items-end justify-between gap-4">
      <div className="space-y-2">
        <div className="skeleton-shimmer h-7 w-52 rounded-md" />
        <div className="skeleton-shimmer h-4 w-32 rounded-md" />
      </div>
      <div className="skeleton-shimmer h-4 w-20 rounded-md" />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* HeroSkeleton — matches HeroSpotlight h-[600px] lg:h-[660px]         */
/* ------------------------------------------------------------------ */

export function HeroSkeleton() {
  return (
    <div
      className="skeleton-shimmer h-[600px] w-full lg:h-[660px]"
      aria-hidden
    />
  );
}

/* ------------------------------------------------------------------ */
/* PortraitRailSkeleton — matches MovieCardPortrait w-[176px]/190px    */
/* ------------------------------------------------------------------ */

export function PortraitRailSkeleton({ count = 8 }: { count?: number }) {
  return (
    <section aria-hidden>
      <div className={RAIL_PADDING}>
        <RailHeaderSkeleton />
      </div>
      <div className={`flex gap-4 overflow-hidden pb-2 ${RAIL_PADDING}`}>
        {Array.from({ length: count }, (_, i) => (
          <div key={i} className="w-[176px] shrink-0 lg:w-[190px]">
            <div className="skeleton-shimmer aspect-[2/3] w-full rounded-xl" />
            <div className="skeleton-shimmer mt-2 h-4 w-4/5 rounded-md" />
            <div className="skeleton-shimmer mt-1.5 h-3 w-2/5 rounded-md" />
          </div>
        ))}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* LandscapeRailSkeleton — matches MovieCardLandscape 310px/340px      */
/* ------------------------------------------------------------------ */

export function LandscapeRailSkeleton({ count = 6 }: { count?: number }) {
  return (
    <section aria-hidden>
      <div className={RAIL_PADDING}>
        <RailHeaderSkeleton />
      </div>
      <div className={`flex gap-4 overflow-hidden pb-2 ${RAIL_PADDING}`}>
        {Array.from({ length: count }, (_, i) => (
          <div key={i} className="w-[310px] shrink-0 lg:w-[340px]">
            <div className="skeleton-shimmer aspect-video w-full rounded-xl" />
            <div className="skeleton-shimmer mt-2 h-4 w-3/4 rounded-md" />
            <div className="skeleton-shimmer mt-1.5 h-3 w-1/3 rounded-md" />
          </div>
        ))}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Top10RailSkeleton — matches MovieCardTop10 220px/236px posters      */
/* ------------------------------------------------------------------ */

export function Top10RailSkeleton({ count = 10 }: { count?: number }) {
  return (
    <section aria-hidden>
      <div className={RAIL_PADDING}>
        <RailHeaderSkeleton />
      </div>
      <div className={`flex gap-4 overflow-hidden pb-2 ${RAIL_PADDING}`}>
        {Array.from({ length: count }, (_, i) => (
          <div key={i} className="flex w-[248px] shrink-0 items-end gap-1 lg:w-[264px]">
            <div className="w-[220px] shrink-0 lg:w-[236px]">
              <div className="skeleton-shimmer aspect-[2/3] w-full rounded-xl" />
            </div>
            <div className="flex min-w-0 flex-1 flex-col justify-end pb-1">
              <div className="skeleton-shimmer h-10 w-8 rounded-md" />
              <div className="skeleton-shimmer mt-1 h-4 w-full rounded-md" />
              <div className="skeleton-shimmer mt-1.5 h-3 w-2/3 rounded-md" />
              <div className="skeleton-shimmer mt-1.5 h-3 w-1/2 rounded-md" />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* GridSkeleton — portrait grid matching MovieCardPortrait dimensions  */
/* ------------------------------------------------------------------ */

export function GridSkeleton({ count = 12 }: { count?: number }) {
  return (
    <div
      className="grid grid-cols-2 gap-4 px-5 sm:grid-cols-3 lg:grid-cols-5 lg:gap-5 lg:px-10 xl:grid-cols-6"
      aria-hidden
    >
      {Array.from({ length: count }, (_, i) => (
        <div key={i}>
          <div className="skeleton-shimmer aspect-[2/3] w-full rounded-xl" />
          <div className="skeleton-shimmer mt-2 h-4 w-4/5 rounded-md" />
          <div className="skeleton-shimmer mt-1.5 h-3 w-2/5 rounded-md" />
        </div>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* DetailPageSkeleton — hero backdrop + meta column + rails            */
/* ------------------------------------------------------------------ */

export function DetailPageSkeleton() {
  return (
    <div aria-hidden>
      {/* Backdrop hero slot */}
      <div className="skeleton-shimmer h-[380px] w-full lg:h-[460px]" />

      {/* Meta block */}
      <div className="mx-auto max-w-[1100px] px-5 lg:px-10">
        <div className="-mt-24 flex flex-col gap-6 lg:-mt-28 lg:flex-row">
          <div className="skeleton-shimmer h-[330px] w-[220px] shrink-0 rounded-xl lg:h-[390px] lg:w-[260px]" />
          <div className="flex-1 space-y-3 pt-2">
            <div className="skeleton-shimmer h-9 w-2/3 rounded-md" />
            <div className="skeleton-shimmer h-4 w-1/3 rounded-md" />
            <div className="flex gap-2 pt-2">
              <div className="skeleton-shimmer h-7 w-16 rounded-md" />
              <div className="skeleton-shimmer h-7 w-14 rounded-md" />
              <div className="skeleton-shimmer h-7 w-20 rounded-md" />
            </div>
            <div className="skeleton-shimmer h-4 w-full rounded-md" />
            <div className="skeleton-shimmer h-4 w-5/6 rounded-md" />
            <div className="skeleton-shimmer h-4 w-3/4 rounded-md" />
            <div className="flex gap-3 pt-3">
              <div className="skeleton-shimmer h-12 w-44 rounded-full" />
              <div className="skeleton-shimmer h-12 w-28 rounded-full" />
            </div>
          </div>
        </div>

        {/* Episode / related rails */}
        <div className="mt-10 space-y-10 pb-12">
          <PortraitRailSkeleton count={6} />
          <LandscapeRailSkeleton count={5} />
        </div>
      </div>
    </div>
  );
}