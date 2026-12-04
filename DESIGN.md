# Siluet Design System (`DESIGN.md`)

> **Visual Direction:** Daylight Architectural Safety.
> **Design Read:** Reading this as an architectural daylight safety console for care managers, nurses, and safety leads; warm alabaster surfaces with deep forest pine trust accents, an obsidian `#0B0F0E` embedded camera viewport strictly for live skeleton telemetry, ENERGY 1/3, RHYTHM 2/3, MOTION 1/3.

---

## 1. Color System

### 1.1 Daylight Architectural Safety (Default Theme: `:root`)

Designed for bright care corridors, nurses' stations, and daytime safety offices. High contrast, warm mineral tones, zero harsh pure-black-on-white glare or sci-fi neon.

| Token | Hex | Role | Contrast / Usage Notes |
| :--- | :--- | :--- | :--- |
| `--bg-ground` | `#F6F4EF` | Page canvas (Warm Alabaster) | Primary app and landing background |
| `--bg-surface` | `#FFFFFF` | Cards, panels, modals, sticky header | Elevated crisp paper surface |
| `--bg-inset` | `#EFECE6` | Subtle wells, segmented tracks, table headers | Nested control groups without extra card borders |
| `--border-hairline` | `#E2DDD5` | 1px structural dividers & card borders | Subtle architectural line |
| `--ink-primary` | `#141917` | Headlines, body text, primary values | Deep charcoal-pine (>14:1 on `#FFFFFF` and `#F6F4EF`) |
| `--ink-secondary` | `#4E5854` | Supporting labels, captions, table metadata | Muted slate-sage (>=6.4:1 on `#FFFFFF`, >=5.8:1 on `#F6F4EF`) |
| `--accent-primary` | `#0D4A3A` | Primary CTAs, active nav, focus rings | Deep Forest Pine (>9.5:1 with `#FFFFFF` label) |
| `--accent-primary-hover` | `#09382C` | Hover state for primary buttons & links | Darkened pine feedback |
| `--accent-primary-tint` | `#E8F1EE` | Active pill fill, selected option tint | Soft sage wash for active states |
| `--status-safe` | `#157A5E` | Healthy posture, online monitoring, passed checks | Calm clinical sage |
| `--status-safe-tint` | `#E7F5F0` | Safe status badge background | Pair with `#0E5A45` text for >=4.5:1 |
| `--status-caution` | `#B45309` | Posture warning, moderate risk, standby | Warm amber ochre |
| `--status-caution-tint` | `#FEF3C7` | Caution badge background | Pair with `#92400E` text |
| `--status-alert` | `#C8281C` | Critical fall alert, danger-zone breach | High-urgency vermilion (reserved strictly for active safety alerts & critical actions) |
| `--status-alert-tint` | `#FEECEB` | Alert banner / row tint | Pair with `#9E1C13` text |
| `--viewport-obsidian` | `#0B0F0E` | Embedded live camera & 3D skeleton canvas | Used ONLY inside the monitoring viewport & 3D replay stage |
| `--viewport-bezel` | `#1E2724` | 1px framing bezel around embedded obsidian viewport | Separates dark telemetry viewport cleanly from alabaster cards |

### 1.2 Night-Shift Dark Theme (`[data-theme="dark"]`)

Opt-in theme for low-light nurse stations, overnight control rooms, and personal preference. Persisted via `localStorage` key `siluet_theme` (`"light"` default | `"dark"`).

| Token | Hex | Role |
| :--- | :--- | :--- |
| `--bg-ground` | `#0C100F` | Night-shift canvas |
| `--bg-surface` | `#131917` | Card & panel surface |
| `--bg-inset` | `#1A221F` | Segmented tracks, wells, subtle inputs |
| `--border-hairline` | `#242E2B` | 1px structural dividers |
| `--ink-primary` | `#F2F0EB` | Primary warm off-white text |
| `--ink-secondary` | `#9BA6A1` | Secondary labels & metadata |
| `--accent-primary` | `#1E7D63` | Primary buttons & active indicators |
| `--accent-primary-hover` | `#259677` | Hover state |
| `--accent-primary-tint` | `#142E26` | Active subtle wash |
| `--status-safe` | `#22A07B` | Safe / online status |
| `--status-caution` | `#D97706` | Caution / moderate posture risk |
| `--status-alert` | `#E5483A` | Critical fall / zone breach alert |
| `--viewport-obsidian` | `#0B0F0E` | Embedded camera & 3D skeleton canvas |
| `--viewport-bezel` | `#242E2B` | Viewport framing bezel |

