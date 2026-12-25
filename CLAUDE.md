# Layout Fixer — Project Context

A cross-browser extension (Manifest V3) that converts text typed with the **wrong
keyboard layout** between Arabic and English.

```
hgsghl ugd;l   →  السلام عليكم
اثممخ          →  hello
```

---

## 1. Problem

People who type in both Arabic and English often forget to switch the keyboard layout.
They type a full sentence, see gibberish, delete it, switch the layout, and type it
again — many times a day in Gmail, WhatsApp Web, Slack, search boxes, and so on.
Existing layout fixers are mostly desktop apps or target Russian/Hebrew; there is no
simple, reliable in-browser option for Arabic.

## 2. Target users

- Arabic speakers who type in both languages (students, office workers, developers)
- Later: Persian, Urdu, Hebrew, and Russian users (same mechanism, different maps)

## 3. Scope (v1.0 — Arabic ⇄ English only)

| # | Feature | Status |
|---|---------|--------|
| F1 | Select text → `Alt+Shift+F` (`⌥⇧F` on macOS) → replaced in place | ✅ |
| F2 | Right-click → "Fix keyboard layout" | ✅ |
| F3 | Auto-detect direction (en→ar / ar→en) | ✅ |
| F4 | Nothing selected → fix the mistyped words before the caret (inputs, textareas and rich editors); inputs fall back to the whole field | ✅ |
| F5 | Undo with `Ctrl/Cmd+Z` in inputs, textareas and rich editors (all via `execCommand('insertText')`) | ✅ |
| F6 | Read-only text / uneditable editors → copy fixed text + show it in a toast | ✅ |
| F7 | Popup: paste-and-fix box, direction override, copy, live shortcut display | ✅ |
| F8 | UI in English and Arabic (RTL), light/dark, touch-friendly | ✅ |
| F9 | Settings page: Arabic layout (Automatic / PC / Mac), shortcut, on-page messages, privacy | ✅ |
| F10 | Popup and on-page fixing use the saved layout; settings sync live between pages | ✅ |
| F11 | Selection button (like a translator icon): select text → button → pick a language with preview. **Opt-in** setting, off by default; asks for optional site access when turned on | ✅ |
| F12 | Language pair setting (two different languages). v1 offers Arabic + English only | ✅ |
| F13 | Switch the keyboard layout after an in-place fix, through Layout Fixer for desktop (native messaging). **Opt-in**, off by default; asks for the optional `nativeMessaging` permission | ✅ |
| F14 | Typing hint: pause after ≥ 2 mistyped words → the corrected text appears next to them → click to apply. Never changes text by itself. **Opt-in**, off by default; shares F11's optional site access | ✅ |

**Not in v1:** Google Docs (canvas — toast fallback only),
extra languages/layouts, Safari.

---

## 4. Supported platforms — consider ALL of these in every change

| Browser | OS | Build | Notes |
|---------|----|-------|-------|
| Chrome, Edge, Brave, Opera, Vivaldi | Windows, macOS, Linux, ChromeOS | `dist/chrome` | Service-worker background |
| Firefox (desktop) ≥ 140 | Windows, macOS, Linux | `dist/firefox` | Event-page background (`background.scripts`), gecko id |
| Firefox for Android ≥ 142 | Android | `dist/firefox` | **No `commands` or `contextMenus`** — popup is the only UI, opens full-page |
| Safari | macOS, iOS | — | Not yet (needs Xcode wrapper) |

### Cross-platform checklist (apply to every feature and fix)

- **APIs:** treat `chrome.commands` and `chrome.contextMenus` as optional (Firefox Android).
  Use only APIs available in both Chromium and Firefox MV3, or guard them.
- **Manifest:** add fields in `src/manifest.ts` for *both* targets; the manifest tests must pass
  for each. No install-time host permissions or `<all_urls>`: core features use `activeTab` +
  on-demand injection; site access is only ever `optional_host_permissions`, requested when the
  user opts in (see the active plan).
- **Shortcuts:** never hardcode "Alt+Shift+F" in UI. Read the live binding with
  `chrome.commands.getAll()` and render with `formatShortcut()` (macOS symbols vs key names).
  Browser settings pages differ: `chrome://`, `edge://`, `opera://`, Firefox `openShortcutSettings()`.
