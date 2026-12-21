import { useEffect, useState, type ReactNode, type SVGProps } from "react";
import { rustMovieArt } from "./rust-movie-icon-art";

type IconName = keyof typeof rustMovieArt;

// Files are only referenced when real generated artwork exists at build time.
// SVG stays the outer sizing/accessibility layer; these paints are raster WebP.
const generatedArt = import.meta.glob<string>("../assets/rustmovie-icons/*.webp", {
  eager: true, import: "default", query: "?url&no-inline",
});
const rasterPreferred = new Set<IconName>([
  "armchair", "film", "slate", "ticket", "history", "practice", "review",
  "notifications", "bubble", "comment", "conversation", "flame", "bars",
  "monitor", "television", "microphone", "sticker", "captions", "bookmark",
  "home", "search", "user", "users", "mail", "database", "layers", "like",
]);

// These silhouettes hold at 16px; dense sticker details stay 18px and up.
const rasterCompact = new Set<IconName>([
  "armchair", "film", "slate", "ticket", "practice", "notifications", "home", "search",
  "user", "users", "bookmark", "mail", "database", "like",
]);

// These two have large color blocks and are used exclusively in compact labels.
const rasterTiny = new Set<IconName>(["layers", "comment"]);

function rasterFor(name: IconName, size: number | string, className: string, selected: boolean) {
  if (!rasterPreferred.has(name) || (name === "like" && !selected)) return undefined;
  const px = typeof size === "number" ? size : /^\d+(?:\.\d+)?(?:px)?$/.test(size) ? parseFloat(size) : 0;
  const classSizes = [...className.matchAll(/(?:^|\s)(?:size|h|w)-(\d+(?:\.\d+)?)(?=\s|$)/g)];
  const safe = Math.min(px, ...classSizes.map((match) => Number(match[1]) * 4));
  return safe >= (rasterTiny.has(name) ? 14 : rasterCompact.has(name) ? 16 : 18) ? generatedArt[`../assets/rustmovie-icons/${name}.webp`] : undefined;
}

const rasterLoads = new Map<string, Promise<boolean>>();

function loadRaster(href: string) {
  const saved = rasterLoads.get(href);
  if (saved) return saved;
  const pending = new Promise<boolean>((resolve) => {
    const probe = new Image();
    probe.onload = () => resolve(true);
    probe.onerror = () => resolve(false);
    probe.src = href;
  });
  rasterLoads.set(href, pending);
  void pending.then((loaded) => { if (!loaded) rasterLoads.delete(href); });
  return pending;
}

function RasterPaint({ href, fallback }: { href: string; fallback: ReactNode }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let current = true;
    void loadRaster(href).then((available) => { if (current) setReady(available); });
    return () => { current = false; };
  }, [href]);
  // A hidden <svg><image> is not guaranteed to emit a load event across render
  // modes. Decode the resource first so the vector stays visible until it is ready.
  return ready
    ? <image href={href} width={24} height={24} preserveAspectRatio="xMidYMid meet" onError={() => setReady(false)} />
    : fallback;
}

type IconProps = Omit<SVGProps<SVGSVGElement>, "name"> & {
  size?: number | string;
  weight?: "thin" | "light" | "regular" | "bold" | "fill" | "duotone";
  mirrored?: boolean;
};

export default function Icon({ name, size = 24, weight = "regular", className = "", mirrored = false,
  strokeWidth, fill, children, ...props }: IconProps & { name: IconName }) {
  const { filled, shade, line, outline } = rustMovieArt[name];
  const selected = weight === "fill" || fill === "currentColor" || className.split(/\s+/).some((token) => token === "fill-current");
  const displayFilled = !outline || selected ? filled : undefined;
  const displayLine = outline && !selected ? outline : line;
  const named = props["aria-label"] || props["aria-labelledby"];
  const raster = rasterFor(name, size, className, selected);
  const vector = <>
    {shade && <path d={shade} fillRule="evenodd" opacity={weight === "fill" ? ".68" : ".47"} />}
    {displayFilled && <path d={displayFilled} fillRule="evenodd" />}
    {displayLine && <path d={displayLine} fill="none" stroke="currentColor" strokeWidth={strokeWidth ?? (weight === "bold" ? 2.4 : weight === "light" ? 1.6 : weight === "thin" ? 1.25 : 2)}
      strokeLinecap="round" strokeLinejoin="round" />}
  </>;
  return <svg width={size} height={size} viewBox="0 0 24 24" fill={fill ?? "currentColor"} focusable={false}
    aria-hidden={named ? undefined : true} role={named ? "img" : undefined} {...props}
    data-rust-icon={name} className={`rust-icon ${className}`.trim()}>
    <g transform={mirrored ? "translate(24 0) scale(-1 1)" : undefined}>
      {raster ? <RasterPaint key={raster} href={raster} fallback={vector} /> : vector}
    </g>
    {children}
  </svg>;
}

function makeIcon(name: IconName) {
  return function RustMovieIcon(props: IconProps) { return <Icon name={name} {...props} />; };
}

