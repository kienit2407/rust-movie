# Watch player redesign

- **UI/UX Pro Max**: existing React/Tailwind design, consistent vector icon boxes, 44px primary controls, focus indicators, a keyboard seek control and mobile-first reflow.
- **Unslop / Unslop AI Design**: let the film own the screen; keep neutral chrome, one existing copper accent, role-based groups, real labels and nothing decorative in the controls.
- The video surface blocks parent panning only for touches that start inside the video; menu lists and the rest of the page remain scrollable. Swipes on the left adjust the image, on the right adjust the video volume. On browsers that reject scripted volume (e.g. iOS), use the device volume buttons. Embedded players keep their own controls.
- Desktop supports a separate episode pane. On touch, transport lives at the center, settings and fullscreen at the bottom. Timeline is an accessible range on all sizes. Optional playback settings are kept out of the main toolbar.
- There is no claimed intro time or Skip Intro shortcut. Normal 10-second transport and 15-second double-tap/keyboard skip remain.
- Source switching keeps a matching episode if present. Explicit deep links win over history; opening without an episode resumes the saved source, episode, and timestamp.
- Checks: `npm run typecheck`, `npm test`, `npm run lint`, `npm run build`. Google Chrome used synthetic HLS and an intercepted fallback iframe for the watch route; no real provider calls, install or deploy.
