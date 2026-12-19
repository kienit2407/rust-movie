export const PLAYBACK_SEEK_STEPS = [5, 10, 15] as const;
export type PlaybackSeekSeconds = typeof PLAYBACK_SEEK_STEPS[number];
export const DEFAULT_PLAYBACK_SEEK_SECONDS: PlaybackSeekSeconds = 10;

export function normalizePlaybackSeekSeconds(value: unknown): PlaybackSeekSeconds {
  return value === 5 || value === 10 || value === 15 ? value : DEFAULT_PLAYBACK_SEEK_SECONDS;
}
