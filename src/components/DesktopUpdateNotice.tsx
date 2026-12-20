import * as Dialog from "@radix-ui/react-dialog";
import { ArrowCounterClockwiseIcon, TicketIcon } from "./Icon";
import { Button } from "./reui/watch-primitives";
import { useI18n } from "../i18n";
import type { useDesktopUpdate } from "../hooks/useDesktopUpdate";
import "../styles/desktop-update.css";

type Controller = ReturnType<typeof useDesktopUpdate>;

export function DesktopUpdateNotice({ controller, canShow }: { controller: Controller; canShow: boolean }) {
  const { t } = useI18n();
  const { update, action, deferred, defer } = controller;
  if (!update) return null;
  const { info, phase, progress } = update;
  const active = phase === "downloading" || phase === "installing";
  const failed = phase === "downloadError" || phase === "installError";
  const notes = (info.notes ?? "").split(/\r?\n/)
    .map((line) => line.trim().replace(/^[-*•]\s+/, "").replace(/\*\*([^*]+)\*\*/g, "$1"))
    .filter((line) => line && !/^#|^\s*---/.test(line))
    .slice(0, 14).map((line) => line.slice(0, 260));

  return <Dialog.Root open={canShow && !deferred} onOpenChange={(open) => { if (!open && phase !== "installing") defer(); }}>
    <Dialog.Portal>
      <Dialog.Overlay className="desktop-update-backdrop" />
      <Dialog.Content className="desktop-update-dialog"
        onEscapeKeyDown={(event) => { if (phase === "installing") event.preventDefault(); }}
        onPointerDownOutside={(event) => event.preventDefault()}>
        <div className="desktop-update-dialog-banner" aria-hidden="true"><TicketIcon size={38} weight="fill" /></div>
        <Dialog.Title>{t("desktopUpdateTitle", { version: info.version })}</Dialog.Title>
        <Dialog.Description>{t("desktopUpdateDescription")}</Dialog.Description>
        {notes.length > 0 && <div className="desktop-update-notes">
          <p>{t("desktopUpdateNotes")}</p>
          <ul>{notes.map((note, i) => <li key={i}>{note}</li>)}</ul>
        </div>}
        {phase === "downloading" && (
          <div className="desktop-update-progress">
            <span role="status">{progress === null ? t("desktopUpdateDownloading") : t("desktopUpdateDownloadingPercent", { progress })}</span>
            <progress aria-label={t("desktopUpdateDownloading")} max={100} value={progress ?? undefined} />
          </div>
        )}
        {failed && <p className="desktop-update-error" role="alert">{t(phase === "downloadError" ? "desktopUpdateDownloadError" : "desktopUpdateInstallError")}</p>}
        <footer>
          <Dialog.Close asChild><Button type="button" variant="secondary" disabled={phase === "installing"}>{t("desktopUpdateLater")}</Button></Dialog.Close>
          <Button type="button" variant="default" onClick={() => void action()} disabled={active}>
            {phase === "downloadError" ? t("desktopUpdateRetry")
              : phase === "installing" ? t("desktopUpdateInstalling") : t("desktopUpdateRestart")}
          </Button>
        </footer>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}

export function DesktopUpdateHeaderAction({ controller }: { controller: Controller }) {
  const { t } = useI18n();
  const { update, deferred, action } = controller;
  if (!update || !deferred) return null;
  const { phase, info, progress } = update;
  const disabled = phase === "downloading" || phase === "installing";
  const label = phase === "downloading"
    ? (progress === null ? t("desktopUpdateDownloading") : t("desktopUpdateDownloadingPercent", { progress }))
    : phase === "installing" ? t("desktopUpdateInstalling")
    : phase === "downloadError" ? t("desktopUpdateRetry") : t("desktopUpdateRestart");
  return <button type="button" className="desktop-update-chip" data-update-phase={phase}
    aria-label={label} title={`${label} · v${info.version}`} disabled={disabled} onClick={() => void action()}>
    <span aria-hidden="true" className="desktop-update-chip-art"><TicketIcon size={23} weight="fill" /></span>
    <span className="desktop-update-chip-label">{label}<small>v{info.version}</small></span>
    <ArrowCounterClockwiseIcon size={14} aria-hidden="true" className="desktop-update-chip-arrow" />
  </button>;
}
