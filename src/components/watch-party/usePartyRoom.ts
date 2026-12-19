import { useCallback, useEffect, useRef, useState } from "react";
import {
  PartyError, pulseParty, readParty, watchPartyChanges, type PartyReading,
} from "../../services/watchParty";

export function usePartyRoom(code: string, viewerId: string) {
  const [reading, setReading] = useState<PartyReading | null>(null);
  const [problem, setProblem] = useState<PartyError | null>(null);
  const [stale, setStale] = useState(false);
  const [retry, setRetry] = useState(0);
  const [connected, setConnected] = useState(false);
  const refreshRef = useRef<(() => void) | null>(null);
  const accept = useCallback((next: PartyReading) => {
    setReading((old) => !old || Date.parse(next.room.serverNow) >= Date.parse(old.room.serverNow) ? next : old);
    setProblem(null);
    setStale(false);
  }, []);

  const member = reading?.room.members.some((entry) => entry.userId === viewerId) ?? false;
  useEffect(() => {
    if (!viewerId) return;
    let request: AbortController | undefined;
    let next = 0;
    let ended = false;
    let queued = false;
    let queuedRealtime = false;
    let scheduledRealtime = false;
    let healthy = false;
    let stopped = false;
    async function refresh(realtime = false) {
      if (ended || stopped || (document.hidden && !realtime)) return;
      if (request) { queued = true; queuedRealtime ||= realtime; return; }
      const current = new AbortController();
      request = current;
      const timeout = window.setTimeout(() => current.abort(), 7500);
      try {
        const newReading = await readParty(code, current.signal);
        if (!ended) accept(newReading);
      } catch (error) {
        if (ended) return;
        const problem = error instanceof PartyError ? error : new PartyError("network");
        if (problem.code === "watch_party_closed" || problem.code === "watch_party_not_member" ||
            problem.code === "watch_party_not_found" || problem.code === "not_installed") {
          stopped = true;
          setReading(null);
        }
        setProblem(problem);
        setStale(true);
      } finally {
        window.clearTimeout(timeout);
        if (request === current) request = undefined;
        if (queued && !ended) {
          schedule(queuedRealtime);
          queued = queuedRealtime = false;
        }
      }
    }
    function schedule(realtime = false) {
      scheduledRealtime ||= realtime;
      window.clearTimeout(next);
      next = window.setTimeout(() => {
        const allowHidden = scheduledRealtime;
        scheduledRealtime = false;
        void refresh(allowHidden);
      }, 120);
    }
    // Realtime notifications still arrive for an open room in another tab; don't poll in background.
    const change = () => schedule();
    setConnected(false);
    refreshRef.current = change;
    const tick = window.setInterval(() => {
      if (!healthy || interval++ % 3 === 2) void refresh();
    }, 7000);
    let interval = 0;
    const unwatch = member ? watchPartyChanges(code, () => schedule(true), (value) => {
      if (ended) return;
      healthy = value;
      setConnected(value);
    }) : () => undefined;
    change();
    document.addEventListener("visibilitychange", change);
    return () => {
      ended = true;
      request?.abort();
      window.clearTimeout(next);
      window.clearInterval(tick);
      refreshRef.current = null;
      unwatch();
      document.removeEventListener("visibilitychange", change);
    };
  }, [accept, code, member, retry, viewerId]);

  useEffect(() => {
    if (!member) return;
    let pending: AbortController | undefined;
    let sent = 0;
    function heartbeat() {
      if (pending || Date.now() - sent < 20_000) return;
      sent = Date.now();
      const request = new AbortController();
      pending = request;
      const limit = window.setTimeout(() => request.abort(), 8000);
      void pulseParty(code, request.signal).catch(() => undefined).finally(() => {
        window.clearTimeout(limit);
        if (pending === request) pending = undefined;
      });
    }
    heartbeat();
    const timer = window.setInterval(heartbeat, 30_000);
    document.addEventListener("visibilitychange", heartbeat);
    return () => {
      pending?.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", heartbeat);
    };
  }, [code, member]);

  const start = reading?.room.startsAt;
  useEffect(() => {
    if (!start) return;
    const remaining = Date.parse(start) - (Date.now() + (reading?.clockOffset ?? 0));
    if (remaining <= 0) return;
    const timer = window.setTimeout(() => refreshRef.current?.(), Math.min(remaining + 30, 2_147_000_000));
    return () => window.clearTimeout(timer);
  }, [start, reading?.clockOffset]);

  return { reading, accept, problem, stale, connected, reconnect: () => setRetry((n) => n + 1) };
}
