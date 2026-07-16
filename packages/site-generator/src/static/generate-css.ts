import type { SceneConfig, StylePreset } from '@zlevel/types'

export function generateStyleCss(preset: StylePreset, config?: SceneConfig): string {
  const t = computeTokens(preset)
  const scene = config?.ambientConfig ?? preset.scene
  const blendMode = config?.depthLayers[0]?.blendMode ?? preset.scene.frameBlendMode
  return `/* Z-Level Generated — Cinematic Website */
:root {
  --accent: ${preset.palette.accent};
  --accent-rgb: ${hexToRgb(preset.palette.accent)};
  --bg: ${preset.palette.background};
  --surface: ${preset.palette.surface};
  --text: ${preset.palette.text};
  --muted: ${preset.palette.muted};
  --ease: cubic-bezier(0.16, 1, 0.3, 1);
  --ease-smooth: cubic-bezier(0.25, 1, 0.5, 1);
  --font-display: '${preset.typography.displayFont}', serif;
  --font-body: '${preset.typography.bodyFont}', sans-serif;
  --btn-bg: ${t.btnBg};
  --btn-fg: ${t.btnFg};
  --btn-radius: ${t.btnRadius};
  --card-radius: ${t.cardRadius};
  --nav-radius: ${t.navRadius};
  --glass-bg: ${t.glassBg};
  --glass-blur: ${t.glassBlur};
  --glass-border: ${t.glassBorder};
  --section-pad: ${t.pad};
  --section-pad-lg: ${t.padLg};
}

*, *::before, *::after { margin: 0; padding: 0; box-sizing: border-box; }
html { scroll-behavior: smooth; }
body {
  background: radial-gradient(140% 100% at 50% 0%, ${preset.palette.surface} 0%, ${preset.palette.background} 55%);
  color: var(--text);
  font-family: var(--font-body);
  -webkit-font-smoothing: antialiased;
  overflow-x: hidden;
  line-height: 1.6;
  max-width: 100vw;
}
html { overflow-x: hidden; }
::-webkit-scrollbar { width: 0; }
::selection { background: rgba(var(--accent-rgb), 0.3); color: #fff; }
img { max-width: 100%; height: auto; display: block; }
a { color: inherit; text-decoration: none; }

/* ═══ Scroll Canvas ═══ */
#scroll-canvas {
  position: fixed; inset: 0; width: 100%; height: 100%; z-index: 0;
  pointer-events: none;
}

/* ═══ Scene Overlays ═══ */
#scene-overlay { position: fixed; inset: 0; z-index: 1; pointer-events: none; }
.ov-color { position: absolute; inset: 0; background: ${scene.overlayColor}; opacity: ${scene.overlayOpacity}; mix-blend-mode: ${blendMode}; }
.ov-vignette { position: absolute; inset: 0; background: radial-gradient(ellipse at center, transparent 25%, rgba(0,0,0,${scene.vignetteStrength}) 100%); }
.ov-top { position: absolute; top: 0; left: 0; right: 0; height: 150px; background: linear-gradient(to bottom, rgba(0,0,0,0.5), transparent); }
.ov-bottom { position: absolute; bottom: 0; left: 0; right: 0; height: 200px; background: linear-gradient(to top, rgba(0,0,0,0.4), transparent); }
.ov-grain { position: absolute; inset: 0; display: ${scene.noiseGrain ? 'block' : 'none'}; opacity: 0.02; background-image: url("data:image/svg+xml,%3Csvg viewBox='0 0 256 256' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence baseFrequency='0.8' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E"); }
.ov-scanlines { position: absolute; inset: 0; display: ${scene.scanlines ? 'block' : 'none'}; opacity: 0.03; background: repeating-linear-gradient(0deg, transparent, transparent 2px, rgba(0,0,0,0.3) 2px, rgba(0,0,0,0.3) 4px); }

#glow-canvas, #particle-canvas { position: fixed; inset: 0; width: 100%; height: 100%; z-index: 2; pointer-events: none; }
#content { position: relative; z-index: 10; }

/* ═══ Glass ═══ */
.glass {
  background: var(--glass-bg);
  backdrop-filter: blur(var(--glass-blur)); -webkit-backdrop-filter: blur(var(--glass-blur));
  border: 1px solid var(--glass-border);
  box-shadow: inset 0 1px 0 rgba(255,255,255,0.05);
}
.glass:hover { background: var(--glass-bg); filter: brightness(1.25); border-color: rgba(255,255,255,0.18); }

/* ═══ Typography ═══ */
.text-gradient {
  background: linear-gradient(180deg, #fff 0%, rgba(255,255,255,0.35) 100%);
  -webkit-background-clip: text; -webkit-text-fill-color: transparent; background-clip: text;
}
.text-accent-gradient {
  background: linear-gradient(135deg, var(--accent) 0%, #fff 100%);
  -webkit-background-clip: text; -webkit-text-fill-color: transparent; background-clip: text;
}
.text-huge {
  font-family: var(--font-display);
  font-size: clamp(3.5rem, 8vw, 7rem);
  font-weight: ${preset.typography.displayWeight};
  line-height: 0.92;
  letter-spacing: -0.04em;
}
.text-large {
  font-family: var(--font-display);
  font-size: clamp(2.2rem, 5vw, 4rem);
  font-weight: ${preset.typography.displayWeight};
  line-height: 0.95;
  letter-spacing: -0.03em;
}
.text-label {
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.25em;
  color: rgba(255,255,255,0.35);
}
.text-body { font-size: clamp(0.9rem, 1.4vw, 1.05rem); line-height: 1.75; color: rgba(255,255,255,0.45); }

/* ═══ Decorative Background Text ═══ */
/* NOTE: .bg-text removed — was causing overflow. Using hero-bg-text with proper clipping instead. */

/* ═══ Buttons ═══ */
.btn-primary {
  display: inline-flex; align-items: center; justify-content: center; gap: 8px;
  padding: 16px 36px; border-radius: var(--btn-radius);
  font-size: 13px; font-weight: 600; letter-spacing: 0.03em;
  background: var(--btn-bg); color: var(--btn-fg); text-decoration: none;
  transition: all 0.4s var(--ease);
  box-shadow: 0 4px 24px rgba(var(--accent-rgb),0.18);
}
.btn-primary:hover { transform: translateY(-3px); box-shadow: 0 12px 44px rgba(var(--accent-rgb),0.32); }

.btn-glass {
  display: inline-flex; align-items: center; justify-content: center; gap: 8px;
  padding: 16px 36px; border-radius: var(--btn-radius);
  font-size: 13px; font-weight: 500; color: #fff; text-decoration: none;
  background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.1);
  backdrop-filter: blur(16px);
  transition: all 0.4s var(--ease);
}
.btn-glass:hover { transform: translateY(-3px); background: rgba(255,255,255,0.08); border-color: rgba(255,255,255,0.2); }

/* ═══ Navigation ═══ */
#nav { position: fixed; top: 0; left: 0; right: 0; z-index: 50; display: flex; justify-content: center; padding: 20px 24px; transition: padding 0.5s var(--ease); }
#nav.scrolled { padding: 12px 24px; }
.nav-inner {
  display: flex; align-items: center; justify-content: space-between;
  width: 100%; max-width: 900px; padding: 10px 10px 10px 24px;
  border-radius: var(--nav-radius); background: rgba(0,0,0,0.3); border: 1px solid rgba(255,255,255,0.06);
  backdrop-filter: blur(24px); -webkit-backdrop-filter: blur(24px);
  transition: all 0.5s var(--ease);
}
#nav.scrolled .nav-inner { background: rgba(0,0,0,0.7); box-shadow: 0 8px 40px rgba(0,0,0,0.5); border-color: rgba(255,255,255,0.08); }
.nav-brand { font-family: var(--font-display); font-size: 15px; font-weight: 600; letter-spacing: -0.01em; }
.nav-links { display: flex; align-items: center; gap: 2px; }
.nav-links a { padding: 8px 16px; border-radius: 100px; font-size: 12px; color: rgba(255,255,255,0.45); transition: all 0.3s; }
.nav-links a:hover { background: rgba(255,255,255,0.06); color: #fff; }
.nav-cta { margin-left: 8px !important; padding: 8px 22px !important; background: #fff !important; color: #000 !important; font-weight: 600 !important; }

/* ═══ Loader ═══ */
#loader { position: fixed; inset: 0; z-index: 100; background: #08080b; display: flex; align-items: center; justify-content: center; transition: opacity 0.8s var(--ease), visibility 0.8s; }
#loader.hidden { opacity: 0; visibility: hidden; pointer-events: none; }
.loader-inner { display: flex; flex-direction: column; align-items: center; gap: 28px; }
.loader-z {
  font-family: 'Marcellus', Georgia, serif;
  font-weight: 700; font-size: 140px; line-height: 0.9;
  background: linear-gradient(100deg, #1e3aff 0%, #2e5bff 38%, #6f97ff 47%, #aac4ff 50%, #6f97ff 53%, #2e5bff 62%, #1e3aff 100%);
  background-size: 250% 100%;
  -webkit-background-clip: text; background-clip: text; -webkit-text-fill-color: transparent; color: transparent;
  animation: z-sweep 2.4s cubic-bezier(0.5, 0, 0.2, 1) infinite;
  filter: drop-shadow(0 0 7px rgba(46,91,255,0.95)) drop-shadow(0 0 22px rgba(46,91,255,0.6)) drop-shadow(0 0 52px rgba(46,91,255,0.4));
}
.loader-bar { width: 110px; height: 2px; border-radius: 2px; overflow: hidden; background: rgba(255,255,255,0.07); }
.loader-fill { height: 100%; width: 0%; border-radius: 2px; background: linear-gradient(90deg, #1e3aff, #6f97ff); box-shadow: 0 0 10px rgba(46,91,255,0.6); transition: width 0.3s; }
@keyframes z-sweep { 0% { background-position: 140% 0; } 100% { background-position: -40% 0; } }

/* ═══ Cursor ═══ */
#cursor-glow {
  position: fixed; top: 0; left: 0; width: 500px; height: 500px;
  border-radius: 50%; pointer-events: none; z-index: 60;
  background: radial-gradient(circle, rgba(var(--accent-rgb),0.06) 0%, transparent 65%);
  transform: translate(-50%, -50%); will-change: transform;
  mix-blend-mode: screen;
}

/* ═══ Scroll Indicator ═══ */
.scroll-indicator { opacity: 0; animation: fadeUp 1s var(--ease) 2.5s forwards; }
.scroll-mouse { width: 22px; height: 34px; border-radius: 11px; border: 1.5px solid rgba(255,255,255,0.15); display: flex; align-items: flex-start; justify-content: center; padding-top: 7px; }
.scroll-dot { width: 3px; height: 6px; border-radius: 2px; background: rgba(255,255,255,0.4); animation: scrollBounce 2s ease-in-out infinite; }

/* ═══ Horizontal Divider ═══ */
.divider { height: 1px; background: rgba(255,255,255,0.06); }

/* ═══ Marquee ═══ */
.marquee { overflow: hidden; position: relative; padding: 24px 0; }
.marquee::before, .marquee::after { content: ''; position: absolute; top: 0; bottom: 0; width: 150px; z-index: 2; }
.marquee::before { left: 0; background: linear-gradient(to right, #000, transparent); }
.marquee::after { right: 0; background: linear-gradient(to left, #000, transparent); }
.marquee-track { display: flex; align-items: center; gap: 72px; white-space: nowrap; animation: marquee 35s linear infinite; }

/* ═══ Section Spacing ═══ */
.section-gap { padding-top: var(--section-pad); padding-bottom: var(--section-pad); }
.section-gap-lg { padding-top: var(--section-pad-lg); padding-bottom: var(--section-pad-lg); }

/* ═══ Creative Layout Helpers ═══ */
.overlap-up { margin-top: -80px; position: relative; z-index: 5; }
.offset-right { margin-right: -5vw; }
.offset-left { margin-left: -5vw; }
.sticky-section { position: sticky; top: 0; min-height: 100vh; display: flex; align-items: center; }

/* ═══ Animations ═══ */
.reveal {
  opacity: 0; transform: translateY(40px);
  transition: opacity 0.9s var(--ease), transform 0.9s var(--ease);
}
.reveal.visible { opacity: 1; transform: translateY(0); }

.reveal-3d {
  opacity: 0; transform: perspective(1200px) translate3d(0, 60px, -100px) rotateX(12deg);
  transition: opacity 1s var(--ease), transform 1s var(--ease);
}
.reveal-3d.visible { opacity: 1; transform: perspective(1200px) translate3d(0, 0, 0) rotateX(0deg); }

.reveal-left {
  opacity: 0; transform: translateX(-60px);
  transition: opacity 0.9s var(--ease), transform 0.9s var(--ease);
}
.reveal-left.visible { opacity: 1; transform: translateX(0); }

.reveal-right {
  opacity: 0; transform: translateX(60px);
  transition: opacity 0.9s var(--ease), transform 0.9s var(--ease);
}
.reveal-right.visible { opacity: 1; transform: translateX(0); }

.reveal-scale {
  opacity: 0; transform: scale(0.9);
  transition: opacity 0.9s var(--ease), transform 0.9s var(--ease);
}
.reveal-scale.visible { opacity: 1; transform: scale(1); }

.reveal-clip {
  clip-path: inset(100% 0 0 0);
  transition: clip-path 1.2s var(--ease);
}
.reveal-clip.visible { clip-path: inset(0 0 0 0); }

/* ═══ Hover Effects ═══ */
.card-hover { transition: all 0.5s var(--ease); }
.card-hover:hover { transform: translateY(-4px); border-color: rgba(255,255,255,0.15); }
.card-hover:hover .card-accent { width: 16px; }

.card-accent { width: 8px; height: 2px; background: var(--accent); transition: width 0.5s var(--ease); }

/* ═══ Counter Animation ═══ */
.counter-value { font-variant-numeric: tabular-nums; }

/* ═══ Keyframes ═══ */
@keyframes fadeUp { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } }
@keyframes scrollBounce { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(8px); } }
@keyframes marquee { 0% { transform: translateX(0); } 100% { transform: translateX(-50%); } }
@keyframes float { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-12px); } }
@keyframes pulse-glow { 0%, 100% { box-shadow: 0 0 0 0 rgba(var(--accent-rgb),0.3); } 50% { box-shadow: 0 0 0 8px rgba(var(--accent-rgb),0); } }

/* ═══ HERO SECTION ═══ */
.hero-overlay {
  position: absolute; inset: 0; z-index: 3; pointer-events: none;
  background:
    radial-gradient(ellipse at 50% 40%, transparent 30%, rgba(0,0,0,0.5) 70%),
    linear-gradient(to bottom, rgba(0,0,0,0.3) 0%, transparent 30%, transparent 60%, rgba(0,0,0,0.7) 100%);
}

.hero-center {
  position: relative; z-index: 10;
  height: 100vh;
  display: flex; align-items: center; justify-content: center;
  padding: 0 24px;
}

.hero-content { text-align: center; max-width: 1000px; }

.hero-badge {
  display: inline-flex; align-items: center; gap: 10px;
  padding: 8px 20px; border-radius: 100px; margin-bottom: 40px;
  background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.08);
  backdrop-filter: blur(20px);
  font-size: 11px; color: rgba(255,255,255,0.5);
}
.hero-badge-dot {
  width: 6px; height: 6px; border-radius: 50%;
  background: var(--accent);
  box-shadow: 0 0 12px var(--accent), 0 0 4px var(--accent);
  animation: pulse-glow 2s ease-in-out infinite;
}

.hero-headline {
  font-family: var(--font-display);
  font-size: clamp(4rem, 10vw, 9rem);
  font-weight: ${preset.typography.displayWeight};
  line-height: 0.88;
  letter-spacing: -0.05em;
  margin-bottom: 0;
  position: relative;
}
.hero-headline-text {
  background: linear-gradient(180deg, #ffffff 0%, rgba(255,255,255,0.5) 80%);
  -webkit-background-clip: text; -webkit-text-fill-color: transparent; background-clip: text;
  position: relative; z-index: 2;
  text-shadow: none;
}
/* Glow behind headline */
.hero-headline::after {
  content: '';
  position: absolute;
  top: 50%; left: 50%;
  transform: translate(-50%, -50%);
  width: 80%; height: 120%;
  background: radial-gradient(ellipse, rgba(var(--accent-rgb), 0.08) 0%, transparent 70%);
  filter: blur(40px);
  pointer-events: none; z-index: 1;
}

.hero-line {
  width: 60px; height: 2px; margin: 32px auto;
  background: linear-gradient(90deg, transparent, var(--accent), transparent);
  opacity: 0.6;
}

.hero-sub {
  font-size: clamp(0.95rem, 1.6vw, 1.1rem);
  line-height: 1.75;
  color: rgba(255,255,255,0.45);
  max-width: 480px; margin: 0 auto 48px;
}

.hero-cta { display: flex; flex-wrap: wrap; gap: 12px; justify-content: center; }

/* Floating 3D accent elements */
.hero-accent-1 {
  position: absolute; z-index: 4; pointer-events: none;
  width: 200px; height: 200px; border-radius: 50%;
  top: 15vh; right: 8vw;
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  animation: float 8s ease-in-out infinite;
  opacity: 0.4;
}
.hero-accent-2 {
  position: absolute; z-index: 4; pointer-events: none;
  width: 1px; height: 30vh;
  top: 10vh; left: 12vw;
  background: linear-gradient(to bottom, transparent, rgba(var(--accent-rgb), 0.15), transparent);
  animation: float 10s ease-in-out infinite reverse;
}
.hero-accent-3 {
  position: absolute; z-index: 4; pointer-events: none;
  width: 300px; height: 300px;
  bottom: 20vh; left: -5vw;
  border: 1px solid rgba(255,255,255,0.03);
  border-radius: 30% 70% 70% 30% / 30% 30% 70% 70%;
  animation: float 12s ease-in-out infinite, morphBlob 20s ease-in-out infinite;
  opacity: 0.3;
}

.hero-bg-text {
  position: absolute; z-index: 2;
  font-family: var(--font-display);
  font-size: clamp(10rem, 22vw, 20rem);
  font-weight: 800; line-height: 0.85;
  color: transparent;
  -webkit-text-stroke: 1px rgba(255,255,255,0.03);
  pointer-events: none; user-select: none;
  white-space: nowrap; letter-spacing: -0.06em;
  width: 100vw; overflow: hidden; text-align: center;
}

/* Hero bottom bar — pinned to bottom of first viewport */
.hero-bottom {
  position: absolute; top: calc(100vh - 60px); left: 0; right: 0; z-index: 10;
  padding: 0 32px;
}
.hero-bottom-inner {
  display: flex; align-items: center; justify-content: space-between;
  max-width: 1400px; margin: 0 auto;
}
.hero-bottom-label {
  font-size: 10px; text-transform: uppercase; letter-spacing: 0.2em;
  color: rgba(255,255,255,0.25);
}

@keyframes morphBlob {
  0%, 100% { border-radius: 30% 70% 70% 30% / 30% 30% 70% 70%; }
  25% { border-radius: 58% 42% 75% 25% / 76% 46% 54% 24%; }
  50% { border-radius: 50% 50% 33% 67% / 55% 27% 73% 45%; }
  75% { border-radius: 33% 67% 58% 42% / 63% 68% 32% 37%; }
}

/* ═══ Responsive ═══ */
@media (max-width: 768px) {
  .nav-links { display: none; }
  #cursor-glow { display: none; }
  .bg-text { font-size: clamp(4rem, 15vw, 8rem); }
  .hero-bg-text { font-size: clamp(5rem, 18vw, 10rem); -webkit-text-stroke: 1px rgba(255,255,255,0.02); }
  .hero-headline { font-size: clamp(3rem, 12vw, 5rem); }
  .hero-accent-1, .hero-accent-3 { display: none; }
  .hero-center { height: 100vh; padding: 0 16px; }
  .hide-mobile { display: none; }
}

@media (min-width: 769px) {
  .hide-desktop { display: none; }
}

/* ═══ Card radius — token-driven; fully sharp for 'none' presets ═══ */
${preset.layout.borderRadius === 'none'
    ? '.rounded-2xl,.rounded-3xl,.rounded-xl,.rounded-lg,.rounded-full{border-radius:0 !important}'
    : '.rounded-2xl{border-radius:var(--card-radius) !important}'}

/* ═══ HERO · split (split-left / split-right) ═══ */
.hero-split { position: relative; z-index: 10; min-height: 100vh; display: flex; align-items: center; padding: 0 max(6vw, 32px); }
.hero-split-left .hero-split { justify-content: flex-start; }
.hero-split-right .hero-split { justify-content: flex-end; }
.hero-split-inner { max-width: 620px; text-align: left; }
.hero-split-right .hero-split-inner { text-align: right; }
.hero-headline-split { font-size: clamp(3rem, 7vw, 6.5rem); }
.hero-line-start { margin-left: 0; }
.hero-split-right .hero-line-start { margin-left: auto; }
.hero-sub-start { margin-left: 0; max-width: 460px; }
.hero-split-right .hero-sub-start { margin-left: auto; }
.hero-cta-start { justify-content: flex-start; }
.hero-split-right .hero-cta-start { justify-content: flex-end; }

/* ═══ HERO · fullbleed ═══ */
.hero-fullbleed { position: relative; z-index: 10; min-height: 100vh; display: flex; flex-direction: column; justify-content: flex-end; padding: 0 max(5vw, 24px) 16vh; }
.hero-headline-full { font-size: clamp(4rem, 14vw, 13rem); line-height: 0.82; margin: 18px 0; text-align: left; letter-spacing: -0.04em; }
.hero-fullbleed-row { display: flex; justify-content: space-between; align-items: flex-end; gap: 32px; flex-wrap: wrap; }
.hero-sub-full { max-width: 440px; margin: 0; }
.hero-bg-text-full { top: auto; bottom: 6vh; left: 0; text-align: left; padding-left: 4vw; transform: none; }

/* ═══ HERO · minimal ═══ */
.hero-minimal { max-width: 760px; }
.hero-headline-min { font-size: clamp(2.4rem, 6vw, 5rem); font-weight: 500; letter-spacing: -0.03em; line-height: 1.02; }
.hero-minimal .hero-sub { margin-top: 28px; }

/* ═══ FEATURES · numbered-list ═══ */
.feat-list { display: flex; flex-direction: column; }
.feat-row { display: grid; grid-template-columns: auto 1fr; gap: clamp(20px, 4vw, 48px); align-items: start; padding: clamp(24px, 4vh, 40px) 0; border-top: 1px solid rgba(255,255,255,0.08); }
.feat-row:last-child { border-bottom: 1px solid rgba(255,255,255,0.08); }
.feat-num { font-family: var(--font-display); font-size: clamp(2.4rem, 5vw, 4rem); font-weight: 700; line-height: 0.9; color: transparent; -webkit-text-stroke: 1px rgba(var(--accent-rgb),0.45); }
.feat-row-title { font-family: var(--font-display); font-size: clamp(1.4rem, 2.6vw, 2.1rem); font-weight: 600; margin-bottom: 10px; }
.feat-row-desc { color: rgba(255,255,255,0.45); max-width: 560px; line-height: 1.7; }

/* ═══ FEATURES · alternating ═══ */
.feat-alt { display: flex; flex-direction: column; gap: clamp(48px, 8vh, 96px); }
.feat-alt-row { display: grid; grid-template-columns: 1fr 1fr; gap: clamp(28px, 5vw, 56px); align-items: center; }
.feat-alt-rev .feat-alt-visual { order: 2; }
.feat-alt-visual { position: relative; aspect-ratio: 4/3; border-radius: var(--card-radius); display: flex; align-items: center; justify-content: center; overflow: hidden; }
.feat-alt-num { font-family: var(--font-display); font-size: clamp(3.5rem, 8vw, 7rem); font-weight: 700; color: rgba(255,255,255,0.10); position: relative; z-index: 2; }
.feat-alt-glow { position: absolute; inset: 0; background: radial-gradient(ellipse at 40% 40%, rgba(var(--accent-rgb),0.14), transparent 70%); }

/* ═══ Menu / services ═══ */
.menu-list { display: flex; flex-direction: column; gap: clamp(28px, 4vh, 44px); }
.menu-row-head { display: flex; align-items: baseline; gap: 12px; }
.menu-title { font-family: var(--font-display); font-size: clamp(1.1rem, 2vw, 1.35rem); font-weight: 600; white-space: nowrap; }
.menu-dots { flex: 1; border-bottom: 1px dotted rgba(255,255,255,0.18); transform: translateY(-4px); min-width: 24px; }
.menu-price { font-family: var(--font-display); font-size: 1.05rem; font-weight: 600; color: var(--accent); white-space: nowrap; }
.menu-desc { margin-top: 8px; font-size: 14px; line-height: 1.7; color: rgba(255,255,255,0.45); max-width: 46ch; }

/* ═══ Gallery (stills from the cinematic footage) ═══ */
.gallery-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; }
.gallery-tile { border-radius: var(--card-radius); overflow: hidden; aspect-ratio: 4/3; background: rgba(255,255,255,0.03); }
.gallery-tile img { width: 100%; height: 100%; object-fit: cover; transition: transform 0.8s var(--ease); }
.gallery-tile:hover img { transform: scale(1.045); }
.gallery-grid .gallery-tile:nth-child(1) { grid-row: span 2; aspect-ratio: auto; }
.gallery-grid .gallery-tile:nth-child(4) { grid-column: span 2; aspect-ratio: 21/9; }
.gallery-grid-lg .gallery-tile:nth-child(n) { grid-row: auto; grid-column: auto; aspect-ratio: 4/3; }
.gallery-grid-lg .gallery-tile:nth-child(5n+1) { grid-column: span 2; aspect-ratio: 21/10; }

/* ═══ Team ═══ */
.team-avatar { width: 64px; height: 64px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-family: var(--font-display); font-size: 1.15rem; font-weight: 600; color: rgba(255,255,255,0.85); background: linear-gradient(135deg, rgba(var(--accent-rgb),0.45), rgba(255,255,255,0.08)); }

/* ═══ Location ═══ */
.loc-row { display: flex; justify-content: space-between; gap: 24px; padding: 14px 0; border-bottom: 1px solid rgba(255,255,255,0.06); }
.loc-row:last-child { border-bottom: none; }
.loc-label { font-size: 11px; letter-spacing: 0.12em; text-transform: uppercase; color: rgba(255,255,255,0.35); padding-top: 3px; white-space: nowrap; }
.loc-value { font-size: 14px; color: rgba(255,255,255,0.75); text-align: right; }

/* ═══ Lead form ═══ */
.lead-hp { position: absolute; left: -9999px; width: 1px; height: 1px; opacity: 0; pointer-events: none; }
.lead-status { font-size: 13px; color: #f0b4a0; }
.lead-thanks { padding: 40px 0; }
.lead-thanks-title { font-family: var(--font-display); font-size: 1.6rem; font-weight: 600; margin-bottom: 10px; }
.lead-thanks-sub { font-size: 14px; color: rgba(255,255,255,0.5); }

/* ═══ Secondary pages (about/menu/pricing/gallery/contact) ═══ */
body.subpage { background: var(--bg); }
.page-hero { min-height: clamp(280px, 42vh, 460px); display: flex; align-items: flex-end; background-size: cover; background-position: center; padding: 120px 24px 56px; }
.page-hero-inner { max-width: 80rem; margin: 0 auto; width: 100%; }
.page-main { max-width: 100%; }

@media (max-width: 768px) {
  .feat-alt-row { grid-template-columns: 1fr; gap: 20px; }
  .feat-alt-rev .feat-alt-visual { order: 0; }
  .hero-fullbleed-row { flex-direction: column; align-items: flex-start; }
  .hero-split-inner { max-width: 100%; }
  .gallery-grid { grid-template-columns: repeat(2, 1fr); }
  .gallery-grid .gallery-tile:nth-child(4) { grid-column: span 2; }
  .loc-row { flex-direction: column; gap: 4px; }
  .loc-value { text-align: left; }
}
`
}

