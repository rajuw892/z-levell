# Z-Level — The world's best 3D site generation SaaS

> A plan to win on **craft, trust, and cinematic quality** — where Draftly competes on cheap-and-fast.

Last updated: 2026-06 · Owner: raju.raman@ourworldenergy.com

---

## 0. TL;DR — the bet

**Draftly optimizes for cheap & fast** — economy models (Gemini-Flash stills, LTX motion), one-shot "press-Enter-and-hope" generation, and generic copy (their own preset shipped *"Sarah Chen, VP of Product, TechCorp"* — the cheap-copy tell). **Z-Level wins on craft & trust:**

> **The cinematic site studio that shows you the plan, lets you approve every expensive step, and never ships you a broken or generic site.**

Two promises Draftly's architecture can't make:
1. **See it before you pay for it** — an editable plan + keyframe approval before any costly generation.
2. **Never broken, never generic** — a reliable template system + brand-true copy, with curated layout variants instead of a one-shot gamble.

Our generation quality is already at parity (the L'Ombre Dorée run proved it). "Best" comes from the things a **builder feels**: their money isn't wasted, the output is genuinely premium and on-brand, and the product feels like a creative director — not a slot machine.

---

## 1. Positioning vs Draftly

| Dimension | Draftly (cheap & fast) | Z-Level (craft & trust) |
|---|---|---|
| Default models | Gemini-Flash stills, LTX motion | Imagen 4 / Veo cinematic; cheap tier optional |
| Generation | one-shot, no checkpoint | **plan preview + keyframe approval** before spend |
| Copy | generic ("VP of Product, TechCorp") | **brand-true, editorial** (data-driven spec) |
| Site code | unbounded AI-authored HTML (can break) | **template system with guarded layout variants** |
| Export | HTML/Tailwind/JS | **+ full Next.js project**, GitHub, custom domain |
| Iteration | chat | chat + section editor + **version history** |
| Failure cost | you eat a bad one-shot | **refund-on-failure + approve-before-spend** |

**Where we're already ahead:** Next.js export, version history, the approval gate, refund-on-failure, the meta-prompt's creative direction.
**Where we're behind (the work):** model/cost flexibility, frame smoothness, presets gallery, progressive reveal, subscriptions, taste range.

---

## 2. The three pillars

### Pillar 1 — Quality (world-class output)
- **Own cinematic scroll** as the signature: first→last keyframes (intentional establishing-shot → reveal), native-24fps + progressive frames (buttery), depth parallax, Veo 3.1.
- **Range:** a *clean/editorial* mode beside the maximal-cinematic default — cover the whole taste spectrum.
- **Variety without breakage:** an always-valid template system with guarded layout variants inside the scroll contract.
- **Correct, not just pretty:** a quality gate — contrast, reduced-motion, alt-text, SEO — so output is agency-grade *and* accessible.

### Pillar 2 — Classy (premium feel)
- Restraint as a setting: whitespace, tasteful motion, sans + italic-serif typographic contrast.
- **Curated presets gallery** — hand-tuned, instant classy starts, true sub-2-minute path.
- Premium imagery defaults; 2K on higher tiers.
- A calm, confident product UX — the plan-preview + approval flow *feels like a creative director*.

### Pillar 3 — Helpful to the builder
- **See-and-steer-before-you-spend:** editable plan/spec + ✨ enhanced prompt before the ~$0.90 generation.
- **Progressive reveal:** a site in seconds, polished in two minutes — no progress-bar staring.
- **Never waste their money:** approval gates + refund-on-failure + cheap-preview-before-expensive-step + BYO keys.
- **Guidance:** starter prompts, prompt guide, inline suggestions.
- **Confident iteration & ownership:** chat + section editor + version history + Next/static/GitHub/domain + one-click deploy.

---

## 3. Architecture — the model + quality router (the spine)

One router that picks **provider · model · resolution** by plan tier and availability. Your [types](packages/types/src/index.ts) already define `SiteAIModelSchema`, `ImageModelSchema`, `VideoModelSchema` and `ProjectInput.siteModel/imageModel/videoModel` — **the hooks exist and are unwired.** This activates them.

```
                       ┌──────────── plan tier / BYO key ───────────┐
prompt → spec(LLM) ──► │  IMAGE   Seedream/Gemini-Flash → Imagen 4 → Nano-Banana-Pro (2K/4K)   │
                       │  VIDEO   LTX 2.3 Fast (fal) → Veo 3.1 Fast → Veo 3.1 (2K/4K)           │
                       │  SITE    templates + guarded layout variants                            │
                       └──────────────────────────────────────────────────────────────────────┘
                                          │ BYO FAL_KEY / GOOGLE keys → COGS ≈ $0
```

- **Cheap tier:** LTX/Seedream @ 720p/1K → COGS ~$0.30/site → trivially 90%+.
- **Premium tier:** Veo 3.1 first→last + Imagen @ 2K/4K → priced to cover it.
- **BYO keys** (`FAL_KEY`, user Google keys): COGS → ~$0 → margin solved structurally.
- Resolution tiering is itself a cost lever (don't ship 1080p to a free user).

This single piece unlocks **margin + feature-tiering + premium quality** at once.

---

## 4. Pricing & margin model

**Switch from one-time credit packs → monthly subscriptions** (recurring revenue + monthly refresh, like Draftly).

Per-site COGS (premium quality, audio-off Veo): **~$0.89**. With LTX/BYO on volume: **~$0.30**.
90% gross margin ⟹ retail = 10 × COGS ⟹ **~$9/site** (Veo) or **~$3/site** (LTX/BYO).

Recommended tiers (hold ≥90% on AI COGS; volume tiers rely on the router's cheaper path):

| Tier | $/mo | ~Sites | Quality | Gated features |
|---|---|---|---|---|
| **Free** | $0 | 1 (watermarked, `*.zlevel.app`) | preset or 1 draft | — |
| **Starter** | $29 | ~3 | Veo 3.1 720–1080p, Imagen | presets, chat edits |
| **Pro** ⭐ | $59 | ~10 | + LTX option, 2K stills | ZIP + Next.js export, GitHub, custom domain, AI section edits |
| **Studio** | $199 | ~35 | + layout variants, 2K/4K, first→last | BYO keys, cloud save, priority, API |

Margin check: Starter $29/3 = $9.7/site → 91% (Veo). Studio's volume ($199/35 = $5.7/site) only clears 90% via LTX/BYO (~$0.30 COGS → 95%) — **which is exactly why the router (§3) is the keystone.** Watermark-free + commercial use on all paid tiers; payment fees + bandwidth taken off the top (see §7).

Implementation: [credits.ts](apps/web/lib/credits.ts) (already re-weighted to cost), [checkout](apps/web/app/api/billing/checkout/route.ts) + [billing page](apps/web/app/billing/page.tsx) → convert packs to subscription products; add tier → feature-gate map.

---

## 5. Phased roadmap

### Phase 0 — Quick wins (days; mostly upside, partly built)
| Task | Files | Axis |
|---|---|---|
| Veo 3.0 → **3.1 Fast** (1-line; schema already lists it) | `veo-generate.py`, video-gen | quality |
| **Native 24 fps frames** (`fps: 8→24` = 192 real frames, free) | pipeline `runStep3` | quality |
| **First→last keyframes** (use the end frame you already make + discard) | `veo-generate.py` (`lastFrame`), video-gen, image-gen (ref image) | quality |
| Reference-consistent end keyframe (no morph) | image-gen | quality |
| **Subscriptions** repricing | credits/checkout/billing | margin |
| **Starter prompts** on homepage | `app/page.tsx` | helpful |

> **✅ Shipped this session (verified live):** native **24 fps → 192 frames** (was 64; 3× smoother, $0 — frames already existed in the clip), **progressive + adaptive loader** (boots on a coarse ~64-frame layer then streams the rest; mobile/save-data loads a sparser ~32-frame set; never blanks via nearest-ready — both static `generate-js.ts` and Next.js `scene-builder`), and **5 starter prompts** on the homepage. Render quality unchanged (sharp 1080p WebP). Initial load ≈ coarse only (~7.7 MB desktop / ~3.7 MB mobile) vs 23 MB streamed in the background.
> **Still in P0 (need a decision):** Veo 3.0→3.1 + first→last keyframes (needs a ~$2 validation gen), subscriptions repricing (needs Dodo product config).

### Phase 1 — The spine (the keystone)
- **Model + quality router** wiring `siteModel/imageModel/videoModel`.
- **fal.ai provider** (Seedream stills, LTX 2.3 Fast motion) + **BYO `FAL_KEY`**.
- **Tiered resolution** (image 1K/2K/4K, video 720p/1080p/2K) by plan.
- **Adaptive frame quality** (mobile 720p / desktop 1080p) + **progressive frame loading** (coarse-first stream).

### Phase 2 — Builder-helpful (trust + cost)
- **Plan preview** — surface the editable spec (brand/headline/sections/palette/prompts) before keyframes; you already generate it.
- **✨ Prompt enhancer** on the homepage (inline, editable).
- **Progressive reveal** — render the keyframe-hero site in ~60s, hot-swap the scroll canvas when frames finish.

### Phase 3 — Product surface (classy + reach)
- **Presets gallery** — 20–50 curated, click-to-edit finished sites (instant, ~0 COGS path).
- **Clean/editorial mode** — lower overlay intensity, solid-bg sections, media tiles, typographic contrast.
- **One-click deploy** — `vercel.json`/`netlify.toml` in export + deploy buttons.
- Aspect-ratio options (16:9 / 9:16 / 1:1).

### Phase 4 — Quality ceiling
- **Curated layout variants** (premium) — reusable sections that stay inside the scroll contract.
- **Quality gate** — contrast / reduced-motion / alt-text / SEO checks before publish.
- Multi-page sites; video `extend` for >8s.

---

## 6. Assets we already have (build on these)
- Proven cinematic generation (Imagen 4 + Veo 3 — now fixed).
- Strong meta-prompt creative director + data-driven section content (stats/testimonials/pricing).
- Human-in-the-loop keyframe approval; refund-on-failure; durable job queue.
- Lovable-style chat editor + visual section editor + **version history/revert**.
- Static + **Next.js** export; GitHub push; subdomain + custom-domain publishing.
- Latent model-selection schema (`SiteAIModelSchema` etc.) ready to wire.
- WebP frames + CDN cache headers (egress tuned).

## 7. Success metrics
- **Time-to-first-paint** < 60s (progressive reveal); time-to-finished < 2 min.
- **Wasted-generation rate** (gens abandoned/regenerated) ↓ via plan-preview.
- **Gross margin ≥ 90%** on AI COGS per tier (net of ~5% payment fees + bandwidth).
- **Output quality:** zero broken builds; WCAG AA contrast pass; LCP < 1.5s.
- Free→paid conversion; sites published; retention (subscriptions).

## 8. Open decisions / risks
- **Expired `GOOGLE_API_KEY`** — rotate (Gemini fallback tier is down).
- Subscription billing migration in Dodo + Supabase (schema for plan/tier, feature gates).
- Layout variants must stay inside the scroll contract to preserve the engine.
- Frame payload at 192×1080p needs progressive/adaptive loading shipped *with* the count bump.
- BYO-key UX + secure storage of user provider keys.

---

### Build order, one line
**P0 (quick wins) → P1 (router/BYO/subs) → P2 (plan-preview/progressive) → P3 (presets/clean-mode/deploy) → P4 (layout variants/quality gate).**
P0–P2 make us the most *trustworthy & helpful* builder; P3–P4 make us the most *complete & classy*. Trust wins builders, and it's cheaper to ship than chasing every feature.
