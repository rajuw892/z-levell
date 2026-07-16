import type { StylePreset } from '@zlevel/types'

export function generateGlobalsCss(preset: StylePreset): string {
  return `@tailwind base;
@tailwind components;
@tailwind utilities;

@import url('https://fonts.googleapis.com/css2?family=${encodeFont(preset.typography.displayFont)}:wght@300;400;500;600;700;800&family=${encodeFont(preset.typography.bodyFont)}:wght@300;400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap');

:root {
  --font-display: '${preset.typography.displayFont}', system-ui, sans-serif;
  --font-body: '${preset.typography.bodyFont}', system-ui, sans-serif;
  --font-mono: 'JetBrains Mono', monospace;

  --color-bg: ${preset.palette.background};
  --color-surface: ${preset.palette.surface};
  --color-primary: ${preset.palette.primary};
  --color-secondary: ${preset.palette.secondary};
  --color-accent: ${preset.palette.accent};
  --color-text: ${preset.palette.text};
  --color-muted: ${preset.palette.muted};

  /* Glass system */
  --glass-bg: rgba(255, 255, 255, 0.03);
  --glass-bg-hover: rgba(255, 255, 255, 0.06);
  --glass-border: rgba(255, 255, 255, 0.08);
  --glass-border-hover: rgba(255, 255, 255, 0.14);
  --glass-blur: 24px;
  --glass-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.06);

  /* Motion */
  --ease-out-expo: cubic-bezier(0.16, 1, 0.3, 1);
  --ease-out-quart: cubic-bezier(0.25, 1, 0.5, 1);
  --duration-reveal: 0.9s;
}

* {
  margin: 0;
  padding: 0;
  box-sizing: border-box;
}

html {
  scroll-behavior: smooth;
}

body {
  background-color: #000000;
  color: var(--color-text);
  font-family: var(--font-body);
  font-size: 16px;
  line-height: 1.6;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
  overflow-x: hidden;
}

/* Invisible scrollbar */
::-webkit-scrollbar { width: 0px; }

/* Premium selection */
::selection {
  background-color: rgba(255, 255, 255, 0.15);
  color: #ffffff;
}

/* Focus */
:focus-visible {
  outline: 1px solid rgba(255, 255, 255, 0.2);
  outline-offset: 2px;
  border-radius: 4px;
}

/* Heading typography */
h1, h2, h3, h4, h5, h6 {
  font-family: var(--font-display);
  font-weight: ${preset.typography.displayWeight};
  line-height: 1.05;
  letter-spacing: -0.03em;
}

h1 {
  font-size: clamp(3rem, 7vw, 6rem);
}

h2 {
  font-size: clamp(2.2rem, 5vw, 4rem);
}

h3 {
  font-size: clamp(1.3rem, 2.5vw, 1.8rem);
}

/* Muted text utility */
.text-muted {
  color: rgba(255, 255, 255, 0.6);
}

/* Gradient text — white to translucent */
.text-gradient {
  background: linear-gradient(180deg, #ffffff 0%, rgba(255, 255, 255, 0.4) 100%);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
}

/* Accent gradient text */
.text-gradient-accent {
  background: linear-gradient(135deg, ${preset.palette.accent} 0%, ${preset.palette.text} 100%);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
}

/* Glass card */
.glass {
  background: var(--glass-bg);
  backdrop-filter: blur(var(--glass-blur));
  -webkit-backdrop-filter: blur(var(--glass-blur));
  border: 1px solid var(--glass-border);
  box-shadow: var(--glass-shadow);
}

.glass:hover {
  background: var(--glass-bg-hover);
  border-color: var(--glass-border-hover);
}

/* 3D reveal animation */
@keyframes reveal3d {
  from {
    opacity: 0;
    transform: translate3d(0, 50px, -80px) rotateX(15deg);
  }
  to {
    opacity: 1;
    transform: translate3d(0, 0, 0) rotateX(0deg);
  }
}

.reveal-3d {
  animation: reveal3d var(--duration-reveal) var(--ease-out-expo) both;
}

/* Vignette overlay */
.vignette::after {
  content: '';
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: 2;
  background: radial-gradient(circle at center, transparent 0%, rgba(0, 0, 0, 0.28) 100%);
}

/* Noise texture */
body::before {
  content: '';
  position: fixed;
  inset: 0;
  opacity: 0.018;
  background-image: url("data:image/svg+xml,%3Csvg viewBox='0 0 256 256' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence baseFrequency='0.8' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E");
  pointer-events: none;
  z-index: 9999;
}

/* Responsive image */
img { max-width: 100%; height: auto; }
a { color: inherit; text-decoration: none; }
`
}

function encodeFont(name: string): string {
  return name.replace(/\s+/g, '+')
}
