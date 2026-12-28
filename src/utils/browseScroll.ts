// The native document scroll is used only for mobile catalog browsing.
export function getBrowseScroller(): HTMLElement | null {
  return document.documentElement.hasAttribute("data-browse-document-scroll")
    ? document.scrollingElement as HTMLElement | null
    : document.getElementById("app-scroll-container");
}
