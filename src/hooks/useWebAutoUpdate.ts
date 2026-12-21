import { useEffect, useRef } from "react";
import { isTauriRuntime } from "../services/tauriApi";
import { differentWebBuild, isHomeHash, nextReloadMode, parseReloadAttempt } from "../utils/webAutoUpdate";

declare const __RUST_MOVIE_BUILD__: { id: string } | null;
const CHECK_EVERY_MS = 120_000;
const MIN_CHECK_GAP_MS = 5_000;
const IDLE_MS = 1_600;
const RELOAD_KEY = "rustmovie:web-reload:v1";
const UPDATE_QUERY = "__rm_update";
const EDITING = 'input, textarea, select, [contenteditable]:not([contenteditable="false"])';

export function useWebAutoUpdate(canReload: boolean) {
  const allowed = useRef(canReload);
  const retryPending = useRef<(() => void) | null>(null);

  useEffect(() => {
    allowed.current = canReload;
    if (canReload) retryPending.current?.();
  }, [canReload]);

  useEffect(() => {
    if (!import.meta.env.PROD || isTauriRuntime() || !__RUST_MOVIE_BUILD__) return;
    const current = __RUST_MOVIE_BUILD__.id;
    const endpoint = `${import.meta.env.BASE_URL}version.json`;
    let pending: string | null = null;
    let applying = false;
    let lastChecked = -Infinity;
    let lastInteraction = performance.now();
    let idleTimer: number | undefined;
    let request: AbortController | null = null;

    const readAttempt = () => {
      try { return sessionStorage.getItem(RELOAD_KEY); } catch { return null; }
    };

    const previous = parseReloadAttempt(readAttempt());
    try {
      const url = new URL(window.location.href);
      if (previous?.fresh && url.searchParams.get(UPDATE_QUERY) === previous.to) {
        url.searchParams.delete(UPDATE_QUERY);
        window.history.replaceState(window.history.state, "", url);
      }
      if (previous && previous.from !== current) sessionStorage.removeItem(RELOAD_KEY);
    } catch {
      // Updates still work if clearing the old attempt fails.
    }

    const apply = () => {
      window.clearTimeout(idleTimer);
      if (!pending || applying || !allowed.current || !isHomeHash(window.location.hash) ||
        document.visibilityState !== "visible" || document.fullscreenElement ||
        document.querySelector('[aria-modal="true"], dialog[open]') ||
        document.activeElement?.closest(EDITING)) return;

      const remaining = IDLE_MS - (performance.now() - lastInteraction);
      if (remaining > 0) {
        idleTimer = window.setTimeout(apply, remaining + 1);
        return;
      }

      const mode = nextReloadMode(parseReloadAttempt(readAttempt()), current, pending);
      if (!mode) return;

      applying = true;
      try {
        const fresh = mode === "fresh";
        sessionStorage.setItem(RELOAD_KEY, JSON.stringify({ from: current, to: pending, fresh: fresh || undefined }));
        if (fresh) {
          // The ordinary reload still served the old page. Try a fresh URL once.
          const url = new URL(window.location.href);
          url.searchParams.set(UPDATE_QUERY, pending);
          window.location.replace(url);
        } else {
          window.location.reload();
        }
      } catch {
        // Without tab storage we cannot guarantee a single attempt. Leave the tab alone.
        applying = false;
      }
    };
    retryPending.current = apply;

    const check = async () => {
      if (document.visibilityState !== "visible" || applying || request ||
        performance.now() - lastChecked < MIN_CHECK_GAP_MS) return;
      lastChecked = performance.now();
      const controller = new AbortController();
      request = controller;
      const timeout = window.setTimeout(() => controller.abort(), 8_000);
      try {
        const response = await fetch(endpoint, { cache: "no-store", signal: controller.signal });
        if (!response.ok) return;
        const value: unknown = await response.json();
        if (controller.signal.aborted) return;
        pending = differentWebBuild(current, value);
        apply();
      } catch {
        // Deploying or offline: keep using the currently loaded build.
      } finally {
        window.clearTimeout(timeout);
        if (request === controller) request = null;
      }
    };

    const onReturn = () => { apply(); void check(); };
    const onInteraction = () => { lastInteraction = performance.now(); if (pending) apply(); };
    const onFocusOut = () => { window.clearTimeout(idleTimer); idleTimer = window.setTimeout(apply, 0); };
    void check();
    const poll = window.setInterval(check, CHECK_EVERY_MS);
    window.addEventListener("focus", onReturn);
    window.addEventListener("online", onReturn);
    window.addEventListener("pointerdown", onInteraction, { capture: true, passive: true });
    window.addEventListener("keydown", onInteraction, true);
    window.addEventListener("wheel", onInteraction, { capture: true, passive: true });
    document.addEventListener("focusout", onFocusOut);
    document.addEventListener("visibilitychange", onReturn);
    document.addEventListener("fullscreenchange", onReturn);
    return () => {
      retryPending.current = null;
      request?.abort();
      window.clearInterval(poll);
      window.clearTimeout(idleTimer);
      window.removeEventListener("focus", onReturn);
      window.removeEventListener("online", onReturn);
      window.removeEventListener("pointerdown", onInteraction, true);
      window.removeEventListener("keydown", onInteraction, true);
      window.removeEventListener("wheel", onInteraction, true);
      document.removeEventListener("focusout", onFocusOut);
      document.removeEventListener("visibilitychange", onReturn);
      document.removeEventListener("fullscreenchange", onReturn);
    };
  }, []);
}
