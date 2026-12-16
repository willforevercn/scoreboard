# Changelog

All notable changes to the scoreboard. Versions follow the order of merged pull requests; dates are commit dates.

## 1.5.1 — 2026-12-16

### Changed
- Enlarged mobile touch targets for the bottom control strip, `SERVE` tags, top history button, and modal action buttons; moved the history button next to the top sets pill and cleaned up redundant `!important` overrides in favor of direct Tailwind sizing classes.
- Tapping the backdrop now closes the Settings, Match history, Reset confirmation, and Match summary dialogs.

### Fixed
- Follow-system portrait (stacked) mode no longer applies rotated-mode `vw` max-height caps to modals and the match history list.
- Reloading after a completed match that ended with swapped sides now restores player names by stable player id, preserving each player's digit colour.
- Hardened iOS Safari Web Speech API announcements: `speechSynthesis.cancel()` is only called while speech is speaking/pending, and active `SpeechSynthesisUtterance` instances are retained until `onend`/`onerror` to prevent WebKit GC mid-utterance.
- Undoing the 5th point in a deciding game (dropping both scores below 5) now reverts the automatic side swap and re-arms the 5-point trigger.
- `formatDateLabel` now computes "Yesterday" via calendar date arithmetic instead of subtracting 86,400,000 ms, avoiding DST transition bugs.
- Service worker (`scoreboard-v4`) now fetches with `cache: 'no-cache'` to bypass GitHub Pages' 10-minute HTTP cache on deploys, with `ignoreSearch: true` cache matching.
- Hardened `applySavedState()` against malformed/partial `localStorage` payloads and added `.gitattributes` to enforce LF line endings.

## 1.5.0 — 2026-12-03

### Added
- Match history: completed matches are saved automatically to `localStorage` (normalized by player id so side swaps stay accurate, preserved across `Reset`), and can be viewed from the new history button in the bottom control strip, grouped by local date with the most recent dates and matches first. Supports deleting individual entries and two-tap clearing of all history.

## 1.4.3 — 2026-12-03

### Fixed
- Match completion (`matchOver: true`) is now persisted to `localStorage`, so reloading after a finished match no longer offers to resume it.
- Scoreboard taps and `SERVE` tag clicks now work with a mouse on touch-capable laptops/tablets (`lastTouchEnd` deduplication instead of `'ontouchstart' in window`).
- Touch gesture detection eliminates the 10–30px tap dead zone, ignores horizontal swipes, and clears state on `touchcancel`.
- Shrinking match format (`Bo3`/`Bo5`/`Bo7`) below already-won sets is blocked mid-match.
- Legacy `stack` layout preferences are migrated to `auto` when resuming an in-progress match.
- Team name inputs allow text selection on iOS Safari, and Team 2's name in stacked portrait mode no longer overlaps the sets pill.
- Service worker adds a 3s fetch timeout for flaky networks and restricts HTML fallback to navigation requests.

## 1.4.2 — 2026-09-28

### Changed
- Layout setting renamed and clarified: **Force landscape** (default — the board is always side by side, self-rotating when the phone is upright) / **Follow system** (side by side when sideways, stacked top/bottom with the far player on top when upright). Same behaviour as 1.4.0's Rotate/Stack, with names that say what they do. Saved "Stack" preferences map to Follow system.
- On Android PWAs, Follow system releases the native orientation lock; Force landscape keeps it.

## 1.4.1 — 2026-09-28

### Fixed
- Selected option chips in Settings were unreadable (dark text on a dark chip: the `bg-white` utility lost to `bg-white/5` in the generated CSS). Selection now uses a dedicated `.opt.selected` rule.

### Changed
- Settings fits one landscape screen without scrolling: two-column layout, shorter labels, no helper text; Sound & voice is a single On/Off chip.
- Keep-screen-on is no longer a setting — the screen is kept awake automatically for the whole session.

### Removed
- The layout-diagnostics line in Settings (served its purpose).

## 1.4.0 — 2026-09-28