### 1.3 Accessibility & Contrast Rules
- Body text and input placeholders must achieve **>= 4.5:1** contrast ratio against their immediate background.
- Large headings (`>= 18pt` / `24px` or `>= 14pt` bold) must achieve **>= 3:1** contrast ratio.
- Secondary text on tinted surfaces (`--status-safe-tint`, `--bg-inset`, etc.) must be tinted from that surface hue or `--ink-primary`, never raw neutral gray.
- Never convey safety state by color alone: pair `--status-safe`, `--status-caution`, and `--status-alert` with explicit text labels (`Safe`, `Caution`, `Fall Alert`) and drawn SVG icons.

---

## 2. Typography

Load Google Fonts in `frontend/index.html`:
- **`Bricolage Grotesque`** (`500`, `600`, `700`) for display headlines, page titles, and modal titles.
- **`Figtree`** (`400`, `500`, `600`) for all UI controls, navigation, forms, tables, and body copy.
- **`JetBrains Mono`** (`400`, `500`) strictly for live camera timestamps, coordinates/angles, API keys, and technical audit tables.

### Type Scale & Rules
| Role | Font Family | Size | Weight | Line Height | Tracking |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Landing Hero H1 | `Bricolage Grotesque` | `clamp(2.25rem, 4.2vw, 3.75rem)` (max `6rem`) | `700` | `1.06` | `-0.025em` |
| Section / Page Heading H2 | `Bricolage Grotesque` | `clamp(1.5rem, 2.5vw, 2.125rem)` | `600` | `1.15` | `-0.025em` |
| Card / Panel Title H3 | `Bricolage Grotesque` | `1.125rem` - `1.25rem` | `600` | `1.25` | `-0.015em` |
| Body Copy | `Figtree` | `1rem` (`16px`) | `400` | `1.6` | `0em` |
| UI Control / Compact Label | `Figtree` | `0.875rem` (`14px`) | `500` | `1.4` | `0em` |
| Metadata / Table Caption | `Figtree` | `0.75rem` - `0.8125rem` | `500` | `1.4` | `0em` |
| Camera HUD Clock & Telemetry | `JetBrains Mono` | `0.75rem` - `0.8125rem` | `500` | `1.3` | `0.01em` |

**Typographic Discipline:**
- Tracking floor is `-0.04em`; standard headings sit at `-0.025em`.
- Constrain editorial prose paragraphs to `65ch - 75ch` (`max-width: 68ch`).
- Apply `text-wrap: balance` on display and section headings.
- Apply `font-variant-numeric: tabular-nums` on all numeric metrics, timers, RULA/REBA scores, and table columns so live updates never jitter horizontally.
- **No decorative monospace:** never use `JetBrains Mono` for UI headings, marketing claims, or buttons to look "technical".

---

## 3. Spacing, Layout & Elevation

### Spacing Rhythm
- Base scale: `4px` (`0.25rem`) increments (`4, 8, 12, 16, 20, 24, 32, 48, 64, 96`).
- **Heading Proximity Rule:** Always maintain more vertical space *above* a heading than *below* it (e.g., `margin-top: 32px`, `margin-bottom: 12px`) so headings clearly bind to their own content.
- **Card Padding:** `20px` (`p-5`) for compact console panels, `24px - 32px` (`p-6` to `p-8`) for editorial cards and onboarding steps.
- **Section Separation:** `64px - 96px` vertical rhythm on landing sections; `20px - 24px` grid gaps in the console.

