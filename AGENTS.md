# AGENTS.md

Landing page for **Markdown Live** (a Markdown editor for Windows). Plain HTML/CSS/JS + three.js, built with Vite. Two full pages: `index.html` (EN) and `index.vi.html` (VI), sharing one bundle.

## Map

- `src/main.js`: the only entry. `THEME` table, scene setup, theme lerp, scroll gates, frame loop. Holds the quality tiers (`MOBILE` ≤860px / `LOWRAM`) and the logic in `frame()` that lowers DPR, then turns off bloom, when frames are slow.
- `src/rig.js`: `scrollY` → `u ∈ [0,1]` → camera.
- `src/scene.js`: renderer, lights, IBL, post chain.
- `src/tone.js`: inverse ACES (color you want to see on screen → HDR value in the scene). Its constants are a copy of three's ACESFilmic: if you change `toneMapping` in `scene.js`, change `tone.js` to match.
- `src/ui.js`: all DOM interaction on top of the canvas.
- `src/objects/hologram.js` / `diagram.js`: rasterize a canvas → `CanvasTexture`, return `{ object, update, setOpacity, setTheme, dispose }`.
- `src/objects/atmosphere.js`: the dot grid and dust are `ShaderMaterial`; only the symbol chips use canvas. Extra API: `setDpr`, `setOpacity(v, chipFactor)`, `setTheme(accent, amber, light)`, `update(t, u)`.
- `src/objects/glow.js`: dark theme = alpha `CanvasTexture`; light theme = opaque half-float `DataTexture` whose edge matches `ground`. API is `{ object, pulse, setTheme, dispose }` (no `setOpacity`).
- `scripts/check.mjs`: the whole of `npm test`.
- `.github/workflows/deploy.yml`: the Pages workflow (see Deploy).
- `src/styles.css`: color tokens, `.sec`, `.no-gl` fallback. Note that `--glass`/`--dim` are redefined in the `:root` block at the end of the file, overriding the first block: when editing tokens, check both places.

## Why

- The page always opens in the **dark** theme because `data-theme="dark"` is hardcoded in both HTML files (`ui.js`/`main.js` read `dataset.theme`), so changing the default means editing both. No `localStorage`, no `prefers-color-scheme` media query (the `color-scheme="dark light"` meta only tells the UA how to draw form controls). Don't add persistence.
- The glow must be **brighter than the background** in both themes. The light theme uses an opaque half-float texture, edge matching the background color, `glowI ≤ 1`. A blue halo darker than the background reads as a stain.
- No shadow maps, no transmission (each doubles the cost). Bloom = 0 in the light theme, and no extra passes may be added on mobile/LOWRAM.
- `createUI()` runs before `init3D()`: content must survive when WebGL dies. See the `ui.js` invariant under Rendering.

## How

- `npm test` then `npm run build` is the entire gate. There is no lint and no typecheck. Node >= 22.12 (required by vite, see the comment in `deploy.yml`; `package.json` does not declare `engines`). Don't commit `dist/` (already in `.gitignore`).
- `npm test` is a checker that reads source text. It actually runs `rig.js` against stubs. The module scope of `rig.js` doesn't touch the DOM, but `createRig()` needs stubs for `document.documentElement.scrollHeight`, `innerHeight`, `scrollY`, `addEventListener` (see `check.mjs`), plus `three` from `node_modules`.

## Invariants that break silently

**Section ↔ camera**
- Number of `.sec` in the HTML == `KEYS.length` in `rig.js`, and DOM order must match `KEYS` order (hero, split, math, perf, play). Note that the test only counts `<section ` and compares sorted `id`s: it **does not pin DOM order**.
- Don't reformat `KEYS`: the test counts rows with `/^ {2}\[/gm` (exactly 2 spaces).
- The last section must be taller than 1 viewport (currently `.sec.play { min-height: 120svh }` in `styles.css`), otherwise the last keyframe is unreachable. The invariant is > 100svh; 120svh is the current design value.
- `HEIGHTS` in `scripts/check.mjs` mirrors `min-height` in `styles.css`: hero `100svh`, regular sections `90svh`, play `120svh`. If you change a height, change both, plus the `at()` points in the rig test. Real content can be taller than min-height (especially on mobile), so the stub only approximates where keyframes are hit.
- Adding a section: edit both HTML files (content + rail anchors, nav-links/skip if needed), `KEYS`, `styles.css`, `check.mjs` (`HEIGHTS`, `N` in the rig test, the expected id list), and `gates()`/the `u` windows in `main.js` if needed (they currently pin `#s-perf` and u marks based on 5 sections). Adding images: include both the dark and light versions, and `data-lb-src-light`.

**EN / VI**
- Both pages must have the same set of `id="s-*"`, the same number of `<section>`, and the same figures. The `lang` attribute decides the playground language and the decimal comma in count-up numbers in `ui.js` (`root.lang`), so the VI page must have `lang="vi"`.
- The size `13 MB` appears 6 times per page: meta description, `og:description`, hero stats, meter, steps, FAQ. The test only pins hero/meter/meta description: `og:description`, steps and FAQ must be kept in sync by hand.
- The `<head>` script that adds the `js` class is duplicated in both files: change one, change both.
- `THEME.light.bg` in `main.js` must equal `--bg` of the light theme in `styles.css`. There is a third, default copy of the light background in `glow.js` (`ground = 0xe4ecf8`, `expo = 1.18`): change it too when changing the light background (the luminance test reads from this default).

**Rendering**
- `AdditiveBlending` is banned in `objects/*` (invisible on a light background). The test currently scans only `glow.js`/`hologram.js`/`diagram.js`: `atmosphere.js` and new objects are not covered, though the rule still applies.
- `smoothstep(hi, lo, x)` is banned in GLSL (undefined per spec). The test regex only catches edge pairs written as numeric literals in `objects/*.js`; it misses variables and expressions.
- Every `THEME` key must exist in **both** themes (lerped with `L()`/`col()`); a key missing on one side yields NaN/black. The `col('k')` test only checks that the key exists at least once in the file and doesn't cover keys read directly (`bg`, `expo`, `keyI`…`scrimI`, `glowI`), so don't rely on the test for this.
- `prefers-reduced-motion`: `main.js` drops the rAF loop and runs `draw()` (`rig.update(0)` + `gates()` + render) on scroll/resize/theme change. Animation added in `frame()` (driven by `t`) won't run for these users; code in `gates()` will. `ui.js`/CSS also have their own guards.
- `ui.js`: a missing `#theme`, `.nav` or `theme-color` meta is not fatal (all guarded). What is fatal: `[data-tour]` with no tabs, `[data-playground]` missing `.pg-input`/`.pg-output`, a lightbox missing `.lb-img`/`.lb-stage`. `createUI()` is **outside** the `try` (only `init3D()` is inside one), so a throw here kills the rest of `createUI()` and all of `init3D()`.

## Deploy

- Pages must be created **once by hand** (Settings > Pages > Source = GitHub Actions). Don't add `enablement: true`; it always returns 403.
- `vite.config.js`: `base: './'`, two entries sharing a bundle, `three` split into its own chunk. Don't merge the entries.
- The `.github/workflows/deploy.yml` workflow runs `npm ci` → `npm test` → `npm run build` on Node 22 before deploying.

## Conventions

- Internal comments and prose are in Vietnamese. User-facing copy: EN in `index.html`, VI in `index.vi.html`.