### Added
- Stacked layout for an upright phone (Settings → *When the phone is upright* → **Stack: far player on top**): halves top/bottom with a horizontal net, for a scorer standing at one end of the table. Side swaps become top/bottom swaps; swipes use the natural vertical axis. Default remains **Rotate board**. The choice is remembered.

## 1.3.1 — 2026-09-28

### Fixed
- Match-over (and other) dialogs were clipped when the app is self-rotated: their max-height was measured on the wrong axis. All dialogs now cap at 94% of the short axis in both compact modes, scroll if needed, and the summary uses tighter spacing so a 5-game Bo5 fits without scrolling.
- Match-over headline now puts the winner's games first (`Thomas wins 3 : 2`), matching the spoken result.
- **New match** / **Reset** now put the players back on their original sides; previously they stayed wherever the last match's automatic side changes had left them.

## 1.3.0 — 2026-09-28

### Changed
- New visual identity: the board is a table-tennis table. Both halves are ITTF blue with a white net line down the seam; the serving half is lit (`#1d4ed8`), the receiving half is deep navy (`#0f2557`) with its digit dimmed. Players are distinguished by digit colour — orange and white — instead of red/blue halves. Saved matches from 1.x are migrated (red→orange, blue→white).
- New app icon to match: a to-scale ITTF table (274×152.5, side/end lines, centre line, overhanging net) with an orange `7` and a white `5`, one per half. Generated by `scripts/make-icons.py`.

## 1.2.1 — 2026-09-27

### Changed
- Repo layout: icons moved to `assets/`, tooling to `scripts/` (`build.sh`, and a new `make-icons.py` that regenerates the icons from code). All references (HTML link tags, manifest, service-worker precache, CI) updated. No functional change.

## 1.2.0 — 2026-09-27

Truly offline, and a match can't be lost any more.

### Fixed
- Offline mode never actually worked: the service worker was registered from a `blob:` URL, which browsers reject (the failure was swallowed). It is now a real `sw.js` (network-first, cache fallback, precaches the app and icons).
- Wake lock silently dropped when you switched apps; it is now re-acquired when the page becomes visible again, and the toggle state is remembered.

### Added
- Match state is saved to `localStorage` after every change. On launch, an in-progress match offers **Continue / New match**; names, format, sound and screen-on preferences are always restored.
- Player names written in CJK are spoken in Mandarin inside the otherwise-English calls (`"5 - 3, 小明 Serve"`), by splitting each call into per-language speech segments.
- Real `manifest.webmanifest` and PNG icons (180 / 192 / 512): a top-down table with red/blue halves, net and ball.
- `test.js`: Node test suite that runs the app's real script against a DOM stub (serve rotation, swaps, deciding-game rule, announcement sequences, persistence). `node test.js`.
- `build.sh` to regenerate the inlined CSS, and a GitHub Actions workflow that runs the tests on every PR and rebuilds/commits the CSS to the PR branch when it's stale. MIT `LICENSE`.

### Changed
- No more runtime CDNs. Tailwind is pre-built (~14 KB) and inlined; the 11 icons are inline SVG. The page is a single self-contained file that renders instantly and works offline.
- Removed the +1 beep (the voice call is the feedback); the −1 correction still has its own tone.
- After the match is over the board is frozen; tapping a half re-opens the summary instead of silently adding points.
- Dead code removed: the unused stacked-portrait layout and `md:` breakpoints, the never-visible PWA tip in Settings, `getServingTeamId`.

## 1.1.4 — 2026-09-27

### Fixed
- The deciding-game side change at 5 points was performed but never announced: the per-point score call (interrupt mode) cancelled the "Change Sides" utterance. The swap call now goes first and that point's score call queues behind it.

## 1.1.3 — 2026-09-27

### Changed
- Added `index.html` that redirects to `universal_scoreboard_pwa.html`, so the app opens from the site root without typing the file name. Manifest `start_url` and the offline cache now point at the app file explicitly.

## 1.1.2 — 2026-09-26

