# EduVault — Design System & UI/UX Specification

## 1. Visual Identity & Brand Assets

### Wordmark (`EduVault`)
- **App Header & Loading Splash:**
  - `Edu`: `font-black` (`900`), `#0f172a` (`slate-900`) on light surfaces (`#ffffff` in dark mode).
  - `Vault`: `font-extrabold` (`800`), `#0284c7` (sky accent).
  - `tracking-tight`, `gap-0.5` / `gap-1`, rendered in `Inter`.
- **Landing Hero Navbar (`Home.jsx`):**
  - Open-book SVG icon in `#d4a03d` paired with `Edu` (`text-white`) + `Vault` (`text-amber-400`) in `Plus Jakarta Sans`.

### Favicon & Emblem (`frontend/public/favicon.svg`)
- `128×128` vector SVG shield (`#2b3a4e` fill, `#1b2635` stroke, `#53b3f7` inner outline) containing an open book (cream left page `#f5f4ef`, sky-blue right page `#5ab4f7`) and a centered vault keyhole badge.

### Initial & Auth Loading Splash (`index.html` & `App.jsx`)
- White `#ffffff` background, large responsive `EduVault` wordmark (`text-5xl sm:text-6xl md:text-7xl` / `3rem–4.5rem`) with locked `#0f172a` + `#0284c7` colors and `Inter` font, paired with a `#0284c7` spinner and `Loading...` label. Rendered inside `#root` in `index.html` prior to React hydration to eliminate dark flashes on refresh.

---

## 2. Typography (`frontend/src/index.css`)
- **Primary UI Font (`--font-sans`):** `"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`
- **Display Font (`--font-display`):** `"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif`
- **Monospace Font (`--font-mono`):** `"JetBrains Mono", ui-monospace, SFMono-Regular, monospace`

---

## 3. Multi-Theme Palette System (`ThemeContext.jsx` + `index.css`)
Themes are applied via `document.documentElement.setAttribute("data-theme", theme)` and CSS classes on `<html>`, persisted in `localStorage` (`eduvault_theme`) and synced to `User.preferences.theme`:

| Theme ID | Display Name | Mode | Background / Surface | Primary Accent | CSS Class |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `light` | Light Mode | Classic Light | `#f8fafd` / `#ffffff` | `#0284c7` (Sky) | *(default)* |
| `dark` | Dark Mode | Dark | `slate-950` / `slate-900` | `#38bdf8` / `#0284c7` | `.dark` |
| `cosmic-gold` | Cosmic Gold | Light | `#fcf9f2` / `#fffefb` | `#d97706` / `#f59e0b` | `.theme-cosmic-gold` |
| `emerald-sage` | Emerald Sage | Light | `emerald-50` / `#ffffff` | `emerald-600` (`#059669`) | `.theme-emerald-sage` |
| `ocean-cyan` | Ocean Cyan | Light | `sky-50` / `#ffffff` | `sky-600` / `blue-600` | `.theme-ocean-cyan` |
| `crimson-velvet` | Velvet Rose | Light | `rose-50` / `#ffffff` | `rose-600` / `red-500` | `.theme-crimson-velvet` |

---

## 4. Layout & Navigation Architecture

### Landing Experience (`Home.jsx`, `Feature.jsx`, `How_it_work.jsx`, `About.jsx`)
- **Hero (`Home.jsx`):** Full-viewport dark library backdrop (`library-bg.jpg`) with amber gradient scrim, top navigation bar, *"Sign in with Google"* (`#d4a03d` pill button) and *"Explore as Guest"* outline CTA.
- **Features (`Feature.jsx`):** 3-column value proposition grid (`One unit at a time`, `Know what matters`, `Answers that teach`) with `IntersectionObserver` reveal animations.
- **How It Works (`How_it_work.jsx`):** Warm paper aesthetic (`#faf9f7` → `#f5f3ef`) with horizontal notebook lines and a 3-step zigzag pinned-card layout.
- **About & FAQ (`About.jsx`):** Dark `#0d0c0b` section with expandable FAQ accordion and footer CTA.

### Application Shell
- **Top Header (`AppHeader.jsx`):** Fixed `h-16` bar with mobile hamburger button, `EduVault` brand button, contextual search input, dark/light quick toggle, profile avatar dropdown (display name, email, *Admin Panel* link when `isAdmin`, *Sign Out* / *Sign in with Google*).
- **Sidebar (`AppSidebar.jsx`):** Persistent desktop sidebar (`w-56 lg:w-64`) + mobile slide-over drawer with `Dashboard`, `Bookmark` (live count badge), `Rate & Feedback`, `Settings`, optional `Admin Panel`, and bottom `backShortcuts`.
- **Mobile Bottom Navigation (`MobileBottomNav.jsx`):** Fixed `md:hidden` backdrop-blurred bottom tab bar for quick mobile switching across Dashboard, Bookmarks, Feedback, Settings, and Admin.

---

## 5. Core Interactive Components
- **Paginated PDF Viewer (`PaginatedPdfViewer.jsx`):**
  - Top bar: Active part pill (`Part X of Y`), page range indicator (`Pages A–B of Total`), `10 / part` | `20 / part` chunk-size toggle, and `-` / `100%` / `+` zoom buttons (`75%–200%`).
  - Canvas viewport: Centered high-DPI `<canvas>` pages with `Loading page X...` placeholder cards and `Page X of Y` captions.
  - Bottom bar (shown when `totalParts > 1`): `← Prev Part`, range pills on desktop / `<select>` dropdown on mobile, and `Next Part →`.
- **Progress Loader (`ViewerLoader.jsx`):** 1-to-100 asymptotic progress bar + status labels (*Connecting to database...* → *Fetching material...* → *Loading viewer...* → *Ready!*).
- **Guest Prompt (`GuestSignInModal.jsx`):** Centered rounded modal explaining the gated resource with direct Google sign-up CTA.
