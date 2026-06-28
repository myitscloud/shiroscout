# ShiroScout UI/UX Assessment Report

> **Auditor:** @Frontend-Agent (Layer 3 — UI Render Only)
> **Priority:** Low (assessment only — no coding)
> **Date:** 2026-06-28
> **Goal:** Visual enhancements without a big frontend overhaul

---

## Reference Document

The assessment was performed against the design brief at:
`C:\Powershell-React-Material-Dashboard\Reference-Docs\UI-UX-Assessment\UIUX-Check.txt`

That reference describes a premium modern dark-mode aesthetic with:
- Glassmorphism / Fluent Design (`backdrop-blur`, low-opacity borders, 12–16px radii)
- Electric violet + neon cyan accent palette
- Collapsible sidebar with glow hover states
- Micro-interactions (scale-down on click, smooth transitions)
- Custom title bar (borderless, draggable, minimize/maximize/close)

---

## Current State of ShiroScout Frontend

| Layer | Technology | Current Quality |
|-------|-----------|-----------------|
| **Theme** | MUI v5 `createTheme` + CSS custom properties (`--ss-*`) | Dark mode using deep slates/charcoals ✅ |
| **Utility CSS** | Tailwind CSS v4 (`@tailwindcss/vite` plugin) | Mostly layout/spacing, minimal custom classes |
| **Icons** | `lucide-react` + `@mui/icons-material` | Mixed set, adequate |
| **Global styles** | `src/styles/index.css` (57 lines) | Keyframes (fadeIn, bounce, spin), body gradient, 0.2s transitions |
| **Focus/Keyboard** | `src/styles/focus.css` (41 lines) | ✅ WCAG 2.1 AA compliant focus indicators |
| **Component primitives** | Radix + `class-variance-authority` | Modern shadcn-style but limited usage |
| **Global transitions** | `* { transition: ... 0.2s ease }` in index.css | ✅ Smooth, consistent timing |
| **Print styles** | `src/styles/print.css` | Exists for export |

---

## Gap Analysis Against Reference

| Reference Request | Status | Details |
|------------------|--------|---------|
| Dark mode sophisticated palette | ✅ Done | Deep slates/charcoals via `--ss-*` vars |
| Electric violet + neon cyan accents | ❌ Missing | Current accents are muted blues |
| Glassmorphism (`backdrop-blur`) | ❌ Missing | No blur or transparency effects |
| Card border-radius 12–16px | ⚠️ Partial | MUI defaults are 4px/8px |
| Fine low-opacity borders | ❌ Missing | Standard MUI borders |
| Custom title bar (borderless, drag) | ❌ Missing | Using OS native title bar (OK — intentional) |
| Collapsible sidebar with glow/accent hover | ❌ Missing | Current sidebar is functional but minimal |
| Micro-interaction scale-down on click | ⚠️ Partial | 0.2s transitions exist, no scale transforms |
| Sidebar active-item glow | ❌ Missing | No accent bar or glow indicator |
| Card layouts with soft shadows | ✅ Partial | MUI shadows exist but no glassmorphism depth |
| Responsive dashboard grid | ✅ Partial | Functional but basic |

---

## Recommended Low-Effort, High-Impact Changes

These are **global CSS/theme-only changes** — no component rewrites, no restructuring, no new dependencies.

### 1. Glassmorphism Card Treatment (1 CSS file, ~6 lines)

Add to `src/styles/index.css` to give all MUI Paper/Card components a frosted-glass look:

```css
.MuiPaper-root, .MuiCard-root, [class*="card"], [class*="Card"] {
  background: rgba(19, 25, 32, 0.75) !important;
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border: 1px solid rgba(255, 255, 255, 0.06);
}
```

- **Visual impact:** 🔥🔥🔥 Highest
- **Lines changed:** ~6

### 2. Refined Accent Color Palette (1 theme config, ~10 lines)

Shift the MUI palette from muted blues to electric violet + neon cyan:

```ts
// In MUI createTheme():
palette: {
  primary: { main: '#8B5CF6' },    // electric violet
  secondary: { main: '#06B6D4' },  // neon cyan
  error: { main: '#F43F5E' },      // rose
  success: { main: '#10B981' },    // emerald
  warning: { main: '#F59E0B' },    // amber
}
```

- **Visual impact:** 🔥🔥🔥 Highest
- **Lines changed:** ~10

### 3. Enhanced Border Radii (1 CSS file, ~3 lines)

```css
.MuiCard-root, .MuiPaper-root {
  border-radius: 14px !important;
}
```

- **Visual impact:** 🔥🔥 Medium
- **Lines changed:** ~3

### 4. Micro-interaction Scale + Glow (1 CSS file, ~6 lines)

```css
.MuiButton-root:active, .MuiIconButton-root:active {
  transform: scale(0.97);
}
.MuiButton-root:hover, .MuiIconButton-root:hover {
  box-shadow: 0 0 20px rgba(139, 92, 246, 0.15);
}
```

- **Visual impact:** 🔥🔥 Medium
- **Lines changed:** ~6

### 5. LED-style Status Glow (1 CSS file, ~3 lines)

Soft glow on running/error status indicators:

```css
[class*="status-running"], [class*="StatusRunning"] {
  box-shadow: 0 0 8px rgba(16, 185, 129, 0.4);
}
[class*="status-error"], [class*="StatusError"] {
  box-shadow: 0 0 8px rgba(244, 63, 94, 0.4);
}
```

- **Visual impact:** 🔥 Subtle
- **Lines changed:** ~6

### 6. Sidebar Active-Item Glow (1 component sx prop, ~3 lines)

Add a subtle left-border glow to the active navigation item:

```tsx
sx={{
  borderLeft: '3px solid',
  borderColor: 'primary.main',
  boxShadow: 'inset 3px 0 8px rgba(139, 92, 246, 0.15)',
  bgcolor: 'action.selected'
}}
```

- **Visual impact:** 🔥 Medium
- **Lines changed:** ~3

---

## What NOT to Touch

- **Custom title bar** — Requires Tauri `decorations: false` + drag regions + window controls. Larger lift, out of scope for "no big overhaul."
- **Complete sidebar restructure** — Functional as-is. The glow accent is enough.
- **Font/typography overhaul** — Current fonts are fine.
- **Layout restructure** — Grids and routing work. Only visual polish needed.

---

## Effort Summary

| Change | Files | Lines | Impact | Type |
|--------|-------|-------|--------|------|
| Glassmorphism cards | 1 CSS | 6 | 🔥🔥🔥 | Global CSS |
| Accent palette | 1 theme config | 10 | 🔥🔥🔥 | Theme override |
| Border radii | 1 CSS | 3 | 🔥🔥 | Global CSS |
| Micro-interactions | 1 CSS | 6 | 🔥🔥 | Global CSS |
| Sidebar glow | 1 component | 3 | 🔥 | sx prop |
| LED status glow | 1 CSS | 6 | 🔥 | Global CSS |

**Total: ~34 lines across 2-3 files for the core changes (1–4).**

---

## Implementation Recommendation

1. **Session A** — Implement items 1–4 in one pass (~25 lines of CSS + 10 lines of theme config). This transforms the app from "functional dark mode" to "premium glassmorphism dark mode" with zero component restructuring.
2. **Session B** — Review and apply items 5–6 as optional polish.
3. Validate with `npm run build` after each session.

The current `global.css` at `src/styles/index.css` is the right place for items 1, 3, 4. The MUI theme lives in the component tree (likely `src/app/` or `src/config/`).

---

## Reference File Location

The original reference file was moved to:
`docs/ui-ux-assessment-reference/UIUX-Check.txt`