### Fixed
- Black band along the far edge (right in landscape, bottom when self-rotated) in home-screen mode. With `apple-mobile-web-app-status-bar-style=black-translucent`, iOS sizes the web view 59pt short (the status-bar height) while anchoring it at the screen origin, so the far edge is native black that the page can't paint. Switched to the opaque `black` style, which lays the web view out below the status bar and lets it reach the screen edge; in landscape the status bar is hidden so the board is full-screen. (Existing home-screen icons must be re-added for the new style to take effect.)
- Installed app never picked up new versions: the service worker was cache-first. It is now network-first with cache fallback, and clears old caches on activate.

### Added
- Layout diagnostics line at the bottom of Settings (viewport, app size, screen, safe-area insets, scroll, orientation, browser/standalone).

## 1.1.1 — 2026-09-26

### Fixed
- Black band on the right after rotating back to real landscape, and flicker while rotating: the document is now pinned (`html, body { position: fixed; overflow: hidden }`) so the rotated container's oversized pre-transform box can't scroll the page sideways or trigger re-layouts mid-rotation. Scroll is also reset on every orientation change.

## 1.1.0 — 2026-09-26

### Added
- Forced landscape: when the viewport is portrait (rotation lock on, phone lying flat) the app rotates itself 90° and swaps its dimensions, so the board is always shown landscape. Tap/swipe gestures are remapped to the rotated axis. Manifest `orientation: landscape` and a best-effort `screen.orientation.lock()` for Android PWAs.

## 1.0.0 — 2026-09-26

First stable release. Distance-readable redesign: the screen is now meant to be read by both players from across the table.

### Changed
- Dark theme. Each half is filled by one giant digit (`min(34vw, 74vh)` in landscape).
- The serving half lights up in its colour (red / blue); the receiving half stays dark. This replaces the serve icon entirely.
- Removed the top header and the `−` / `+ Score` button row. Scoring is tap / swipe up (+1) and swipe down (−1).
- Controls (Reset, Swap Sides, Settings) are three small translucent buttons floating over the bottom of the centre seam; the `Game · 11 PTS · BoN` caption was dropped.
- Halves run edge to edge under the notch / Dynamic Island in landscape; only corner labels respect the safe area.
- Sets shown as a single `2 : 1` pill at the top centre. Sets are display-only (no manual +/−).
- Team names moved to the outer top corners; a faint `SERVE` tag in each bottom corner lets the scorer override who is serving.
- Sound & voice and Keep screen on moved into Settings. All dialogs (game win, match over, reset, settings) restyled to match.

### Added
- Voice call on every point: score with the server's number first, then who serves (`"7 - 5, Percy Serve"`). Rapid scoring interrupts stale calls.
- Voice on game win (`"Percy wins Game 2, 11 - 8"`), on new game (games score → `"Change Sides"` → `"0 - 0, Li Serve"`), and on match end (`"Match over, Percy wins, 3 - 1"`).
- Automatic side swap after every game, and at 5 points in the deciding game.
- Serve indicator uses the team's name rather than "Change Serve".

### Removed
- Beep tones for serve / side changes (replaced by speech); the ping-pong ball / paddle icons.

## 0.5.0 — 2026-09-22 (#4)

### Removed
- Configurable target score. Games are always to 11, win by 2.

## 0.4.0 — 2026-09-22 (#3)

### Added
- Match format setting: best of 3 / 5 / 7 (default Bo5). Header shows the current format.

### Removed
- Team colour picker and the countdown timer.

### Fixed
- Settings dialog overflowing on phones in landscape.

## 0.3.0 — 2026-09-22 (#2)

### Added
- Tap the serve badge to manually set who serves (e.g. first server of game 1).
- Match summary shows team names once as a table header instead of on every row.
- Landscape-phone layout: side-by-side halves, compact spacing, safe-area insets for the notch.

### Fixed
- Swap Sides now carries the serve with the player instead of leaving it on the same side of the screen.
- Game history is recorded by a stable team id, so the match summary stays correct when sides are swapped mid-match (previously a game could be attributed to the wrong player).

## 0.2.0 — 2026-09-22

### Changed
- UI text switched to English.

## 0.1.0 — 2026-09-21 / 22 (#1)

- Initial single-file PWA scoreboard: two team cards, tap/swipe scoring, sets, timer, colour themes, service rotation, game-win confirmation and match summary.
- README added.
