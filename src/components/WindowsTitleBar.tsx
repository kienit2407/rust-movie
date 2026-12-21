import { useEffect, useState } from "react";
import { useI18n } from "../i18n";
import { windowClose, windowIsMaximized, windowMinimize, windowToggleMaximize } from "../services/tauriApi";
import "../styles/windows-titlebar.css";

export default function WindowsTitleBar({ inline = false }: { inline?: boolean }) {
  const { t } = useI18n();
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    let active = true;
    const sync = () => void windowIsMaximized()
      .then((next) => { if (active) setMaximized(next); })
      .catch(() => undefined);
    sync();
    window.addEventListener("resize", sync);
    return () => { active = false; window.removeEventListener("resize", sync); };
  }, []);

  const toggle = async () => {
    await windowToggleMaximize();
    setMaximized(await windowIsMaximized());
  };
  const controls = [
    { kind: "minimize", label: t("windowMinimize"), action: windowMinimize, glyph: "M3 8h10" },
    { kind: "maximize", label: t(maximized ? "windowRestore" : "windowMaximize"), action: toggle,
      glyph: maximized ? "M6 4V2.5h7.5V10H12M3 5.5h7.5V13H3z" : "M3 3h10v10H3z" },
    { kind: "close", label: t("windowClose"), action: windowClose, glyph: "m3 3 10 10M13 3 3 13" },
  ];

  const buttons = (
    <div className="windows-caption-buttons" data-caption-inline={inline || undefined} role="group" aria-label={t("windowControls")}>
      {controls.map(({ kind, label, action, glyph }) => (
        <button key={kind} type="button" data-window-control={kind} aria-label={label} title={label}
          onClick={() => void action().catch((error: unknown) => console.error("Window control failed:", error))}>
          <svg aria-hidden="true" focusable="false" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.15">
            <path d={glyph} />
          </svg>
        </button>
      ))}
    </div>
  );
  return inline ? buttons : (
    <div className="windows-titlebar">
      <div className="windows-titlebar-drag" data-tauri-drag-region><span aria-hidden="true">Rust Movie</span></div>
      {buttons}
    </div>
  );
}
