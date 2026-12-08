# BothSides Design System

## Direction

BothSides uses the Tailwind UI Components Make Kit adapted for a calm, evidence-led product. Tonal surfaces communicate hierarchy, fully rounded action controls provide clear affordances, and outlined records keep the interface factual rather than decorative.

## Source of truth

Application styling is defined in `src/index.css` and imports `@make-kits/tailwind-ui-components/style.css`. The file maps the kit’s palette, spacing, radius, weight, and typography primitives into product-level semantic aliases. Components must consume those variables rather than introducing isolated colors, spacing, typography, borders, radii, shadows, or motion values.

Tailwind v4's `@theme inline` exposes the same semantic colors, font families, type scale, weights, radii, shadows, and spacing to utility classes. Update the aliases in `:root` to restyle existing screens and utility-based additions together. App component rules remain unlayered because the compiled kit hoists its empty `components` layer ahead of `base`; placing app rules in that layer would allow Preflight to erase component spacing and borders. Global element defaults remain in `@layer base`. There is no separate `styles/global.css` in this project.

Lucide icons use the centralized `--icon-size-*` scale through the `iconSize` mapping in `src/App.tsx`; do not add numeric icon sizes directly in JSX.

## Typography

- Use only the Inter faces wired through the selected kit CSS.
- `--font-body` is used for interface and body copy.
- `--font-display` is used for headings and editorial review text.
- Use the `--type-*` scale, which maps to the kit’s typography tokens.
- Body and supporting text use the body scale (14px or larger at the default theme); caption sizing is reserved for compact badges and metadata.
- Keep display tracking at or above `-0.04em`.
- Balance headings and keep body copy within a readable line length.

## Color

- `--background` provides the application canvas.
- Surface roles establish tonal elevation.
- Foreground roles establish text hierarchy.
- Primary and on-primary are paired for filled actions.
- Primary-container is used for tonal controls and supporting emphasis.
- Success roles indicate verified records and completed states.
- Error roles identify the disputed-review side of a case.
- Outline is reserved for important field boundaries; outline-variant is used for dividers.

## Structure

- Prefer tonal surfaces and whitespace over decorative shadows.
- Use cards only when content is a discrete, actionable record.
- Case comparisons may use a two-column split on larger screens and stack on small screens.
- Inputs use the kit’s medium radius, cards use its extra-large radius, and buttons use the full product radius.
- Maintain a 48px primary touch target.

## Motion

- Use `--motion-fast`, `--motion-state`, and the shared easing tokens.
- Pressable controls scale to `--press-scale`.
- Animate only explicit composited properties.
- Stateful icons may cross-fade with scale and blur.
- Every motion treatment must have a reduced-motion alternative.

## Interaction

- Keep one dominant action per surface.
- Preserve visible focus styles.
- Copy actions must provide both icon and text confirmation.
- Protected routes explain why the user was redirected and provide the required next step.

## Responsive behavior

- The persistent header collapses to a menu on smaller screens.
- Comparison layouts and form grids stack without losing content order.
- Primary actions become full-width when horizontal space is constrained.
