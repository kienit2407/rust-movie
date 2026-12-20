# Watch player redesign

- **UI/UX Pro Max**: existing React/Tailwind design, consistent vector icon boxes, 44px primary controls, focus indicators, a keyboard seek control and mobile-first reflow.
- **Unslop / Unslop AI Design**: let the film own the screen; keep neutral chrome, one existing copper accent, role-based groups, real labels and nothing decorative in the controls.
- The video surface blocks parent panning only for touches that start inside the video; menu lists and the rest of the page remain scrollable. Swipes on the left adjust the image, on the right adjust the video volume. On browsers that reject scripted volume (e.g. iOS), use the device volume buttons. Embedded players keep their own controls.
- Desktop supports a separate episode pane. On touch, transport lives at the center, settings and fullscreen at the bottom. Timeline is an accessible range on all sizes. Optional playback settings are kept out of the main toolbar.
- There is no claimed intro time or Skip Intro shortcut. Normal 10-second transport and 15-second double-tap/keyboard skip remain.
- Source switching keeps a matching episode if present. Explicit deep links win over history; opening without an episode resumes the saved source, episode, and timestamp.
- Checks: `npm run typecheck`, `npm test`, `npm run lint`, `npm run build`. Google Chrome used synthetic HLS and an intercepted fallback iframe for the watch route; no real provider calls, install or deploy.

## ReUI follow-up

The Watch page uses the **ReUI/stock shadcn Radix Button** used by ReUI's official [button pattern](https://github.com/keenthemes/reui/blob/main/registry-reui/bases/radix/components/button/c-button-10.tsx) and ReUI's [Radix Badge](https://github.com/keenthemes/reui/blob/main/registry-reui/bases/radix/reui/badge.tsx). Following the [copy-and-own model](https://reui.io/docs/registry), only the native button/span paths and variants this screen uses are vendored in `src/components/reui/watch-primitives.tsx`. They use this app’s color and density tokens instead of installing a global theme; ReUI's MIT notice is in `docs/reui-license.txt`. Watch, comments and all app chrome use the local RustMovie icon registry: original SVG marks for precise controls, with generated WebP artwork for compatible display icons. Existing third-party brand marks are preserved.

The arrows around play/pause revisit distinct movies, while the episode panel has separate previous/next episode controls. The same movie's in-session checkpoint is updated when switching episodes or sources; following the arrows restores each visited movie with its own source, episode and playhead. Reopening a non-episodic title hides the episode panel and “Full” label; alternative sources still remain selectable.
