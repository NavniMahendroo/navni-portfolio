# NAVNI — A Little Digital Universe

Personal portfolio of **Navni Mahendroo**, built from scratch with semantic HTML5, custom CSS3, vanilla JavaScript ES modules, and an isolated Three.js (`0.170.0`) WebGL subsystem rendering the hero Floating Moss Island.

---

## Current Status

- **Milestone 1 — Design System & Homepage Skeleton:** Complete (refined editorial layout, verified content, accessibility & reduced-motion support)
- **Milestone 2 — Three.js Floating Moss Island:** Complete (sculpted floating landmass, cherry blossom tree, wildflowers & meadow flora, warm diffused lighting, wind-driven drifting petals, pollen particles, WebGL fallback, and `avatarAnchor` reserved for Milestone 3)
- **Milestone 3 — Custom 3D Chibi Avatar:** Planned
- **Milestone 4 — Detailed Project Case Studies:** Planned
- **Milestone 5 — Advanced Interactions & Animations:** Planned
- **Milestone 6 — Accessibility, Responsiveness & Performance:** Planned
- **Milestone 7 — Deployment:** Planned

---

## Design System & Architecture

- **Palette:** Cream (`#F2EBDD`), Sand (`#D9CFBA`), Sage (`#A5A486`), Olive (`#737A50`), Deep Olive (`#454A30`), Ink (`#29291F`)
- **Typography:** `Cormorant Garamond` (headings & display), `DM Sans` (body prose), `DM Mono` (technical indices & metadata)
- **CSS Architecture:** Zero-framework modular CSS organized with explicit `@layer reset, tokens, base, layout, components, sections;` cascade ordering
- **Decoupled 3D Contract:** Three.js `0.170.0` (pinned via `importmap`) lives strictly inside `src/world/`. `src/scripts/world-bridge.js` checks WebGL capability and dynamically imports `WorldEngine.js` into `[data-world-stage]`, keeping the botanical SVG fallback visible with zero layout shift if WebGL is unavailable, while pausing off-screen/hidden tabs and respecting `prefers-reduced-motion`
- **Accessibility:** Semantic landmarks, skip-to-content link, `:focus-visible` outlines, `inert`-protected mobile drawer with `Escape` focus restoration, WCAG-verified text contrast pairings, and `prefers-reduced-motion: reduce` support

---

## Portfolio Sections & Selected Work

`index.html` covers all 7 core sections:
1. **Hero** — Editorial introduction + `[data-world-stage]` 3D Floating Moss Island scene (with central meadow clearing & `avatarAnchor` reserved for Milestone 3's chibi avatar)
2. **About Me** — NSUT Delhi & GIIS Kuala Lumpur background, engineering/product ethos, creative interests (violin & dance), and specimen portrait frame
3. **Selected Projects (01–05):**
   - `01` **WalletGo** — Personalized liquidity forecasting & goal-based savings planner
   - `02` **Drift** — AI-driven deadline accountability & behavioral analytics suite
   - `03` **Portfolio** *(In Progress)* — This custom editorial & 3D digital universe
   - `04` **Nexus** — Intelligent disaster relief aggregation & volunteer-to-task matching engine
   - `05` **CoalGuard** — Multi-role mine safety, compliance, and field inspection governance platform (SIH PS26024)
4. **Engineering** — Core languages, backend & persistence, applied AI/vision/forecasting, and frontend/CS foundations
5. **UI/UX & Design Thinking** — Progressive/explainable systems, intentional behavioral UX, and inclusive resilience
6. **Research & Achievements** — S2UNet-Enhanced & Chaotic Gazelle Optimization research, 4× national hackathon recognitions, competitive programming (`astar01` / `Navni_1907`), GSSoC, Moksha ’24, and certifications
7. **Contact** — Email (`navni1912@gmail.com`), GitHub (`NavniMahendroo`), Codeforces, LeetCode, and LinkedIn (`navnimahendroo`)

---

## Project Structure

```text
navni-portfolio/
├── index.html                  # Main semantic homepage (7 sections, 5 projects, Three.js importmap)
├── assets/
│   └── icons/
│       └── favicon.svg         # Custom botanical SVG emblem
├── projects/
│   └── .gitkeep                # Reserved for Milestone 4 individual case study pages
├── src/
│   ├── styles/
│   │   ├── main.css            # @layer cascade declaration & stylesheet imports
│   │   ├── tokens.css          # Palette, fluid typography, spacing & motion tokens
│   │   ├── reset.css           # Minimal reset, :focus-visible & reduced-motion baseline
│   │   ├── typography.css      # Display, prose & monospace typographic roles
│   │   ├── layout.css          # 12-column editorial grid, containers & reveal hooks
│   │   ├── components.css      # Header, mobile drawer, tags, links & specimen frames
│   │   └── sections.css        # Section-specific compositions & schematic previews
│   ├── scripts/
│   │   ├── main.js             # App bootstrap & idle world-bridge initialization
│   │   ├── navigation.js       # Accessible drawer, inert background & section observer
│   │   ├── motion.js           # Calm IntersectionObserver reveals with reduced-motion check
│   │   └── world-bridge.js     # Isolated WebGL check & lazy loader for WorldEngine
│   └── world/
│       ├── WorldEngine.js      # Isolated Three.js lifecycle, framing, pause observers & disposal
│       ├── MossIsland.js       # Procedural moss landmass, cherry blossom tree, meadow flora & avatarAnchor
│       ├── LightingRig.js      # Warm diffused daylight, hemisphere bounce & soft shadows
│       └── Atmosphere.js       # Floating pollen particles & wind-driven drifting blossom petals
└── README.md
```

---

## Running Locally

Because the site uses native JavaScript ES modules (`<script type="module">`), serve the folder over HTTP rather than opening `index.html` via `file://`:

```powershell
# Using Node.js (recommended)
npx --yes serve .
```

Then open the local URL printed in your terminal (typically `http://localhost:3000`). Alternatively, open `index.html` with the **Live Server** extension in VS Code.
