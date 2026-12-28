<div align="center">
  <img src="assets/app-icon.png" width="112" alt="Rust Movie icon" />
  <h1>Rust Movie</h1>
  <p>Open-source movie streaming app for macOS, Windows, and the web. Desktop builds use Rust and Tauri v2.</p>
  <p><a href="https://rustmovie.cv/">Open the web app</a> · <a href="https://kienit2407.github.io/rust-movie/">Explore the interface</a> · <a href="https://github.com/kienit2407/rust-movie/releases/latest">Download</a></p>

  <a href="https://github.com/kienit2407/rust-movie/blob/main/LICENSE"><img src="https://img.shields.io/github/license/kienit2407/rust-movie?label=license&color=blue" alt="License: GPL-3.0" /></a>
  <a href="https://github.com/kienit2407/rust-movie/actions/workflows/ci.yml"><img src="https://github.com/kienit2407/rust-movie/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <a href="https://github.com/kienit2407/rust-movie/releases"><img src="https://img.shields.io/github/v/release/kienit2407/rust-movie" alt="Release" /></a>
  <img src="https://img.shields.io/badge/Rust-stable-orange?logo=rust" alt="Rust" />
  <img src="https://img.shields.io/badge/Tauri-v2-24C8DB?logo=tauri&logoColor=white" alt="Tauri v2" />
</div>

---

## Screenshots

Desktop and mobile web screenshots. The player uses sample footage, some catalog entries are illustrative, and comments use demo data. See the [changelog](CHANGELOG.md) for what changed.

| Desktop Home | Top 10 & Discovery |
| --- | --- |
| ![Full-width Home with glass navigation and color-tinted category cards](docs/screenshots/home.webp) | ![Ranked Top 10 posters and discovery rows](docs/screenshots/discovery.webp) |

| Movie Detail | Desktop Player | Mobile Home |
| --- | --- | --- |
| ![Movie detail and poster-backed playback sources](docs/screenshots/detail.webp) | ![Desktop player with episode jump, Watch Together, and Share](docs/screenshots/watch.webp) | <img src="docs/screenshots/mobile.webp" width="190" alt="Mobile Home with floating bottom navigation" /> |

| Feature film: direct language editions |
| --- |
| ![Movie detail with two poster-backed buttons that open the subtitle or dubbed edition directly](docs/screenshots/standalone-sources.webp) |

| Comments beneath the player |
| --- |
| ![Compact comments with a smaller GIF and the active Like state](docs/screenshots/watch-comments.webp) |

| Desktop: normal layout | Desktop: Theater mode |
| --- | --- |
| ![Player with sources, episodes, and recommendations beside the video](docs/screenshots/desktop-normal.webp) | ![Full-width Theater stage with no sidebar beside the video and the movie title visible below](docs/screenshots/desktop-theater.webp) |

| Desktop: short window |
| --- |
| ![At 1440×500, the complete 16:9 player, controls, and one-line movie title remain visible; the episode list stays alongside](docs/screenshots/desktop-short.webp) |

| Desktop: compact settings | Desktop: Ambient controls | Mobile: animated settings sheet |
| --- | --- | --- |
| ![Playback settings menu with a distinct icon for each option](docs/screenshots/player-settings.webp) | ![Ambient glow and its controls on desktop](docs/screenshots/player-ambient.webp) | <img src="docs/screenshots/player-ambient-mobile.webp" width="190" alt="Ambient controls in the animated mobile settings sheet" /> |

| Mobile: compact playback controls | Mobile: independently scrolling episodes | Mobile: mini player |
| --- | --- | --- |
| <img src="docs/screenshots/mobile-player.webp" width="190" alt="Compact playback controls and a fixed video above the scrolling watch details" /> | <img src="docs/screenshots/mobile-episodes.webp" width="190" alt="Episode list scrolls below the fixed video" /> | <img src="docs/screenshots/mobile-mini-player.webp" width="190" alt="Mini player docks at the lower right while browsing" /> |

| Desktop mini player | New Year | Lunar New Year |
| --- | --- | --- |
| ![Desktop mini player in the lower-right corner](docs/screenshots/desktop-mini-player.webp) | ![New Year 2027 decorative preview and countdown](docs/screenshots/festival-new-year.webp) | ![Vietnamese Lunar New Year preview with lanterns, blossoms and a goat mascot](docs/screenshots/festival-lunar-new-year.webp) |

Seasonal screenshots use an illustrative catalog in local preview; the active decoration is selected by the site operator.

