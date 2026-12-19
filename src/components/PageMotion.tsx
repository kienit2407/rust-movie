import { useEffect } from "react";
import "../styles/page-motion.css";

const GROUP = "[data-motion-group]";
const ITEM = "[data-motion-item]";

/** One observer for route content, lazily loaded rows and portalled menus. */
export function PageMotion() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
        !("IntersectionObserver" in window)) return;

    const seen = new WeakSet<HTMLElement>();
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting || !(entry.target instanceof HTMLElement)) continue;
        const item = entry.target;
        observer.unobserve(item);
        item.dataset.motionEntered = "";
      }
    }, { threshold: 0.06 });

    const watch = (item: Element) => {
      if (!(item instanceof HTMLElement) || seen.has(item)) return;
      seen.add(item);
      observer.observe(item);
    };
    const scan = (node: HTMLElement) => {
      if (node.matches(ITEM) || node.parentElement?.matches(GROUP)) watch(node);
      if (node.matches(GROUP)) Array.from(node.children, watch);
      node.querySelectorAll(`${ITEM}, ${GROUP} > *`).forEach(watch);
    };

    scan(document.body);
    const changes = new MutationObserver((records) => {
      for (const record of records) {
        for (const node of record.addedNodes) if (node instanceof HTMLElement) scan(node);
        for (const node of record.removedNodes) {
          if (!(node instanceof HTMLElement) || node.isConnected) continue;
          for (const item of [node, ...node.querySelectorAll(`${ITEM}, ${GROUP} > *`)]) {
            if (!(item instanceof HTMLElement) || !seen.has(item)) continue;
            observer.unobserve(item);
            seen.delete(item);
          }
        }
      }
    });
    changes.observe(document.body, { childList: true, subtree: true });
    return () => { changes.disconnect(); observer.disconnect(); };
  }, []);

  return null;
}