/** Map a preset's layout/palette into the design tokens the CSS consumes. */
function computeTokens(preset: StylePreset) {
  const radius = preset.layout.borderRadius
  const btnRadiusMap: Record<string, string> = { none: '2px', subtle: '8px', rounded: '14px', pill: '9999px' }
  const cardRadiusMap: Record<string, string> = { none: '0px', subtle: '10px', rounded: '18px', pill: '24px' }
  const navRadiusMap: Record<string, string> = { none: '4px', subtle: '14px', rounded: '20px', pill: '9999px' }
  const glassMap: Record<string, { bg: string; blur: string; border: string }> = {
    none: { bg: preset.palette.surface, blur: '0px', border: 'rgba(255,255,255,0.12)' },
    subtle: { bg: 'rgba(255,255,255,0.03)', blur: '12px', border: 'rgba(255,255,255,0.07)' },
    moderate: { bg: 'rgba(255,255,255,0.05)', blur: '20px', border: 'rgba(255,255,255,0.10)' },
    heavy: { bg: 'rgba(255,255,255,0.08)', blur: '34px', border: 'rgba(255,255,255,0.14)' },
  }
  const spacingMap: Record<string, { pad: string; padLg: string }> = {
    tight: { pad: 'clamp(56px, 8vh, 110px)', padLg: 'clamp(80px, 11vh, 150px)' },
    default: { pad: 'clamp(80px, 12vh, 160px)', padLg: 'clamp(120px, 16vh, 220px)' },
    expansive: { pad: 'clamp(110px, 16vh, 220px)', padLg: 'clamp(160px, 22vh, 300px)' },
  }
  const g = glassMap[preset.layout.glassIntensity] || glassMap.subtle
  const sp = spacingMap[preset.layout.sectionSpacing] || spacingMap.default
  // Apex keeps the iconic white pill button; every other preset uses its accent.
  const useAccent = preset.id !== 'apex'
  const btnBg = useAccent ? preset.palette.accent : '#ffffff'
  const btnFg = useAccent ? (luminance(preset.palette.accent) > 0.6 ? '#0a0a0a' : '#ffffff') : '#000000'
  return {
    btnBg, btnFg,
    btnRadius: btnRadiusMap[radius] || '14px',
    cardRadius: cardRadiusMap[radius] || '16px',
    navRadius: navRadiusMap[radius] || '100px',
    glassBg: g.bg, glassBlur: g.blur, glassBorder: g.border,
    pad: sp.pad, padLg: sp.padLg,
  }
}

/** Relative luminance (0–1) for choosing readable text on an accent fill. */
function luminance(hex: string): number {
  const h = hex.replace('#', '')
  const r = parseInt(h.substring(0, 2), 16) / 255
  const g = parseInt(h.substring(2, 4), 16) / 255
  const b = parseInt(h.substring(4, 6), 16) / 255
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function hexToRgb(hex: string): string {
  const h = hex.replace('#', '')
  const r = parseInt(h.substring(0, 2), 16)
  const g = parseInt(h.substring(2, 4), 16)
  const b = parseInt(h.substring(4, 6), 16)
  return `${r},${g},${b}`
}
