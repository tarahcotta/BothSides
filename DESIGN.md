# BothSides Design System

## Direction

BothSides uses Material Design 3 adapted for a calm, evidence-led product. Tonal surfaces communicate hierarchy, fully rounded action controls provide clear affordances, and outlined records keep the interface factual rather than decorative.

## Source of truth

Application styling is defined in `src/index.css` and imports `@make-kits/mui-for-figma-v9-0-0-material-ui/style.css`. The file maps the kit’s semantic tokens into `--md-sys-*` roles and local compatibility aliases. Components must consume those variables rather than introducing isolated colors, spacing, typography, borders, radii, shadows, or motion values.

## Typography

- Use only the Roboto faces wired through the selected kit CSS.
- `--font-body` is used for interface and body copy.
- `--font-display` is used for headings and editorial review text.
- Use the `--type-*` scale, which maps to the kit’s typography tokens.
- Keep display tracking at or above `-0.04em`.
- Balance headings and keep body copy within a readable line length.

## Color

- `--md-sys-color-surface` provides the application canvas.
- Surface-container roles establish tonal elevation.
- On-surface roles establish text hierarchy.
- Primary and on-primary are paired for filled actions.
- Primary-container is used for tonal controls and supporting emphasis.
- Success roles indicate verified records and completed states.
- Error roles identify the disputed-review side of a case.
- Outline is reserved for important field boundaries; outline-variant is used for dividers.

## Structure

- Prefer tonal surfaces and whitespace over decorative shadows.
- Use cards only when content is a discrete, actionable record.
- Case comparisons may use a two-column split on larger screens and stack on small screens.
- Inputs use the MD3 small shape, cards use the medium shape, and buttons use the full shape.
- Maintain a 48px primary touch target.

## Motion

- Use the MD3-aligned `--motion-fast`, `--motion-state`, and emphasized easing tokens.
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