[Explore the interactive interface tour on the project site.](https://kienit2407.github.io/rust-movie/#tour)

## Key Features

- **Native macOS & Windows experience** — Overlay traffic lights and a native macOS menu bar on macOS; persistent Windows minimize, maximize/restore, and close controls, including while watching in a window; full-width artwork and an overlay scrollbar that takes no layout space; `⌘K` / `Ctrl+K` Command Palette.
- **Rust-powered core** (`src-tauri`) — CORS-free KKPhim (`phimapi.com`) client with retries & TTL cache, HLS M3U8 parser, local SQLite storage for guest Favorites, guest Watch Progress, Search History and Settings, and a loopback OAuth listener.
- **Theater HLS video player** — `hls.js` + native WebKit HLS + fallback embed, cinematic backdrop, poster-backed source cards, grouped episodes with quick jump, cross-title watch history, quality/speed/timer selectors, optional automatic next-episode playback, fullscreen, lights-off mode, double-tap seek on mobile, desktop OSD keyboard shortcuts (`?` for the full list), and resume from viewing history.
- **Height-aware desktop player** — On the desktop app and desktop web, the normal 16:9 player shrinks with the available window height, keeping the playback controls and one line of the movie title visible without scrolling. The movie title appears directly below the video, followed by the episode/year/language badges. The sidebar absorbs available width (within a readable range); the two-column layout centers only when the viewport is much wider than the height allows. Long titles truncate with an ellipsis.
- **Desktop Theater mode** — On macOS, Windows, and supported desktop web layouts, select the **Nhà hát** icon next to Fullscreen to widen the stage while reserving space for the movie title. Sources and episodes stack under the film information, before comments. Select **Nhà hát** again to restore the sidebar without restarting the video. Mobile web does not show this toggle.
- **Compact comments** — On desktop, comments align with the player and sit close to the playback actions. Smaller GIFs keep the discussion readable. Liking or unliking a comment updates the icon and count immediately; if saving fails, the previous state is restored.
- **Guest and account libraries** — Guest favorites and watch progress stay on the current device (SQLite on desktop, browser storage on web). When signed in, the library is stored in Supabase by account across devices, without automatically merging guest history. Search history and app settings remain local; Google OAuth, comments and profile customization use Supabase.
- **Web mini player** — Keep watching while browsing. On mobile, drag the full player down: it shrinks continuously toward the lower-right corner while the content below fades. Tap the mini player to expand smoothly. On desktop web, use the mini-player icon or press `I` to minimize or restore with the same animated transition. Playback continues in the current tab; there is no separate Picture-in-Picture window.
- **Mobile web player** — The video stays fixed above the independently scrolling film details, episode list and comments. Tap the browser's native fullscreen control and rotate the device if needed. Unsupported orientation locking does not rotate the player with CSS. On both desktop and mobile web, Watch Together and Share sit below the video.
- **Watch Together** — Create a private room for 2, 3, or 10, share an invitation, choose seats, and chat during synchronized playback.
- **Ambient lighting** — Open the gear menu and choose **Ambient** to project colors from the edges of a supported video. Adjust intensity, spread, or blur, or use **Đặt lại** to restore the defaults. Ambient replaces, rather than overlays, the poster background; turning it off or using an unsupported source restores the poster. Available on desktop and mobile web.
- **Compact player settings** — A menu floats above the gear on desktop; mobile uses a smoothly animated bottom sheet. Desktop icon tooltips also appear on keyboard focus.
- **Feature film editions** — On a standalone movie's detail page, click the subtitle, dubbed, or narrated poster-backed source to play it directly. Standalone films no longer display episode numbers or auto-next controls. For an episodic series the source and episode selection remains unchanged.
- **Switch sources without losing your place** — Switching language editions of the same feature film, or streams of the same episode, carries over the current playback timestamp when the selected player supports seeking. A shorter edition is bounded by its duration; moving to a different episode starts from the beginning.
- **Episode endings** — With auto-next on, supported HLS episodes start playing after the four-second countdown without a second Play click. Replay still works with auto-next off.
- **Faster catalog navigation** — Web pages load their route code on demand; home rails show independently and a short-lived in-memory cache reuses navigation requests. Clear the API cache in Settings. Mobile catalog filters open in a bottom sheet with expandable sections; desktop Search opens an anchored menu without shifting results. Search pagination follows the selected interface language.
- **Seasonal decorations** — The site operator can switch between Christmas, New Year, Vietnamese Lunar New Year, and the undecorated interface. New Year has animated fireworks, falling confetti and a countdown that disappears at midnight in Vietnam; Lunar New Year has swaying blossoms, lanterns, festive couplets, a 2027 goat mascot and a homecoming banner. Decorations respect reduced-motion preferences.
- **12 built-in languages** — Vietnamese, English, Chinese, Japanese, Korean, Thai, Indonesian, French, German, Spanish, Russian, Hindi.

## Download & Installation

Grab the latest installer from [GitHub Releases](https://github.com/kienit2407/rust-movie/releases/latest) and check the size beside the exact file for your platform. Rust Movie uses the operating system's WebView (WKWebView on macOS, WebView2 on Windows); it does not ship a separate Chromium runtime.

The [project site](https://kienit2407.github.io/rust-movie/#download) shows the current Apple Silicon DMG download size from GitHub Releases. Installer sizes vary by version and platform.

**macOS 11+ (Apple Silicon `aarch64` & Intel `x86_64`)**

1. Download the `.dmg` for your architecture.
2. Open it and drag **Rust Movie** to Applications.

> **Gatekeeper note:** New macOS bundles are signed ad hoc, not notarized. Verify the installer against `SHA256SUMS.txt` on its release page. If macOS blocks the first launch, check System Settings → Privacy & Security → **Open Anyway**. If the app still reports damage, report the release and architecture rather than disabling Gatekeeper.

**Windows 10/11 (x64, WebView2)**

1. Download the `.exe` (NSIS) or `.msi` installer.
2. Run the installer.

> **SmartScreen note:** Windows may warn about an unrecognized app. Click **More info → Run anyway**.

## Updating

- **Desktop:** Install an updater-enabled build manually once. On a later signed release, the app shows what is new, downloads and verifies the package, and installs only when you choose **Restart to update**. Choose **Later** to keep the update action in the header. Public installers **v1.0.10 and newer** include the updater.
- **Same-version patches:** If you already have the same version installed, quit the app and reinstall the new installer from GitHub once. The updater only offers newer version numbers.
- **Web:** Open [rustmovie.cv](https://rustmovie.cv/). An eligible open tab reloads when the Home page is idle after a new deployment, not during playback or a watch party. The change notice is shown once for that build. A tab open from before this feature shipped needs one manual reload.
- **Current version:** See the footer in the app or on the web. [Desktop release signing setup](docs/desktop-updater-release.md) is for maintainers.

## Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `⌘K` / `Ctrl+K` | Open Command Palette |
| `⌘[` / `⌘]` or `Alt+←` / `Alt+→` | Back / Forward navigation |
| `⌘,` / `Ctrl+,` | Open Settings |
| `Space` / `K` | Play / Pause (hold Space to fast-forward) |
| `←` / `→` or `J` / `L` | Seek by the selected step (5, 10, or 15 seconds) |
| `↑` / `↓` | Volume up / down |
| `M` | Mute |
| `F` | Fullscreen |
| `I` | Minimize / restore the in-page mini player (desktop web) |
| `T` | Lights-off (theater dim) |
| `N` | Next episode |
| `0`–`9` | Jump to 0–90 % of duration |
| `?` | Toggle shortcuts panel |

On touch devices, a single tap toggles the player controls and a double tap on the left or right seeks by the step selected in Settings.

## Build from Source

Prerequisites:

- [Rust](https://rustup.rs/) (stable)
- Node.js 22+
- macOS: Xcode Command Line Tools · Windows: WebView2 Runtime + Visual Studio Build Tools

```sh
git clone https://github.com/kienit2407/rust-movie.git
cd rust-movie
npm install
npm run tauri dev      # run in development
npm run tauri build    # build release installers
cargo test             # Rust tests
npm test               # frontend tests
```

## Optional Supabase Configuration

The app runs fully offline in Guest mode. To enable cloud features:

1. Copy `.env.example` to `.env` and fill in your Supabase URL and anon key.
2. In your Supabase project, add `http://127.0.0.1:43821/auth/callback` to **Authentication → URL Configuration → Redirect URLs** (required for Google OAuth).

## Project Structure

```
rust-movie/
├── src-tauri/            # Rust core: KKPhim client, SQLite, OAuth listener
├── src/                  # Frontend (Tauri v2 webview UI)
├── macos/                # macOS-specific resources
├── windows/              # Windows-specific resources
├── docs/                 # Project site and screenshots
├── AGENTS.md              # When to ask about public documentation updates
└── .github/workflows/    # CI & release workflows
```

## Feedback & Contributing

Contributions, issues, and feature requests are welcome.

- [CONTRIBUTING.md](CONTRIBUTING.md) — how to contribute
- [SECURITY.md](SECURITY.md) — reporting vulnerabilities
- [GitHub Issues](https://github.com/kienit2407/rust-movie/issues) — bugs & feature requests
- Email: [trungkien24072005@gmail.com](mailto:trungkien24072005@gmail.com)

## License

Licensed under the GNU General Public License v3.0 (`GPL-3.0-or-later`) — see [LICENSE](LICENSE).

Rust Movie uses the public KKPhim catalog API; no media files are hosted by this repository.