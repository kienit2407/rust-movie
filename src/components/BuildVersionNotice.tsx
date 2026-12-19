import { useEffect, useId, useState } from "react";
import { ArrowUpRightIcon, CaretDownIcon, GitCommitIcon, XIcon } from "@phosphor-icons/react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useI18n } from "../i18n";
import { isTauriRuntime, openExternalUrl } from "../services/tauriApi";
import "../styles/build-version-notice.css";

interface BuildVersion {
  id: string;
  label: string;
  notes: string[];
  url: string | null;
}
declare const __RUST_MOVIE_BUILD__: BuildVersion | null;

const storageKey = "rustmovie:seen-builds:v1";
const memory = new Set<string>();

function claimBuild(id: string) {
  for (const name of ["localStorage", "sessionStorage"] as const) {
    try {
      const storage = window[name];
      let stored: unknown;
      try {
        stored = JSON.parse(storage.getItem(storageKey) || "[]");
      } catch {
        stored = [];
      }
      const seen = Array.isArray(stored)
        ? stored.filter((item): item is string => typeof item === "string" && /^(?:[\da-f]{40}|dpl_[A-Za-z0-9]{8,64})$/i.test(item))
        : [];
      if (seen.includes(id)) return false;
      storage.setItem(storageKey, JSON.stringify([id, ...seen].slice(0, 24)));
      return true;
    } catch {
      // Restricted WebViews can still remember within their current session.
    }
  }
  if (memory.has(id)) return false;
  memory.add(id);
  return true;
}

export function BuildVersionNotice({ canShow, mobileNav }: { canShow: boolean; mobileNav: boolean }) {
  const { t } = useI18n();
  const reduce = useReducedMotion();
  const headingId = useId();
  const notesId = useId();
  const [visible, setVisible] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const build = __RUST_MOVIE_BUILD__;

  useEffect(() => {
    if (!build || !canShow) return;
    let canceled = false;
    const announce = () => {
      if (canceled || document.visibilityState !== "visible") return;
      if (claimBuild(build.id)) setVisible(true);
    };
    const check = () => {
      if (document.visibilityState !== "visible") return;
      // Serialize claims across browser tabs before recording the first display.
      if (navigator.locks) void navigator.locks.request(storageKey, announce).catch(announce);
      else announce();
    };
    check();
    document.addEventListener("visibilitychange", check);
    return () => {
      canceled = true;
      document.removeEventListener("visibilitychange", check);
    };
  }, [build, canShow]);

  if (!build) return null;
  const close = () => {
    setVisible(false);
    setExpanded(false);
  };
  return (
    <>
      <div className="sr-only" role="status">
        {visible && t("buildNoticeTitle")}
      </div>
      <AnimatePresence>
        {visible && canShow && (
          <motion.aside
            aria-labelledby={headingId}
            className="build-version-notice"
            data-mobile-nav={mobileNav ? "" : undefined}
            initial={reduce ? false : { opacity: 0, y: 18, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.98 }}
            transition={{ duration: reduce ? 0 : 0.31, ease: [0.2, 0.8, 0.2, 1] }}
            onKeyDown={(event) => {
              if (event.key === "Escape" && !event.defaultPrevented) {
                event.stopPropagation();
                close();
              }
            }}
          >
            <div className="build-version-notice__top">
              <span className="build-version-notice__mark" aria-hidden="true"><GitCommitIcon size={20} weight="bold" /></span>
              <div className="build-version-notice__heading">
                <h2 id={headingId}>{t("buildNoticeTitle")}</h2>
                <span className="build-version-notice__label" translate="no">{build.label}</span>
              </div>
              <button type="button" className="build-version-notice__dismiss" aria-label={t("buildNoticeDismiss")} onClick={close}>
                <XIcon size={17} weight="bold" aria-hidden="true" />
              </button>
            </div>
            {!expanded && <p className="build-version-notice__summary">{build.notes[0]}</p>}
            <button type="button" className="build-version-notice__reveal" aria-expanded={expanded} aria-controls={notesId} onClick={() => setExpanded(!expanded)}>
              {t(expanded ? "buildNoticeCollapse" : "buildNoticeDetails")}
              <CaretDownIcon size={13} weight="bold" aria-hidden="true" />
            </button>
            <div id={notesId} className="build-version-notice__details" hidden={!expanded}>
              <ul>{build.notes.map((note) => <li key={note}>{note}</li>)}</ul>
              {build.url && (
                <a
                  className="build-version-notice__link"
                  href={build.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(event) => {
                    if (!isTauriRuntime()) return;
                    event.preventDefault();
                    void openExternalUrl(event.currentTarget.href);
                  }}
                >
                  {t("buildNoticeGitHub")} <ArrowUpRightIcon size={14} aria-hidden="true" />
                </a>
              )}
            </div>
          </motion.aside>
        )}
      </AnimatePresence>
    </>
  );
}
