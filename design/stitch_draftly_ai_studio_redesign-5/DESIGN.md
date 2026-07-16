---
name: Luminous AI Builder
colors:
  surface: '#10131a'
  surface-dim: '#10131a'
  surface-bright: '#363940'
  surface-container-lowest: '#0b0e14'
  surface-container-low: '#191c22'
  surface-container: '#1d2026'
  surface-container-high: '#272a31'
  surface-container-highest: '#32353c'
  on-surface: '#e1e2eb'
  on-surface-variant: '#cbc3d7'
  inverse-surface: '#e1e2eb'
  inverse-on-surface: '#2e3037'
  outline: '#958ea0'
  outline-variant: '#494454'
  surface-tint: '#d0bcff'
  primary: '#d0bcff'
  on-primary: '#3c0091'
  primary-container: '#a078ff'
  on-primary-container: '#340080'
  inverse-primary: '#6d3bd7'
  secondary: '#adc6ff'
  on-secondary: '#002e6a'
  secondary-container: '#0566d9'
  on-secondary-container: '#e6ecff'
  tertiary: '#ffb869'
  on-tertiary: '#482900'
  tertiary-container: '#ca801e'
  on-tertiary-container: '#3f2300'
  error: '#ffb4ab'
  on-error: '#690005'
  error-container: '#93000a'
  on-error-container: '#ffdad6'
  primary-fixed: '#e9ddff'
  primary-fixed-dim: '#d0bcff'
  on-primary-fixed: '#23005c'
  on-primary-fixed-variant: '#5516be'
  secondary-fixed: '#d8e2ff'
  secondary-fixed-dim: '#adc6ff'
  on-secondary-fixed: '#001a42'
  on-secondary-fixed-variant: '#004395'
  tertiary-fixed: '#ffdcbb'
  tertiary-fixed-dim: '#ffb869'
  on-tertiary-fixed: '#2c1700'
  on-tertiary-fixed-variant: '#673d00'
  background: '#10131a'
  on-background: '#e1e2eb'
  surface-variant: '#32353c'
typography:
  display-xl:
    fontFamily: Geist
    fontSize: 48px
    fontWeight: '700'
    lineHeight: '1.1'
    letterSpacing: -0.04em
  headline-lg:
    fontFamily: Geist
    fontSize: 32px
    fontWeight: '600'
    lineHeight: '1.2'
    letterSpacing: -0.02em
  headline-lg-mobile:
    fontFamily: Geist
    fontSize: 24px
    fontWeight: '600'
    lineHeight: '1.2'
  title-md:
    fontFamily: Geist
    fontSize: 18px
    fontWeight: '500'
    lineHeight: '1.5'
  body-base:
    fontFamily: Inter
    fontSize: 15px
    fontWeight: '400'
    lineHeight: '1.6'
  label-sm:
    fontFamily: Geist
    fontSize: 13px
    fontWeight: '500'
    lineHeight: '1'
    letterSpacing: 0.02em
  mono-code:
    fontFamily: jetbrainsMono
    fontSize: 14px
    fontWeight: '400'
    lineHeight: '1.5'
rounded:
  sm: 0.25rem
  DEFAULT: 0.5rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  full: 9999px
spacing:
  container-max: 1440px
  gutter: 24px
  margin-desktop: 40px
  margin-mobile: 16px
  stack-xs: 4px
  stack-sm: 8px
  stack-md: 16px
  stack-lg: 32px
---

## Brand & Style

The design system is engineered for a premium, high-performance AI website creation platform. It balances technical sophistication with an approachable "magical" quality. The aesthetic is heavily inspired by modern creative tools like Framer and Lovable, prioritizing focus and clarity within a deep, immersive environment.

The style is **Modern / Glassmorphic**, characterized by:
- **Depth through Translucency:** Using backdrop blurs and semi-transparent layers to establish hierarchy without heavy shadows.
- **Micro-glows:** Subtle, luminous borders and accents that suggest "energy" and AI-driven activity.
- **Precision Grids:** Faint background patterns that provide a sense of structure and a "canvas" feel for building.
- **Tactile Refinement:** High-radius corners and smooth transitions that make the interface feel friendly and polished.

## Colors

