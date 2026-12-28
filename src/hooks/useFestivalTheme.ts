import { useEffect, useState } from "react";
import { supabase } from "../services/supabaseService";
import { previewFestivalTheme, resolveFestivalTheme, type FestivalTheme } from "../utils/festivalTheme";

const pollIntervalMs = 60_000;
const minRefreshGapMs = 45_000;
const localPreview = previewFestivalTheme(window.location.search,
  import.meta.env.VITE_RUSTMOVIE_LOCAL_PREVIEW === "1"
  && ["localhost", "127.0.0.1", "[::1]"].includes(window.location.hostname));

export function useFestivalTheme() {
  const [theme, setTheme] = useState<FestivalTheme>(localPreview ?? "none");

  useEffect(() => {
    if (!supabase || localPreview !== null) return;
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
          .select("key,enabled,value")
          .in("key", ["festival_theme", "christmas_theme"])
          .abortSignal(current.signal);
        if (request !== current) return;
        if (error && ["42703", "PGRST204"].includes(error.code)) {
          // Deploying the UI before the additive migration is safe.
          const legacy = await client.from("rustmovie_site_flags")
            .select("enabled").eq("key", "christmas_theme").abortSignal(current.signal).maybeSingle();
          if (request === current) setTheme(!legacy.error && legacy.data?.enabled === true ? "christmas" : "none");
        } else {
          setTheme(error ? "none" : resolveFestivalTheme(data ?? []));
        }
      } catch {
        if (request === current) setTheme("none");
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

  return theme;
}
