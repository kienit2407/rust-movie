// SmartImage: every poster/backdrop/avatar goes through this. It fades in on
// load (GPU-only opacity) and swaps to a dark branded placeholder on error —
// the browser's broken-image icon never shows.

import { useState, type JSX } from 'react';
import { Film } from 'lucide-react';

interface SmartImageProps {
  src: string;
  alt: string;
  className?: string;
  /** eager for above-the-fold hero art, lazy (default) elsewhere. */
  loading?: 'lazy' | 'eager';
}

export function SmartImage({ src, alt, className = '', loading = 'lazy' }: SmartImageProps): JSX.Element {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex items-center justify-center bg-[var(--bg-elevated)] ${className}`}
        aria-label={alt}
        role="img"
      >
        <Film className="h-8 w-8 text-white/15" aria-hidden />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading={loading}
      decoding="async"
      onLoad={() => setLoaded(true)}
      onError={() => setFailed(true)}
      className={`${className} transition-opacity duration-300 ease-[var(--ease-cinema)] ${loaded ? 'opacity-100' : 'opacity-0'}`}
    />
  );
}