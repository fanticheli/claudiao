---
name: ui-review-checklist
description: Complete checklist for UI review — visual hierarchy, accessibility, responsiveness, interactive states. Use before a frontend PR.
allowed-tools: Read, Grep, Glob, Bash, Edit
model: sonnet
---

# UI Review Checklist

Structured checklist for reviewing interfaces before PR/merge/deploy.
Includes automated test commands (axe, Lighthouse, Playwright) for
objective validation.

## When to activate

- Reviewing a frontend PR
- Doing visual QA of components
- Auditing accessibility
- Checking responsiveness
- Implementing a new design system component

---

## Checklist

### Visual Hierarchy

- [ ] Clear hierarchy — title > subtitle > body, via size/weight
- [ ] Consistent spacing in multiples of 4px or 8px
- [ ] Typography with **at most 2-3 sizes** per screen
- [ ] Consistent alignment (grid or flexbox, not inline hacks)
- [ ] Proximity: related elements close together, separated from the others
- [ ] Density appropriate to the context (dense dashboard OK, airy landing page)

### Colors and Contrast

- [ ] WCAG AA contrast: **4.5:1 normal text**, **3:1 large text/UI**
- [ ] AAA contrast where critical (input labels, error messages)
- [ ] Uses design tokens (CSS vars or theme object), **no hardcoded colors**
- [ ] Information **does not depend on color alone** — icon + text + color
- [ ] Functional dark mode (if applicable) — all elements, including shadows
- [ ] Error/success states distinguishable for color-blind users (icon + color)

### Interactive States

- [ ] **Hover** on all clickable elements
- [ ] **Visible focus ring** for keyboard navigation — never `outline: none` without a replacement
- [ ] **Active/pressed** state
- [ ] **Disabled** visual state + `disabled` or `aria-disabled` attribute
- [ ] **Loading** state on buttons during requests (spinner + text or skeleton)
- [ ] Correct cursor: `pointer` on clickable elements, `not-allowed` on disabled
- [ ] Transitions **≤200ms** on micro-interactions (otherwise it feels laggy)

### Content States

- [ ] **Loading** — skeleton screens > spinners (reduces perceived wait)
- [ ] **Empty state** — explanatory message + CTA for the next action
- [ ] **Error state** — clear message + recovery action (retry, contact)
- [ ] **Success state** — visual confirmation (toast, check, etc.)
- [ ] **Partial success** — clear UI when X of N items succeeded

### Responsiveness

- [ ] **Mobile 320px** without horizontal scroll (test on iPhone SE)
- [ ] **Tablet 768px** layout adapts (it is not a stretched mobile)
- [ ] **Desktop 1024px+** uses the available space
- [ ] **Desktop 1920px+** does not get ridiculously wide (max-width on containers)
- [ ] **Touch targets ≥44x44px** on mobile (Apple HIG / MD guideline)
- [ ] Mobile gestures work (swipe in carousel, pull-to-refresh if applicable)
- [ ] Landscape orientation on mobile does not break

### Accessibility (A11y)

- [ ] Correct **HTML semantics**: `<button>` for actions, `<a>` for navigation
- [ ] Landmarks: `<main>`, `<nav>`, `<header>`, `<footer>`, `<aside>`
- [ ] Headings in sequential order: H1 → H2 → H3 (no skipping)
- [ ] `alt` on images: descriptive for content, `alt=""` for decorative ones
- [ ] **Full keyboard navigation**: logical Tab order, Enter, Escape
- [ ] `aria-label` on icon-only buttons
- [ ] `aria-invalid` + `aria-describedby` on inputs with errors
- [ ] `aria-live="polite"` on regions with dynamic content (toast, error)
- [ ] **Focus trap** in modals (does not let focus escape)
- [ ] `Escape` closes modals and drawers
- [ ] Screen reader makes sense (test with VoiceOver/NVDA)
- [ ] `prefers-reduced-motion: reduce` respected in animations
- [ ] `prefers-color-scheme` respected for dark/light

### Forms

- [ ] `<label for="x">` explicitly associated with the input
- [ ] **Inline validation** (on blur), not only on submit
- [ ] **Specific** error messages: "Format: 000.000.000-00", not "invalid"
- [ ] Correct `autocomplete` attributes: `email`, `tel`, `street-address`, `postal-code`
- [ ] Correct `type`: `email`, `tel`, `number`, `url`
- [ ] `inputmode` for mobile keyboards: `numeric`, `decimal`, `tel`, `email`
- [ ] **Logical tab order** (top-to-bottom, left-to-right)
- [ ] Password field with show/hide toggle + `autocomplete="current-password"`
- [ ] **Prevent double-submit** — button disables + loading during request
- [ ] Autosave on long forms (localStorage or backend)
- [ ] `noValidate` on the form + custom validation (more consistent than native)

### Visual Performance

