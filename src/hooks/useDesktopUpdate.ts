import { Channel, invoke } from "@tauri-apps/api/core";
import { useCallback, useEffect, useRef, useState } from "react";
import { isTauriRuntime } from "../services/tauriApi";

type UpdateInfo = { version: string; notes?: string | null; ready: boolean };
type Phase = "downloading" | "ready" | "downloadError" | "installing" | "installError";
type DesktopUpdate = { info: UpdateInfo; phase: Phase; progress: number | null };

let initialCheck: Promise<UpdateInfo | null> | undefined;

export function useDesktopUpdate() {
  const [update, setUpdate] = useState<DesktopUpdate | null>(null);
  const [deferred, setDeferred] = useState(false);
  const [checked, setChecked] = useState(() => !isTauriRuntime());
  const mounted = useRef(false);
  const busy = useRef(false);

  const download = useCallback(async (info: UpdateInfo) => {
    if (busy.current) return;
    busy.current = true;
    setUpdate({ info, phase: "downloading", progress: null });
    const progress = new Channel<number>();
    progress.onmessage = (percent) => {
      if (mounted.current && Number.isInteger(percent) && percent >= 0 && percent <= 100) {
        setUpdate((value) => value?.info.version === info.version && value.phase === "downloading"
          ? { ...value, progress: percent } : value);
      }
    };
    try {
      await invoke("desktop_update_download", { version: info.version, progress });
      if (mounted.current) setUpdate({ info, phase: "ready", progress: 100 });
    } catch {
      if (mounted.current) setUpdate({ info, phase: "downloadError", progress: null });
    } finally {
      busy.current = false;
    }
  }, []);

  useEffect(() => {
    if (!isTauriRuntime()) return;
    mounted.current = true;
    let active = true;
    initialCheck ??= invoke<UpdateInfo | null>("desktop_update_check").catch(() => null);
    void initialCheck.then((info) => {
      if (!active) return;
      setChecked(true);
      if (!info || !/^\d+\.\d+\.\d+(?:[-+][\w.-]+)?$/.test(info.version)) return;
      if (info.ready) setUpdate({ info, phase: "ready", progress: 100 });
      else void download(info);
    });
    return () => { active = false; mounted.current = false; };
  }, [download]);

  const action = useCallback(async () => {
    if (!update || busy.current) return;
    if (update.phase === "downloadError") return download(update.info);
    if (update.phase !== "ready" && update.phase !== "installError") return;
    busy.current = true;
    setUpdate({ ...update, phase: "installing" });
    try {
      await invoke("desktop_update_install", { version: update.info.version });
    } catch {
      if (mounted.current) {
        setUpdate({ ...update, phase: "installError" });
        setDeferred(false);
      }
      busy.current = false;
    }
  }, [download, update]);

  return { update, action, checked, deferred, defer: () => setDeferred(true) };
}
