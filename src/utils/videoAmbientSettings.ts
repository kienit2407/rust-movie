export type VideoAmbientSettings = {
  enabled: boolean;
  strength: number;
  spread: number;
  blur: number;
};

export const VIDEO_AMBIENT_STORAGE = "rustmovie:video-ambient:v1";
export const DEFAULT_VIDEO_AMBIENT: VideoAmbientSettings = {
  enabled: false,
  strength: 55,
  spread: 50,
  blur: 55,
};

export function readVideoAmbientSettings(raw: string | null): VideoAmbientSettings {
  if (!raw) return { ...DEFAULT_VIDEO_AMBIENT };
  try {
    const value = JSON.parse(raw) as Partial<VideoAmbientSettings> | null;
    const number = (key: "strength" | "spread" | "blur") => {
      const field = value?.[key];
      return typeof field === "number" && Number.isFinite(field)
        ? Math.max(0, Math.min(100, Math.round(field))) : DEFAULT_VIDEO_AMBIENT[key];
    };
    return {
      enabled: value?.enabled === true,
      strength: number("strength"),
      spread: number("spread"),
      blur: number("blur"),
    };
  } catch { return { ...DEFAULT_VIDEO_AMBIENT }; }
}