- **Keyboard layouts:** PC and Mac variants differ per language (e.g. `ar-pc` vs `ar-mac`) — ship
  each as its own layout generated from OS data; never edit one to fit another.
- **Text:** iterate by code point (`Array.from`), never by UTF-16 unit. Use `dir="auto"` for any
  user text. Use CSS logical properties (`inset-inline`, `margin-inline`, `padding-inline`).
- **i18n:** every user-visible string goes through `t()` and exists in both
  `public/_locales/en` and `public/_locales/ar` (a test enforces identical keys).
  UI direction comes from the locale's own `textDirection` message, not `@@bidi_dir`.
- **Fonts:** system fonts only, never bundled: SF Pro / SF Arabic on Apple devices, Segoe UI on
  Windows, Noto Sans Arabic on Linux, ChromeOS and Android (`--lf-font`). Set typography on `body` —
  Chromium's default extension stylesheet overrides values inherited from `:root`. The logo PNGs
  are drawn with IBM Plex Sans Arabic (`@fontsource`, OFL) because SF's license excludes artwork.
- **Design language:** Apple Human Interface Guidelines — see `docs/design-system.md`. Apple blue
  accent (`--lf-accent` fills, `--lf-link` for text), grouped lists on gray in settings, gray-fill
  secondary buttons, translucent blurred material for on-page UI, solid logo. No gradients, no
  emoji as icons (use `src/ui/icons.tsx`). Every color, size and duration is a token in
  `src/ui/tokens.css`; pages get it via `theme.css`, shadow roots via `tokens.css?inline`.
  `src/ui/design-tokens.test.ts` fails on any hex color or bundled font outside that file.
- **Input:** support mouse, keyboard and touch. Touch targets ≥ 44px under `(pointer: coarse)`.
  Visible `:focus-visible` outlines. Respect `prefers-reduced-motion` and `prefers-color-scheme`.
- **Pages:** content script runs in all frames — only the focused frame may act.
  Toast UI lives in a shadow root so page CSS can't break it; never use `innerHTML` with page text.