// Compatibility names keep existing controls, accessibility and motion untouched.
export const AlertTriangle = makeIcon("warning");
export const Bell = makeIcon("notifications");
export const Bookmark = makeIcon("bookmark");
export const Camera = makeIcon("camera");
export const Check = makeIcon("check");
export const CheckCheck = makeIcon("checkAll");
export const CheckCircle2 = makeIcon("success");
export const ChevronDown = makeIcon("caretDown");
export const ChevronLeft = makeIcon("caretLeft");
export const ChevronRight = makeIcon("caretRight");
export const Clock = makeIcon("clock");
export const Cloud = makeIcon("cloud");
export const CloudOff = makeIcon("cloudOff");
export const Compass = makeIcon("practice");
export const Copy = makeIcon("copy");
export const Database = makeIcon("database");
export const ExternalLink = makeIcon("external");
export const FilterIcon = makeIcon("filter");
export const Film = makeIcon("film");
export const Flag = makeIcon("flag");
export const Github = makeIcon("github");
export const Globe = makeIcon("globe");
export const HardDrive = makeIcon("hardDrive");
export const Heart = makeIcon("heart");
export const HeroWatchIcon = makeIcon("heroWatch");
export const HeroInfoIcon = makeIcon("heroInfo");
export const HeroFavoriteIcon = makeIcon("heart");
export const TrailerIcon = makeIcon("trailer");
export const History = makeIcon("history");
export const Home = makeIcon("home");
export const Info = makeIcon("info");
export const Layers = makeIcon("layers");
export const LayoutGrid = makeIcon("grid");
export const Loader2 = makeIcon("loading");
export const LogIn = makeIcon("signIn");
export const LogOut = makeIcon("signOut");
export const Mail = makeIcon("mail");
export const Maximize2 = makeIcon("expand");
export const Menu = makeIcon("menu");
export const MessageSquare = makeIcon("comment");
export const Minimize2 = makeIcon("contract");
export const Minus = makeIcon("minus");
export const MonitorPlay = makeIcon("monitor");
export const Play = makeIcon("play");
export const Plus = makeIcon("plus");
export const RotateCcw = makeIcon("replay");
export const RotateCw = makeIcon("refresh");
export const Search = makeIcon("search");
export const SearchX = makeIcon("searchOff");
export const Settings = makeIcon("settings");
export const Share2 = makeIcon("share");
export const Sparkles = makeIcon("updates");
export const Trash2 = makeIcon("trash");
export const Tv = makeIcon("television");
export const UserRound = makeIcon("user");
export const X = makeIcon("close");
export const ArmchairIcon = makeIcon("armchair");
export const ArrowCounterClockwiseIcon = makeIcon("replay");
export const ArrowDownIcon = makeIcon("down");
export const ArrowLeftIcon = makeIcon("left");
export const ArrowRightIcon = makeIcon("right");
export const ArrowUpRightIcon = makeIcon("upRight");
export const ArrowsInIcon = makeIcon("contract");
export const ArrowsInSimpleIcon = makeIcon("contract");
export const ArrowsOutIcon = makeIcon("expand");
export const ArrowsOutSimpleIcon = makeIcon("expand");
export const CaretDownIcon = makeIcon("caretDown");
export const CaretLeftIcon = makeIcon("caretLeft");
export const CaretRightIcon = makeIcon("caretRight");
export const CaretUpIcon = makeIcon("caretUp");
export const ChartBarIcon = makeIcon("bars");
export const ChatCircleIcon = makeIcon("bubble");
export const ChatCircleTextIcon = makeIcon("conversation");
export const CheckIcon = makeIcon("check");
export const ClockIcon = makeIcon("clock");
export const ClosedCaptioningIcon = makeIcon("captions");
export const FilmSlateIcon = makeIcon("slate");
export const FilmStripIcon = makeIcon("film");
export const FlagIcon = makeIcon("flag");
export const FlameIcon = makeIcon("flame");
export const GitCommitIcon = makeIcon("gitCommit");
export const HardDrivesIcon = makeIcon("hardDrive");
export const HeartIcon = makeIcon("heart");
export const HeartStraightIcon = makeIcon("heart");
export const HouseIcon = makeIcon("home");
export const LinkIcon = makeIcon("link");
export const ListBulletsIcon = makeIcon("ledger");
export const ListChecksIcon = makeIcon("review");
export const LockSimpleIcon = makeIcon("lock");
export const LockSimpleOpenIcon = makeIcon("lockOpen");
export const MagnifyingGlassIcon = makeIcon("search");
export const MicrophoneStageIcon = makeIcon("microphone");
export const MoonIcon = makeIcon("moon");
export const PaperPlaneTiltIcon = makeIcon("send");
export const PauseIcon = makeIcon("pause");
export const MiniPlayerIcon = makeIcon("miniPlayer");
export const PlayIcon = makeIcon("play");
export const SignOutIcon = makeIcon("signOut");
export const SkipBackIcon = makeIcon("skipBack");
export const SkipForwardIcon = makeIcon("skipForward");
export const SlidersHorizontalIcon = makeIcon("sliders");
export const SmileyStickerIcon = makeIcon("sticker");
export const SpeakerHighIcon = makeIcon("volume");
export const SpeakerSlashIcon = makeIcon("mute");
export const StarIcon = makeIcon("star");
export const SunIcon = makeIcon("sun");
export const ThumbsUpIcon = makeIcon("like");
export const TicketIcon = makeIcon("ticket");
export const TimerIcon = makeIcon("timer");
export const TrashIcon = makeIcon("trash");
export const UsersThreeIcon = makeIcon("users");
export const XIcon = makeIcon("close");
