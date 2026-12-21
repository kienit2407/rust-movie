import { useEffect, useState } from "react";
import { getVersion } from "@tauri-apps/api/app";
import { version as packageVersion } from "../../package.json";
import { isTauriRuntime } from "../services/tauriApi";

export function useAppVersion(): string {
  const [version, setVersion] = useState(packageVersion);
  useEffect(() => {
    if (!isTauriRuntime()) return;
    let current = true;
    void getVersion().then((installed) => {
      if (current && installed) setVersion(installed);
    }).catch(() => undefined);
    return () => { current = false; };
  }, []);
  return version;
}
