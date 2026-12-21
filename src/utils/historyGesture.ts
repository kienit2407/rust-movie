type Direction = -1 | 1;

interface GestureSample {
  time: number;
  x: number;
  y: number;
  blocked?: boolean;
}

const IDLE_MS = 220;
const MIN_TRAVEL = 72;
const MIN_HORIZONTAL_RATIO = 1.65;
const MIN_SAMPLES = 3;

/** One deliberate horizontal history move per macOS WebView wheel burst. */
export function createHistoryGesture() {
  let lastTime = -Infinity;
  let x = 0;
  let horizontalTravel = 0;
  let verticalTravel = 0;
  let samples = 0;
  let finished = false;

  return ({ time, x: dx, y: dy, blocked }: GestureSample): Direction | null => {
    if (time - lastTime > IDLE_MS) {
      x = horizontalTravel = verticalTravel = samples = 0;
      finished = false;
    }
    lastTime = time;
    if (blocked) finished = true;
    if (finished || (!dx && !dy)) return null;

    x += dx;
    horizontalTravel += Math.abs(dx);
    verticalTravel += Math.abs(dy);
    samples += 1;

    // Don't reinterpret the tail of a vertical scroll as a separate swipe.
    if (verticalTravel >= 24 && verticalTravel > horizontalTravel) finished = true;
    if (
      finished ||
      samples < MIN_SAMPLES ||
      Math.abs(x) < MIN_TRAVEL ||
      Math.abs(x) < verticalTravel * MIN_HORIZONTAL_RATIO ||
      Math.abs(x) < horizontalTravel * 0.75
    ) return null;

    finished = true;
    return x < 0 ? -1 : 1;
  };
}

const OWN_WHEEL = "[data-history-gesture-ignore], [data-ep-strip], .rail-scroll, .hide-scrollbar, .watch-film-popover, [data-player-settings], iframe, [role=dialog], [role=listbox], [role=menu], input, textarea, select, button:not([data-player-transport] button), [role=slider], [contenteditable]:not([contenteditable=false])";

export function ownsWheel(target: EventTarget | null, main: HTMLElement | null) {
  if (!(target instanceof Element)) return false;
  if (target.closest(OWN_WHEEL)) return true;
  for (let element: Element | null = target; element && element !== main && element !== document.body; element = element.parentElement) {
    if (
      element.scrollWidth > element.clientWidth + 1 &&
      /^(auto|scroll)$/.test(getComputedStyle(element).overflowX)
    ) return true;
  }
  return false;
}
