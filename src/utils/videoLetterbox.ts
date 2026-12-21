export function isVideoLetterbox(video: HTMLVideoElement | null, clientY: number): boolean | null {
  if (!video || !video.videoHeight || !video.videoWidth) return null;
  if (getComputedStyle(video).objectFit !== "contain") return false;
  const rect = video.getBoundingClientRect();
  const pictureHeight = Math.min(rect.height, rect.width * video.videoHeight / video.videoWidth);
  const margin = (rect.height - pictureHeight) / 2;
  return margin > 2 && clientY >= rect.top && clientY <= rect.bottom &&
    (clientY < rect.top + margin || clientY > rect.bottom - margin);
}