- **Settings:** read only through `loadSettings()` / `useSettings()`; `parseSettings()` re-validates
  every field (storage is shared and synced, so it's untrusted). New settings need a default, a
  validator, a test, both locales, and an e2e check that they take effect.
- **Restricted pages** (`chrome://`, Web Store, addons.mozilla.org) reject injection — fail silently
  with a `console.warn`, never throw.

---

## 5. How it works

- **Physical-key model** (`packages/core/src/`, pure, no DOM): every layout in `packages/core/src/layouts/` maps
  `KeyboardEvent.code` keys (`KeyQ`, `Semicolon`, …) to `[base, shift]` output. `convertBetween(text,
  from, to)` finds the keystroke each character came from in `from` and types it on `to`, so any
  layout converts to any other. Longest match first (lam-alef `لا` is one key on PC). ASCII typed on
  a non-Latin layout is kept as real punctuation; `aliases` read Arabic-Indic digits as digit keys.
  `detectScript()` picks the majority script (Latin on ties). `convert()` / `fix()` are what every app calls:
  they retype only the words typed on the wrong layout (see below); `convertBetween()` stays literal.
- **Mixed text** (`packages/core/src/detect/`, plan: `docs/plans/2026-10-14-mixed-text-detection.md`):
  `chunks.ts` splits text into words (URLs, addresses and words with digits are protected), `judge.ts` reads each
  word as typed and retyped on the other layout and compares letter-pair scores from `score.ts` (plus a list of
  common short words); unsure words follow their same-script neighbours. If no word is mistyped, `fix()` converts
  everything, as before. `fix().direction` is where most converted letters went — the language to switch the
  keyboard to. `model.ts` is **generated** from FrequencyWords (CC BY-SA 4.0, see `NOTICE`) by
  `pnpm --filter @layout-fixer/core run model`; never edit it by hand. `accuracy.test.ts` holds the detector to ≥ 95 %
  caught and ≤ 1 % false alarms on held-out words for both Arabic layouts — re-run it after any change to the
  margins, the edge punctuation rules or the model.
- **Layouts:** `en-us`, `ar-pc` (Windows 101 = macOS Arabic-PC = Linux XKB), `ar-mac` (macOS default
  "Arabic"). Each is generated from real OS data in `layouts/fixtures/` and verified by
  `layouts.test.ts`. To add one: dump the fixture (`packages/core/scripts/dump-macos-layout.swift`), generate the
  keys (`packages/core/scripts/generate-layout.py`), add metadata, register it in `layouts/index.ts`, map its test fixture.
  Never hand-edit key data without regenerating from a fixture.
- **Known ambiguity (PC only):** `ل`+`ا` from keys `g`+`h` is identical to the `b` key's `لا`; we read it as `b`.
- **Content script** (`src/content/`): inputs, textareas and `contenteditable` all insert via
  `execCommand('insertText')` so the browser records undo (fields fall back to `setRangeText` + a
  bubbling `input` event if it's unavailable); read-only/uneditable targets → copy + toast.
  With nothing selected, `mistypedTailStart()` (core `detect/tail.ts`) finds the mistyped words that end at the caret
  (a caret inside a word counts from the word's end). Fields slice their value; rich editors use `src/content/caret.ts`:
  it reads the caret's block (`<br>` as a newline), then extends the selection backward with `Selection.modify` one
  grapheme at a time — so it moves through the editor's own text like arrow keys — and gives up, caret restored,
  if the selected text doesn't match what it read.
  Page scripts are imported with `?iife`, so each is one self-contained classic script with no
  loader; `*.entry.ts` files only call `onExecute()`, keeping the logic importable by unit tests.
- **Background** (`src/background/handlers.ts`): context menu + command → `scripting.executeScript`
  on the active tab. Takes the extension API and dependencies as parameters so it's unit-testable.
- **Selection button:** `src/content/selection-button.ts` (started by `selection-button.entry.ts`) + `src/content/selection/`
  (read selection, menu options, placement, shadow-DOM UI). Registered on `<all_urls>` by
  `src/background/selection-script.ts` only while this setting or the typing hint is on **and** optional site access is
  granted; re-synced on install, startup, settings and permission changes, and injected into
  already-open tabs. Revoking access in the browser turns both settings off. Its UI never takes focus
  (mousedown/pointerdown `preventDefault`) so the page selection survives the click.
- **Typing hint:** `src/content/typing-hint.ts`, in the same page script. After a pause in typing, `typed-tail.ts` reads the
  mistyped words before the caret (≥ 2, never in password, one-time-code or card fields) and `typing-hint-ui.ts` shows
  the fix. Applying it re-reads the text first, because `fixActiveElement()` converts the whole field when no
  mistyped words are left. Undo and IME composition don't trigger it.
- **Language pair:** `packages/core/src/languages.ts` lists pairable languages (v1: `ar`, `en`);
  `settings.languages` is always two different known codes.

---

## 6. Project structure & commands

A pnpm workspaces monorepo ([install pnpm](https://pnpm.io/installation); the version is pinned in `package.json`). Extension paths in this file (`src/`, `e2e/`, `public/`, `build/`)
are relative to `apps/extension/`. Apps import the core by subpath (`@layout-fixer/core/converter`,
`/languages`, `/layouts`, `/links` — the public URLs every About/Support section uses); it ships TypeScript source that each app's bundler compiles. The core
must stay free of DOM and browser APIs so every app (extension, and the planned desktop app) can use it.

```
layout-fixer/
├── package.json                  # workspace root: Biome + scripts that forward to workspaces
├── biome.json                    # one lint/format config for the whole repo
├── packages/core/                # @layout-fixer/core — its own tests and 90/85 coverage thresholds
│   ├── src/                      # converter, scripts, languages, layouts/ (+ OS fixtures) — pure
│   └── scripts/                  # dump-macos-layout.swift, generate-layout.py
├── packages/ui/                  # @layout-fixer/ui — tokens.css, theme.css, grouped.css, icons, ShortcutKeys, AboutSection
├── apps/promo-video/             # Remotion promo video; imports packages/core; not a workspace
├── apps/desktop/                 # @layout-fixer/desktop — Tauri 2 app (plan: docs/plans/2026-09-26-desktop-app.md)
│   ├── src/                      # React Settings window + platform/ (validated settings, OS detection)
│   └── src-tauri/                # Rust: tray menu, single instance, window lifecycle, capabilities/
├── apps/landing/                 # @layout-fixer/landing — layoutfixer.dev: Next.js static export, en + ar, own ESLint + TS 6
│   └── deploy/                   # Docker/nginx files + deploy.sh; CI deploys main via deploy-landing.yml
└── apps/extension/               # @layout-fixer/extension
    ├── src/
    │   ├── manifest.ts           # buildManifest('chrome' | 'firefox')
    │   ├── platform/                 # shortcut formatting, OS detection, i18n, settings (validated storage)
    │   ├── background/           # handlers.ts (logic) + service-worker.ts (entry)
    │   ├── content/              # *.entry.ts (injected IIFEs), content-script, selection-button, replace, toast
    │   ├── popup/                # React popup + components
    │   ├── options/              # React settings page (options_ui, opens in a tab)
    │   ├── ui/                   # tokens.css (design tokens), theme.css, icons, hooks, components
    │   └── shared/constants.ts
    ├── public/_locales/{en,ar}/  # translations
    ├── public/icons/             # generated by scripts/generate-icons.py
    ├── e2e/                      # Playwright tests against the real built extension
    └── vite.config.ts            # --mode chrome | firefox | e2e
```

> Entry files must have **unique basenames** — CRXJS confused two `index.ts` entries and loaded
> the content script as the service worker (caught by e2e).
>
> **Nothing is web-accessible.** Any file listed in `web_accessible_resources` can be fetched by
> every website at a fixed URL, which reveals that the extension is installed. Page scripts are
> self-contained IIFEs, and `build/strip-web-accessible-resources.ts` removes the entries CRXJS adds
> for them. The e2e privacy test fails if anything becomes web-accessible again.

```bash
# From the repository root:
pnpm run dev             # Chromium dev build with HMR → load apps/extension/dist/chrome unpacked
pnpm run dev:firefox     # Firefox dev build → about:debugging → Load Temporary Add-on → dist/firefox/manifest.json
pnpm run build           # typecheck + dist/chrome + dist/firefox
pnpm test                # unit + DOM tests (Vitest), every workspace
pnpm run test:coverage   # with thresholds (lines/functions/statements 90%, branches 85%)
pnpm run test:e2e        # builds dist/e2e and runs Playwright in real Chromium
pnpm run lint:firefox    # web-ext lint (AMO validation)
pnpm run lint            # Biome: lint + format check (pnpm run lint:fix to apply)
pnpm run check           # everything above — run before every commit (Turborepo skips tasks whose inputs did not change; add --force to rerun all)
pnpm run store:screenshots  # store images (en + ar) rendered on Linux via Docker
pnpm run playground      # local test page (http://localhost:4321) for docs/testing/manual-checklist.md
pnpm run package:chrome  # zip for Chrome Web Store / Edge Add-ons
pnpm run package:firefox # zip for addons.mozilla.org
pnpm run icons           # regenerate icons (Python + Pillow, macOS fonts)
python3 packages/core/scripts/generate-layout.py <macOS id> <layout id>   # key data from a fixture
pnpm --filter @layout-fixer/core run <script>    # run a script in one workspace (typecheck, test, …)
pnpm run desktop:dev     # desktop app with hot reload (needs Rust: rustup.rs)
pnpm run desktop:build   # desktop installers in apps/desktop/src-tauri/target/release/bundle
pnpm run check:desktop   # desktop typecheck, tests + coverage, web build (Rust: cargo fmt/clippy/test in src-tauri)
pnpm run landing:dev     # website at http://localhost:3000
pnpm run check:landing   # website lint (ESLint), typecheck, tests, build, Playwright
```

**Desktop app:** the fix flow lives in `apps/desktop/src/fix/` (TypeScript: capture → `convert()` → paste, unit-tested
with a fake bridge) and `src-tauri/src/fix/` (Rust: clipboard snapshot/restore and key timing, unit-tested with fake
`Clipboard`/`Keyboard` traits). Natives are in `src-tauri/src/platform/macos/` and `platform/windows/` (Win32 clipboard with every memory format,
`SendInput`, elevated-app detection) and `platform/linux/` (X11 via `arboard` + XTest through `x11rb`; X11 has no
clipboard counter, so a unique marker is written before Ctrl+C; on Wayland GNOME works through the extension below and KDE Plasma natively, and other sessions are detected and explained). After a fix the app can
switch the OS keyboard layout (`fix/input_sources.rs` picks an enabled layout for the target language; natives in
`platform/<os>/input_sources.rs`: TIS on macOS, main thread only; `WM_INPUTLANGCHANGEREQUEST` to the focused window on
Windows; on Linux the desktop's own D-Bus API where it has one: Cinnamon 6.6+ (`org.Cinnamon`, whose window manager
undoes outside group changes), KDE (`org.kde.keyboard`, also on Wayland) and GNOME 45+ through our own GNOME Shell extension (`src-tauri/gnome-extension/`,
installed from Settings by `platform/linux/gnome_extension.rs`; add each new GNOME version to its `metadata.json`), else an
XKB group lock on X11). On GNOME Wayland the same extension (API v2, `ApiVersion`) also does the fix's Ctrl+C / Ctrl+V
(Clutter virtual keyboard), the clipboard (`platform/linux/gnome_clipboard.rs`) and the shortcut grab (`shortcut.rs` routes
there via `platform::wayland_shortcut`); all calls share one D-Bus connection, because the grab lives as long as the caller's
bus name. Bump `API_VERSION` in `extension.js` and `FIX_API_VERSION` in `gnome.rs` together when the D-Bus API changes.
On KDE Plasma Wayland: Ctrl+C / Ctrl+V through KWin's `org_kde_kwin_fake_input` (`platform/linux/kde_input.rs`; KWin ≤ 6.7
allows it only for an executable listed in a desktop file's `X-KDE-Wayland-Interfaces`, so the app writes a hidden entry
for its own path at startup), the clipboard through arboard's data-control backend (ext and wlr), and the shortcut
through kglobalaccel (`platform/linux/kglobalaccel.rs`, fired on release). `platform/linux/wayland_shortcut.rs` picks
GNOME or KDE; `platform::wayland_shortcut` is what `shortcut.rs` calls. D-Bus arrays must be slices or `Vec`s: serde
sends a fixed-size array as a struct. Plan: [docs/plans/2026-09-27-switch-keyboard-layout.md](docs/plans/2026-09-27-switch-keyboard-layout.md). Windows and Linux
code can't be built on a Mac (Tauri's build scripts need the Windows resource compiler / GTK), but they can be
type-checked: put the platform's dependencies in a scratch crate that includes `src/fix` and `src/platform/<os>` via
`#[path]`, then `cargo clippy --target x86_64-pc-windows-msvc` or `--target x86_64-unknown-linux-gnu`. Manual checks: [docs/testing/desktop-checklist.md](docs/testing/desktop-checklist.md).

**Local macOS signing:** macOS ties the Accessibility permission to the code signature, and ad-hoc builds change it
on every build. Sign local builds with a self-signed "Layout Fixer Dev" certificate in the login keychain so the
permission survives rebuilds: `APPLE_SIGNING_IDENTITY="Layout Fixer Dev" CI=true pnpm run desktop:build`
(`CI=true` skips the Finder step of the `.dmg`, which needs GUI automation rights). CI builds stay ad-hoc; release builds are signed with the self-signed "Layout Fixer"
certificate from GitHub secrets. Releasing: [docs/desktop-release.md](docs/desktop-release.md) (tag `desktop-vX.Y.Z`).

---

## 7. Engineering rules

### Testing (TDD — write the failing test first)
- **Unit** (`src/**/*.test.ts`): converter, direction detection, shortcut formatting, manifest per
  browser, locales, background handlers with a fake extension API (desktop + Android shapes).
- **DOM** (`// @vitest-environment happy-dom`): replace/clipboard/toast/content-script behavior.
- **E2E** (`e2e/`): real Chromium with the built extension — popup flows, input/textarea/
  contenteditable/iframe/read-only replacement, undo, framework input events, clipboard.
  The Arabic-UI e2e test only runs on Linux/Windows (Chromium on macOS ignores `--lang`).
- **Firefox:** `pnpm run lint:firefox` must report 0 errors. The two `UNSAFE_VAR_ASSIGNMENT`
  warnings come from React DOM internals and are expected.
- Every bug fix gets a regression test at the lowest level that reproduces it.

### Comments
- Comment only the **why**: browser/platform quirks, workarounds, non-obvious decisions, known
  ambiguities. Short JSDoc on exports when the name doesn't state the contract.
- Never restate the code, never leave commented-out code, no section-divider comments,
  no `TODO` without a concrete reason (track open work in this file instead).
- In tests the test name is the documentation; comment only surprising rules.

### Code
- Lint and format with **Biome** (`biome.json`): TypeScript 7 has no JS API, so typescript-eslint
  can't run. Fix findings rather than suppressing; a `biome-ignore` needs a reason.
- Functions stay under 50 lines — split React components into child components and hooks.
- TypeScript strict; explicit return types on exports; no `any`.
- Immutable data (`Readonly`, `Object.freeze`, no mutation of inputs).
- No network calls, analytics or data collection — Firefox manifest declares `required: ['none']`.

---

## 8. Roadmap

> **Paused plan (after v1.0):** [docs/plans/2026-09-23-multi-language-selection-button.md](docs/plans/2026-09-23-multi-language-selection-button.md) — more languages (Russian, Ukrainian next) and smart ranking. Done for v1: phase 0 (physical-key model), the language-pair setting, and the selection button for Arabic ⇄ English. **v1.0 is Arabic ⇄ English only — don't add languages until the plan resumes.**


- **Done (2026-10-14):** fix only the mistyped words of mixed text (`packages/core/src/detect/`)
- **Done (2026-12-25):** offer a fix while typing (opt-in), reusing the word judge (`src/content/typing-hint.ts`)
- **v1.3:** macOS "Arabic" layout, Persian, Urdu, Hebrew, Russian maps
- **v2:** Safari (macOS/iOS) via Xcode Safari Web Extension converter

## 9. Releasing and publishing

**v1.0 targets the Chrome Web Store only.** Firefox and Edge come later; the Firefox build,
manifest tests and `web-ext lint` stay in CI so it keeps working.

Release process (every change reaches `main` through a pull request; the ruleset requires CI):
1. Bump `version` in `apps/extension/package.json` and add a `## [x.y.z]` section to `CHANGELOG.md` in a PR.
2. After it merges, tag `main`: `git tag vX.Y.Z && git push origin vX.Y.Z`.
3. `.github/workflows/release.yml` checks the tag matches `apps/extension/package.json`, runs `pnpm run check`, and
   publishes a GitHub Release with the Chrome zip and the changelog section as notes.
4. Its `chrome-web-store` job uploads that zip through the Chrome Web Store API and submits it for review after
   you approve the run (`.github/workflows/publish-chrome.yml`; setup in
   [docs/chrome-web-store-api.md](docs/chrome-web-store-api.md)). Until the API is set up the job is skipped: upload
   the zip in the dashboard. Texts, permission justifications and the asset table are in `docs/store/listing.md`;
   images come from `pnpm run store:screenshots`. Chrome blocks extensions (Claude in Chrome too) from scripting the
   Web Store dashboard, so browser automation can't do the upload.

**Website:** merging to `main` anything under `apps/landing/`, `packages/core/` or `packages/ui/` runs
`.github/workflows/deploy-landing.yml`: `pnpm run check:landing`, then `apps/landing/deploy/deploy.sh` over SSH to the
Contabo server (secrets in the `landing-production` environment, main only). Manual run: Actions → Deploy website.
The promo video in `apps/landing/public/video/` is rendered from `apps/promo-video` (`npm run render` there; it keeps its own npm lockfile).

Checklist:
- [x] License MIT; repository github.com/BugsBountyHunter/layout-fixer; privacy policy = `PRIVACY.md`
- [x] Store images (en + ar), promo tile and marquee — `docs/store/screenshots/`
- [x] Chrome Web Store developer account and first submission — v1.0.0 live at
  https://chromewebstore.google.com/detail/cikmlhdhgneblnmkkmiolciffcgbgljj
- [ ] Later: Edge Add-ons (same zip); addons.mozilla.org — gecko id `layout-fixer@layoutfixer.dev`
  (permanent after the first upload)
