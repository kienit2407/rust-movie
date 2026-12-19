// A fixed poster and rank slot, shared by the live rail and its loading state.
export const top10Layout = {
  card: "relative flex w-[210px] shrink-0 items-end justify-end sm:w-[268px] lg:w-[300px]",
  poster: "relative aspect-[2/3] w-[152px] shrink-0 overflow-hidden rounded-lg bg-[var(--bg-elevated)] sm:w-[200px] lg:w-[230px]",
  rank: "pointer-events-none absolute bottom-0 left-0 grid h-[92px] w-[58px] content-end justify-items-start select-none sm:h-[120px] sm:w-[68px] lg:h-[138px] lg:w-[70px]",
};
