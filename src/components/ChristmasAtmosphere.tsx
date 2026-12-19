import type { CSSProperties } from "react";
import "../styles/christmas-atmosphere.css";

const flakes = Array.from({ length: 48 }, (_, i) => {
  const foreground = i % 7 === 0;
  const period = 11 + (i * 7) % 13;
  const size = foreground ? 5 + i % 3 : 1.5 + (i % 5) * .6;
  return {
    "--flake-x": `${1 + ((i * 61 + 21) % 98)}%`,
    "--flake-size": `${size}px`,
    "--flake-period": `${period}s`,
    "--flake-phase": `-${period * ((i * 37) % 97) / 97}s`,
    "--flake-wind": `${(i % 2 ? -1 : 1) * (18 + (i * 19) % 70)}px`,
    "--flake-opacity": foreground ? .73 : .3 + (i % 6) * .085,
    "--flake-static-y": `${4 + ((i * 29 + 7) % 88)}%`,
  } as CSSProperties;
});

export function ChristmasAtmosphere({ theater }: { theater: boolean }) {
  return <div className="christmas-atmosphere" data-theater-snow={theater || undefined} aria-hidden="true">
    <div className="christmas-atmosphere__frost" />
    <div className="christmas-atmosphere__flakes">
      {flakes.map((style, i) => <i className="christmas-atmosphere__flake" key={i} style={style} />)}
    </div>
    {!theater && <>
      <div className="christmas-atmosphere__bough christmas-atmosphere__bough--left" />
      <div className="christmas-atmosphere__bough christmas-atmosphere__bough--right" />
    </>}
  </div>;
}

const bulbs = Array.from({ length: 27 }, (_, i) => {
  const x = 24 + 44 * i;
  const swag = (x % 400) / 400;
  const y = 6 + 23 * 4 * swag * (1 - swag);
  const [glass, halo] = [
    ["#fff2b8", "#ffa44d"],
    ["#ffcaa5", "#f56c55"],
    ["#d2f6cf", "#70d7a0"],
    ["#fff7d8", "#ffd38d"],
    ["#f4bdac", "#ec4a58"],
  ][i % 5];
  return { x, y, glass, halo, tilt: 10 * Math.cos(x / 63), phase: ((i * 3) % 11) / -1.5 };
});

export function ChristmasLights({ placement }: { placement: "header" | "footer" }) {
  return <div className="christmas-lights" data-christmas-lights={placement} aria-hidden="true">
    <svg viewBox="0 0 1200 60" preserveAspectRatio="xMidYMin slice" focusable="false">
      <path className="christmas-lights__wire" d="M0 6 Q200 52 400 6 Q600 52 800 6 Q1000 52 1200 6" />
      <path className="christmas-lights__reflection" d="M0 5 Q200 51 400 5 Q600 51 800 5 Q1000 51 1200 5" />
      {bulbs.map(({ x, y, glass, halo, tilt, phase }) =>
        <g transform={`translate(${x} ${y}) rotate(${tilt})`} key={x}>
          <path d="M0 0v5" stroke="#4e5e4e" strokeWidth="1.3" />
          <path d="M-2.7 4h5.4l-.35 3.2h-4.7z" fill="#786f50" />
          <g className="christmas-lights__bulb" style={{ "--light-phase": `${phase}s`, "--light-halo": halo } as CSSProperties}>
            <circle cx="0" cy="11" r="8.5" fill={halo} opacity=".16" />
            <path d="M-2.15 7h4.3c.08 1.35 1.3 2.6 1.3 4.4 0 2.1-1.55 3.7-3.45 3.7s-3.45-1.6-3.45-3.7C-3.45 9.6-2.23 8.35-2.15 7Z" fill={glass}/>
            <path d="M-.9 8.5c-1.2 1.1-1.35 2.2-1 3.05" stroke="#fff" strokeWidth=".75" strokeLinecap="round" opacity=".8" />
          </g>
        </g>)}
    </svg>
  </div>;
}