- [ ] **Optimized** images (WebP/AVIF, srcset for responsive)
- [ ] **Lazy loading** on images below the fold: `loading="lazy"`
- [ ] Fonts with `font-display: swap` (avoids FOIT)
- [ ] Preload of critical fonts (`<link rel="preload" as="font">`)
- [ ] **No visible layout shift** (CLS <0.1) — height reserved for images/embeds
- [ ] Skeleton with the **dimensions of the final content** (not generic)
- [ ] Smooth (not abrupt) transitions — use `transform`/`opacity`, avoid `top/left`
- [ ] Critical JS bundle <200KB gzipped

### Internationalization (i18n)

- [ ] Texts via i18n (not hardcoded) if the app is multi-language
- [ ] Dates/numbers formatted by locale (`Intl.DateTimeFormat`, `Intl.NumberFormat`)
- [ ] Correct **pluralization** (not `items(s)`)
- [ ] RTL support if it serves Arabic/Hebrew (`dir="rtl"`, CSS logical properties)
- [ ] Strings **expand 40%** (German/French) without breaking the layout

### Dark Mode (if applicable)

- [ ] All colors use tokens (`var(--color-bg)` instead of `#fff`)
- [ ] Shadows adapt to dark mode (black shadows vanish on a black background)
- [ ] Images have a dark version if they have a white background
- [ ] `color-scheme: light dark` in CSS to adjust native scrollbars/forms
- [ ] Preference persisted (localStorage + `prefers-color-scheme` as the default)

---

## Automated Validation Commands

```bash
# Lighthouse CI (perf, a11y, best practices, SEO)
npx lighthouse https://localhost:3000 --only-categories=accessibility,performance --output=html --output-path=./lh.html

# axe-core (deep a11y, stricter than Lighthouse)
npx @axe-core/cli https://localhost:3000 --tags wcag2a,wcag2aa

# Playwright with axe (integrated)
# npx playwright test --grep "a11y"
# (scripts must use @axe-core/playwright)

# pa11y (alternative to axe)
npx pa11y https://localhost:3000

# Storybook a11y addon (component by component)
# npm run storybook
# "Accessibility" tab on each story

# Chrome DevTools — Coverage, Rendering, Performance tabs
# Rendering > paint flashing: see visual re-renders
# Rendering > layout shift regions: see CLS

# Manual responsive:
# - DevTools > Toggle device toolbar
# - Test: iPhone SE (375px), iPhone 14 (390px), iPad (768px), Desktop (1440px)
```

---

## Complex Components — Specific Checklists

### Modal / Dialog
- [ ] `role="dialog"` or `role="alertdialog"`
- [ ] `aria-labelledby` pointing to the title
- [ ] Focus goes to the first focusable element on open
- [ ] Focus trap while open
- [ ] Focus returns to the trigger on close
- [ ] `Escape` closes
- [ ] Click outside closes (or not — an explicit design decision)
- [ ] Body scroll locked while open
- [ ] Portal rendered outside the tree (avoids z-index hell)

### Dropdown / Combobox
- [ ] `role="combobox"` + `aria-expanded`
- [ ] Arrow keys navigate options
- [ ] Enter selects
- [ ] Escape closes
- [ ] Type-ahead jumps to the option starting with the letter
- [ ] Smart positioning (flips upward if it does not fit below)

### Table
- [ ] Semantic `<table>` with `<thead>`, `<tbody>`
- [ ] `scope="col"` on th
- [ ] `<caption>` with the table title
- [ ] Selectable rows have `aria-selected`
- [ ] Sticky header on long vertical scroll
- [ ] Responsive: cards on mobile, table on desktop (or horizontal scroll)
- [ ] Empty state when there is no data
- [ ] Loading state (skeleton rows, not a lone spinner)

### Toast / Notification
- [ ] `role="status"` (non-blocking) or `role="alert"` (critical)
- [ ] Auto-dismiss after 5-7s for info, manual dismiss for errors
- [ ] Pauses auto-dismiss on hover
- [ ] Close button accessible by keyboard
- [ ] Maximum 3 stacked toasts, the rest queue up

---

## Instant Anti-patterns

| Anti-pattern | Problem | Fix |
|---|---|---|
| `<div onClick>` instead of `<button>` | No keyboard, no ARIA | Always `<button>` |
| `outline: none` without a replacement | Keyboard user gets lost | Custom focus ring |
| Placeholder as label | Disappears when typing, bad for screen readers | Visible label above |
| `font-size` in px | Does not respect user settings | `rem` or `em` |
| Long animation without `prefers-reduced-motion` | Trigger for vestibular users | `@media (prefers-reduced-motion: reduce)` |
| `color: red` for errors | Color-blind users cannot distinguish it | Icon + text + color |
| Hover-only disclosure | Does not work on touch | Click/tap also reveals |
| "OK" / "Cancel" button without context | Screen reader loses semantics | "Delete user" / "Keep user" |
| `tabindex="1"` and other positive values | Breaks natural order | Use only `0` (focusable) and `-1` (programmatic) |
| Fullscreen modal on mobile that cannot be closed | User gets trapped | Large close button + swipe down |
