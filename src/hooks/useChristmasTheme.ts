import { useEffect, useState } from "react";
import { supabase } from "../services/supabaseService";

const pollIntervalMs = 60_000;
const minRefreshGapMs = 45_000;
const localPreview = import.meta.env.VITE_RUSTMOVIE_LOCAL_PREVIEW === "1"
  && ["localhost", "127.0.0.1", "[::1]"].includes(window.location.hostname)
  && new URLSearchParams(window.location.search).get("previewChristmas") === "1";

export function useChristmasTheme() {
  const [enabled, setEnabled] = useState(localPreview);

  useEffect(() => {
    if (!supabase || localPreview) return;
    const client = supabase;
    let request: AbortController | undefined;
    let checkedAt = 0;

    async function refresh() {
      if (document.hidden || request || Date.now() - checkedAt < minRefreshGapMs) return;
      const current = new AbortController();
      request = current;
      checkedAt = Date.now();
      const timeout = window.setTimeout(() => current.abort(), 8000);
      try {
        const { data, error } = await client
          .from("rustmovie_site_flags")
          .select("enabled")
          .eq("key", "christmas_theme")
          .abortSignal(current.signal)
          .maybeSingle();
        if (request === current) setEnabled(!error && data?.enabled === true);
      } catch {
        if (request === current) setEnabled(false);
      } finally {
        window.clearTimeout(timeout);
        if (request === current) request = undefined;
      }
    }

    const initial = window.setTimeout(refresh, 0);
    const timer = window.setInterval(refresh, pollIntervalMs);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      const current = request;
      request = undefined;
      current?.abort();
    };
  }, []);

  return enabled;
}