### Radii
- `--radius-card`: `14px` (all cards stay strictly within `12px - 16px`).
- `--radius-viewport`: `14px` (outer camera/3D container).
- `--radius-control`: `10px` (buttons, inputs, selects).
- `--radius-pill`: `9999px` (status badges, segmented toggles, filter chips).

### Elevation (Declare Once)
- Primary surfaces use **either** a clean `1px solid var(--border-hairline)` architectural border **or** a soft offset elevation shadow (`0 8px 24px -6px rgba(20, 25, 23, 0.06)` on elevated popovers/modals). Never stack a heavy shadow under a visible border ("ghost card").
- Never use colored `border-left` or `border-right` stripes (>1px) on cards, alerts, or callouts.
- Never use hard offset zero-blur shadows (`4px 4px 0`).
- Never nest cards inside cards; use `--bg-inset` (`#EFECE6` / `#1A221F`) or clean `1px` hairline dividers inside a single surface.

---

## 4. Motion & Interaction Architecture

### Timing Tokens
- `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)` (swift departure, smooth deceleration).
- `--duration-fast: 150ms` (button hover, active press, toggle switch).
- `--duration-base: 240ms` (tab indicator, modal reveal, privacy mode transition).

### Tactile Feedback & Authored Moments
- **Tactile Press:** Interactive buttons and segmented controls scale gently on press:
  ```css
  .siluet-pressable:active:not(:disabled) {
    transform: scale(0.97);
  }
  ```
- **Authored Motion Discipline:** Avoid repeating identical fade-up entrance animations across every landing section. Reserve authored motion for meaningful state transitions:
  1. The Landing Hero **Privacy View / Room Context** interactive monitor transition.
  2. The Live Monitor **Alert Banner** and Danger Zone perimeter pulse during an active fall or breach.
- **Reduced Motion:** Respect `@media (prefers-reduced-motion: reduce)` by disabling transforms and shortening transitions to `0.01ms`.

---

## 5. Browser Surface Styling & Print

Every browser-owned surface must reflect Siluet's palette in `frontend/src/index.css`:

- **Text Selection (`::selection`):**
  - Light: background `#0D4A3A`, color `#F6F4EF`
  - Dark: background `#1E7D63`, color `#F2F0EB`
- **Focus Rings (`:focus-visible`):**
  - `outline: 2px solid var(--accent-primary); outline-offset: 2px;`
- **Links:**
  - `text-underline-offset: 3px;`
- **Scrollbars:**
  - Subtle `8px` width, transparent track, `var(--border-hairline)` rounded thumb (`9999px`) darkening slightly on hover.
- **Print Stylesheet (`@media print`):**
  - Force clean white background, dark `#141917` ink, hide sidebar navigation and action buttons, and preserve tabular alignment for K3 / Safety Posture Reports in `/app/analytics`.

---

## 6. Craft Floor Bans (Non-Negotiable Rules)

1. **ZERO eyebrow or kicker labels above headings.** Never place small uppercase tags (like `PRIVACY ARCHITECTURE` or `USE CASES`) above an `H1`/`H2`/`H3`. Let the heading carry its own weight.
2. **ZERO em dashes (`—`) or double hyphens (` -- `) in UI copy.** Use periods, commas, colons, or clean sentence structure.
3. **ZERO gradient text.** Emphasis comes from `Bricolage Grotesque` weight, size, or `--accent-primary` solid ink.
4. **ZERO purple neon, cyan glow, or sci-fi grids** outside the functional `#0B0F0E` embedded camera/3D skeleton viewport.
5. **ZERO emoji characters as UI icons.** Use consistent-stroke SVG icons (`lucide-react`) or custom vector geometry (`<BrandMark />`).
6. **ZERO generic 4-KPI-card + sidebar clones.** Each console view must organize around its primary operator decision (monitoring & triage, not decorative stat boxes).
7. **ZERO fake claims or invented social proof.** Only surface real, audited metrics from `GET /api/v1/audit` and honest product capabilities.
