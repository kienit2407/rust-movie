/* Exact-dimension loading skeletons — every block matches the real
   component's width / aspect ratio / radius / padding so data swaps in
   with zero layout shift. */

const RAIL_PADDING = 'px-4 sm:px-6 lg:px-10';

function RailHeaderSkeleton() {
  return (
    <div className="mb-4 flex items-end justify-between gap-4">
      <div className="skeleton-shimmer h-7 w-52 rounded-md" />
      <div className="skeleton-shimmer h-4 w-20 rounded-md" />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* HeroSkeleton — matches HeroSpotlight 64vh / 70vh / 80vh             */
/* ------------------------------------------------------------------ */

export function HeroSkeleton() {
  return (
    <div
      className="skeleton-shimmer h-[64vh] min-h-[480px] w-full sm:h-[70vh] lg:h-[80vh] lg:max-h-[820px]"
      aria-hidden
    />
  );
}

/* ------------------------------------------------------------------ */
/* PortraitRailSkeleton — matches MovieCardPortrait 124/164/186px      */
/* ------------------------------------------------------------------ */

export function PortraitRailSkeleton({ count = 8 }: { count?: number }) {
  return (
    <section aria-hidden>
      <div className={RAIL_PADDING}>
        <RailHeaderSkeleton />
      </div>
      <div className={`flex gap-3 overflow-hidden pb-6 pt-3 sm:gap-4 ${RAIL_PADDING}`}>
        {Array.from({ length: count }, (_, i) => (
          <div key={i} className="w-[124px] shrink-0 sm:w-[164px] lg:w-[186px]">
            <div className="skeleton-shimmer aspect-[2/3] w-full rounded-lg" />
            <div className="skeleton-shimmer mt-2 h-4 w-4/5 rounded-md" />
            <div className="skeleton-shimmer mt-1.5 h-3 w-2/5 rounded-md" />
          </div>
        ))}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* LandscapeRailSkeleton — matches MovieCardLandscape 215/290/330px    */
/* ------------------------------------------------------------------ */

export function LandscapeRailSkeleton({ count = 6 }: { count?: number }) {
  return (
    <section aria-hidden>
      <div className={RAIL_PADDING}>
        <RailHeaderSkeleton />
      </div>
      <div className={`flex gap-3 overflow-hidden pb-6 pt-3 sm:gap-4 ${RAIL_PADDING}`}>
        {Array.from({ length: count }, (_, i) => (
          <div key={i} className="w-[215px] shrink-0 sm:w-[290px] lg:w-[330px]">
            <div className="skeleton-shimmer aspect-video w-full rounded-lg" />
            <div className="skeleton-shimmer mt-2 h-4 w-3/4 rounded-md" />
            <div className="skeleton-shimmer mt-1.5 h-3 w-1/3 rounded-md" />
          </div>
        ))}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Top10RailSkeleton — numeral + straight 2:3 poster, 210/268/300px    */
/* ------------------------------------------------------------------ */

export function Top10RailSkeleton({ count = 10 }: { count?: number }) {
  return (
    <section aria-hidden>
      <div className={RAIL_PADDING}>
        <RailHeaderSkeleton />
      </div>
      <div className={`flex gap-3 overflow-hidden pb-6 pt-3 sm:gap-4 ${RAIL_PADDING}`}>
        {Array.from({ length: count }, (_, i) => (
          <div key={i} className="flex w-[210px] shrink-0 items-end sm:w-[268px] lg:w-[300px]">
            <div className="skeleton-shimmer -mr-3 h-[92px] w-12 shrink-0 rounded-md sm:-mr-4 sm:h-[120px] lg:h-[138px]" />
            <div className="skeleton-shimmer aspect-[2/3] min-w-0 flex-1 rounded-lg" />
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
          <div className="skeleton-shimmer aspect-[2/3] w-full rounded-lg" />
          <div className="skeleton-shimmer mt-2 h-4 w-4/5 rounded-md" />
          <div className="skeleton-shimmer mt-1.5 h-3 w-2/5 rounded-md" />
        </div>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* DetailPageSkeleton — backdrop-first hero + 2-column meta + rails    */
/* ------------------------------------------------------------------ */

export function DetailPageSkeleton() {
  return (
    <div aria-hidden>
      {/* Backdrop hero slot */}
      <div className="skeleton-shimmer h-[52vh] min-h-[380px] w-full lg:h-[60vh]" />

      {/* Meta block: left info column + right facts column */}
      <div className="mx-auto max-w-[1280px] px-5 lg:px-10">
        <div className="-mt-32 flex flex-col gap-8 lg:-mt-40 lg:flex-row">
          <div className="flex flex-1 gap-6">
            <div className="skeleton-shimmer h-[300px] w-[200px] shrink-0 rounded-xl lg:h-[360px] lg:w-[240px]" />
            <div className="flex-1 space-y-3 pt-2">
              <div className="skeleton-shimmer h-9 w-2/3 rounded-md" />
              <div className="skeleton-shimmer h-4 w-1/3 rounded-md" />
              <div className="skeleton-shimmer h-4 w-full rounded-md" />
              <div className="skeleton-shimmer h-4 w-5/6 rounded-md" />
              <div className="skeleton-shimmer h-4 w-3/4 rounded-md" />
              <div className="flex gap-3 pt-3">
                <div className="skeleton-shimmer h-12 w-44 rounded-md" />
                <div className="skeleton-shimmer h-12 w-12 rounded-full" />
              </div>
            </div>
          </div>
          <div className="w-full space-y-3 lg:w-72">
            <div className="skeleton-shimmer h-4 w-2/3 rounded-md" />
            <div className="skeleton-shimmer h-4 w-1/2 rounded-md" />
            <div className="skeleton-shimmer h-4 w-3/5 rounded-md" />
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