The palette is anchored in a deep, near-black navy to provide maximum contrast for generative content. 

- **Primary (Electric Violet):** Used for primary actions and "AI-powered" moments. It represents the creative spark.
- **Secondary (Soft Blue):** Used for secondary interactions, links, and success states, providing a calming balance to the violet.
- **The "Glow" Logic:** Borders on active cards or focused inputs utilize a linear gradient from Primary to Secondary with a low-opacity outer glow (5-10px blur) to simulate illumination.
- **Surface Strategy:** Surfaces are layered using slightly lighter shades of navy (hex #161B22) rather than grey, maintaining the "Deep Sea" richness of the brand.

## Typography

This design system utilizes a dual-sans-serif approach to maximize both technical precision and readability.

- **Geist** is used for all display, headline, and UI label elements. Its geometric rigour and tight tracking mirror the precision of a code editor or modern design tool.
- **Inter** is used for body copy and long-form text, chosen for its exceptional legibility and neutral character that allows user-generated content to shine.
- **Contrast:** Headlines should lean into tight letter-spacing (`-0.02em` to `-0.04em`) to create a compact, high-end "editorial" look.

## Layout & Spacing

The layout philosophy is based on a **Fixed Sidebar / Fluid Workspace** model typical of high-end SaaS tools.

- **Grid Canvas:** The main workspace features a subtle 24px square grid background in `rgba(255,255,255, 0.03)`.
- **Sidebars:** Left-hand navigation and properties panels are fixed at 280px–320px. They use a solid background with a 1px right/left border.
- **Responsive Adaptations:** 
    - **Desktop:** 12-column system for dashboard views.
    - **Tablet:** Collapsible sidebars and 8-column grid.
    - **Mobile:** Single column stack with navigation moving to a bottom bar or top-level hamburger. Margins reduce to 16px to maximize screen real estate.

## Elevation & Depth

Hierarchy is established through **Tonal Stacking** and **Glassmorphism** rather than traditional drop shadows.

- **Level 0 (Base):** The deepest navy (#0B0E14). Used for the main background.
- **Level 1 (Panels):** Slightly lighter (#161B22). Used for sidebars and header bars.
- **Level 2 (Cards/Modals):** A semi-transparent overlay with `backdrop-filter: blur(12px)`. These elements use a 1px "inner-glow" border (white at 10% opacity) to catch the light.
- **Interaction Depth:** When an element is hovered, its border opacity increases, and a subtle Primary color glow is applied to the border-top.

## Shapes

The design system uses a "Rounded" geometry to maintain a friendly and contemporary feel.

- **Standard Elements:** Buttons, inputs, and small chips use `rounded-md` (0.5rem / 8px).
- **Containers:** Project cards, main panels, and modals use `rounded-xl` (1rem / 16px) or `rounded-2xl` (1.25rem / 20px) to create a soft, "containerized" look.
- **Icon Wrappers:** Often use a squircle or a continuous-corner radius for a more custom, premium feel compared to standard circles.

## Components

### Buttons
- **Primary:** Solid Electric Violet background with white text. On hover, apply a 15px spread glow of the same color at 30% opacity.
- **Secondary:** Transparent background with a 1px white border (15% opacity). Hover state fills the background with a subtle white tint (5%).
- **Ghost:** No border or background. Used for low-priority actions in sidebars.

### Input Fields
- **Default:** Dark background with a subtle border. 
- **Active State:** The border transitions to a Primary-to-Secondary gradient with a 1px thickness.
- **AI Prompt Input:** Larger than standard inputs, featuring a "sparkle" icon and a faint violet pulse animation when the AI is processing.

### Cards
- Used for project templates or component libraries. 
- Feature a 1px border and 16px corner radius. 
- Image content within cards should have a 1px inner stroke to prevent them from "bleeding" into the dark UI.

### Chips/Badges
- Used for status (e.g., "Draft", "Live"). 
- Small, uppercase Geist font. 
- Backgrounds should be highly desaturated versions of the status color (e.g., Success is a very dark green with a bright green text).

### Tooltips & Popovers
- High-blur glassmorphism background. 
- No borders, relying on a subtle 20px shadow to separate from Level 2 surfaces.