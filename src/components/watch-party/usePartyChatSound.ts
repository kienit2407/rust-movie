import { useCallback, useEffect, useRef, useState } from "react";
import type { PartyMessage } from "../../services/watchParty";

const preferenceKey = "rustmovie:party-chat-sound";

function chime(context: AudioContext) {
  const start = context.currentTime;
  const note = context.createOscillator();
  const gain = context.createGain();
  note.frequency.setValueAtTime(720, start);
  note.frequency.setValueAtTime(960, start + .075);
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(.1, start + .012);
  gain.gain.exponentialRampToValueAtTime(.001, start + .21);
  note.connect(gain);
  gain.connect(context.destination);
  note.onended = () => { note.disconnect(); gain.disconnect(); };
  note.start(start);
  note.stop(start + .22);
}

export function usePartyChatSound(messages: readonly PartyMessage[] | undefined, viewerId: string) {
  const audio = useRef<AudioContext | null>(null);
  const lastChime = useRef(-Infinity);
  const previous = useRef<{ ids: Set<string>; newest: number } | null>(null);
  const [enabled, setEnabled] = useState(() => {
    try { return localStorage.getItem(preferenceKey) !== "off"; } catch { return true; }
  });
  const openAudio = useCallback(async () => {
    try {
      if (typeof AudioContext === "undefined") return null;
      const context = audio.current ??= new AudioContext();
      if (context.state !== "running") await context.resume();
      return context.state === "running" ? context : null;
    } catch { return null; }
  }, []);

  const active = messages !== undefined;
  useEffect(() => {
    if (!active || !enabled) return;
    function unlock(event: Event) {
      if (event.isTrusted && audio.current?.state !== "running") void openAudio();
    }
    window.addEventListener("click", unlock, true);
    window.addEventListener("keydown", unlock, true);
    return () => {
      window.removeEventListener("click", unlock, true);
      window.removeEventListener("keydown", unlock, true);
    };
  }, [active, enabled, openAudio]);

  useEffect(() => () => {
    const context = audio.current;
    audio.current = null;
    if (context && context.state !== "closed") void context.close().catch(() => {});
  }, []);

  useEffect(() => {
    if (!messages) { previous.current = null; return; }
    const last = previous.current;
    const newest = Date.parse(messages.at(-1)?.createdAt ?? "") || 0;
    previous.current = { ids: new Set(messages.map(({ id }) => id)), newest: Math.max(newest, last?.newest ?? 0) };
    const context = audio.current;
    if (!enabled || !last || context?.state !== "running") return;
    if (!messages.some(({ id, userId, createdAt }) => userId !== viewerId && !last.ids.has(id) && Date.parse(createdAt) >= last.newest)) return;
    if (context.currentTime - lastChime.current < .35) return;
    lastChime.current = context.currentTime;
    chime(context);
  }, [messages, viewerId, enabled]);

  async function testSound() {
    const context = await openAudio();
    if (!context) return false;
    chime(context);
    return true;
  }

  function toggle() {
    const next = !enabled;
    setEnabled(next);
    try { localStorage.setItem(preferenceKey, next ? "on" : "off"); } catch { /* Current room still honors the setting. */ }
    if (next) void openAudio();
  }
  return { enabled, toggle, testSound };
}
