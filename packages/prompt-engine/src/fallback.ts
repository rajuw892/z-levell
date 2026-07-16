import type { ProjectInput, ProjectSpec, SectionSpec } from '@zlevel/types'

export function generateFallbackSpec(input: ProjectInput): ProjectSpec {
  const brandName = input.brandName || extractBrandName(input.prompt)
  const industry = input.industry || inferIndustry(input.prompt)
  const goal = input.websiteGoal || inferGoal(input.prompt)
  const mood = inferMood(input.prompt, industry)

  return {
    enhancedImagePrompt: buildCinematicStartPrompt(input.prompt, industry, mood),
    enhancedImagePromptEnd: buildCinematicEndPrompt(input.prompt, industry, mood),
    enhancedVideoPrompt: buildCinematicVideoPrompt(input.prompt, industry, mood),
    brandName,
    tagline: generateTagline(brandName, industry),
    headline: generateHeadline(brandName),
    subheadline: generateSubheadline(industry, mood),
    sections: getSectionsForGoal(goal, brandName),
    colorPalette: ['#000000', '#0a0a0a', '#ffffff', '#d4a853', '#e31e24'],
    typography: {
      displayFont: 'Instrument Serif',
      bodyFont: 'DM Sans',
      monoFont: 'JetBrains Mono',
      displayWeight: 400,
      scale: 'generous',
    },
    websiteGoal: goal,
    ctaText: generateCTA(goal),
    ctaSubtext: 'No commitment required.',
  }
}

/* ═══ Cinematic Image Prompts ═══ */

function buildCinematicStartPrompt(userPrompt: string, industry: string, mood: string): string {
  const environments: Record<string, string> = {
    automotive: 'vast empty industrial warehouse with raw concrete floors, steel girders overhead, single overhead 20K HMI light creating a pool of illumination with shadows falling to pure black',
    technology: 'minimalist dark studio space with black infinity cove, soft diffused overhead panel lights creating gentle gradient from center to edges, faint blue ambient LED strips along the base',
    fashion: 'grand empty atelier with tall arched windows, late afternoon golden hour light streaming in at 30-degree angle, casting long warm shadows across white marble floor, dust motes floating in the light beams',
    architecture: 'vast white gallery space with soaring 12-meter ceilings, single skylight creating a perfect column of natural light in the center, rest of the space in soft shadow',
    finance: 'sleek dark boardroom environment with floor-to-ceiling windows overlooking a city at night, cool blue ambient light from screens, warm accent lighting on surfaces',
    health: 'serene Japanese-inspired interior with shoji screens, soft diffused natural light filtering through translucent panels, minimal furniture, a single object illuminated on a wooden platform',
    food: 'moody kitchen counter in a dimly lit restaurant, warm tungsten pendant light hanging low creating a tight pool of warm light, dark oak surface with beautiful grain texture, steam rising',
    default: 'minimalist dark studio with black background, single controlled studio light with 4-foot softbox positioned at 45 degrees creating dramatic dimensional lighting with soft shadow falloff',
  }

  const env = environments[industry] || environments.default

  return `Wide establishing shot of a ${mood} scene: ${env}. The subject inspired by "${userPrompt}" is positioned in the center-left third of frame. Shot on ARRI Alexa Mini with Zeiss Master Prime 35mm lens at f/2.8, camera at chest height, 16:9 aspect ratio. Fine atmospheric haze visible in the light beams. 8K photorealistic render, extremely detailed textures, no text, no logos, no UI elements, no people unless specified`
}

function buildCinematicEndPrompt(userPrompt: string, industry: string, mood: string): string {
  const details: Record<string, string> = {
    automotive: 'the front quarter panel showing metallic paint micro-flake catching a single LED strip light, reflections of industrial environment in the clearcoat, subtle heat distortion above the hood',
    technology: 'the product surface showing material quality — brushed aluminum texture, precision-machined chamfered edges catching light, a single indicator LED glowing softly',
    fashion: 'rich fabric texture — individual thread weave visible, golden hour light raking across the surface at a low angle, creating depth in the material, shallow depth of field dissolving into warm bokeh',
    architecture: 'the intersection of materials — concrete meeting glass meeting steel, a single reflection of the sky in a window, precise geometric shadows from structural elements',
    finance: 'a sleek interface detail on a glass surface, soft reflections, the blue glow of data on screen reflecting on polished dark wood, precise typography visible',
    health: 'natural material close-up — organic texture, soft morning light wrapping around curves, a dewdrop or water detail catching and refracting light into a small rainbow',
    food: 'the dish or ingredient in extreme detail — texture of a crust, steam rising through warm light, condensation on a glass, a drip of sauce frozen in motion, rich color saturation',
    default: 'the product in extreme macro detail showing material quality and craftsmanship, a single rim light creating a bright edge separation from the dark background, shallow depth of field at f/1.4',
  }

  const detail = details[industry] || details.default

  return `Extreme close-up revealing ${detail}. Shot on 100mm macro lens at f/2.0, camera has moved 60 degrees right and 20 degrees lower from the starting position. The lighting has shifted warmer — adding a secondary warm backlight creating rim separation. The atmosphere is more intense — more visible haze and particle matter. The mood shifts from contemplative to dramatic. 8K photorealistic, extraordinary detail, no text, no logos, no UI`
}

function buildCinematicVideoPrompt(userPrompt: string, industry: string, mood: string): string {
  const movements: Record<string, string> = {
    automotive: 'Slow steady tracking shot starting wide at 35mm, camera at bumper height on a dolly, pushing forward at 0.3m/s toward the vehicle. At 3 seconds, begin a gentle 20-degree arc right. The overhead light intensifies gradually. At 5 seconds, focal length begins to rack from 35mm to 85mm equivalent, narrowing on the front quarter. Dust particles drift through the light. Color temperature shifts from 5600K cool to 3200K warm tungsten.',
    technology: 'Ultra-smooth dolly push through the dark studio, starting wide and slowly closing in. Camera descends slightly from eye level to 30 degrees. At the midpoint, a secondary light source fades in from the right creating new dimensional shadows. The movement is meditation-slow — barely perceptible but constantly progressing. Final 2 seconds: the focus subtly racks to the product detail.',
    fashion: 'Elegant crane shot starting slightly above, slowly descending and pushing in. Golden hour light shifts angle as if time is passing. At 4 seconds, the camera passes through a curtain of light, momentarily flaring before revealing the subject in warmer, more intimate proximity. The whole movement feels like a breath — organic, not mechanical.',
    default: 'Smooth dolly push from wide establishing to medium close-up over 8 seconds. Camera at chest height, moving forward at walking pace. Single overhead light intensifies as camera approaches. At midpoint, begin subtle 15-degree arc. Atmospheric haze thickens slightly. Color temperature warms from cool to tungsten. End on a contemplative medium shot with shallow depth of field.',
  }

  return movements[industry] || movements.default
}

/* ═══ Copy Generation ═══ */

function generateHeadline(brandName: string): string {
  // If brand name is short and punchy, use it alone
  if (brandName.split(' ').length <= 2 && brandName.length <= 12) return brandName
  return brandName.split(' ')[0]
}

function generateTagline(brandName: string, industry: string): string {
  const taglines: Record<string, string[]> = {
    automotive: ['Built to move you.', 'Drive the silence.', 'Power, redefined.'],
    technology: ['Less. But better.', 'Built for builders.', 'Think in systems.'],
    fashion: ['Wear the moment.', 'Less is luxury.', 'Crafted, not made.'],
    architecture: ['Space, considered.', 'Form follows feeling.', 'Built to last.'],
    finance: ['Money, simplified.', 'Grow quietly.', 'Wealth, not noise.'],
    health: ['Feel the difference.', 'Nature knows.', 'Pure by design.'],
    food: ['Taste, elevated.', 'Every sip matters.', 'Savor the craft.'],
    default: ['Made different.', 'Quality speaks.', 'The details matter.'],
  }
  const options = taglines[industry] || taglines.default
  return options[Math.floor(Math.random() * options.length)]
}

function generateSubheadline(industry: string, mood: string): string {
  const subs: Record<string, string> = {
    automotive: 'The drive that changes what you expect from a machine.',
    technology: 'One tool to replace the ten you forgot to cancel.',
    fashion: 'Every piece tells the story of the hands that made it.',
    architecture: 'Spaces that make you stop, look, and stay.',
    finance: 'Your money working as hard as you did to earn it.',
    health: 'What your body has been asking for all along.',
    food: 'A single taste and you understand the obsession.',
    default: 'We made the thing you didn\u2019t know you were waiting for.',
  }
  return subs[industry] || subs.default
}

function generateCTA(goal: string): string {
  const ctas: Record<string, string> = {
    launch: 'Reserve yours',
    portfolio: 'See the work',
    ecommerce: 'Shop now',
    saas: 'Start free',
    agency: 'Start a project',
    'product-reveal': 'Pre-order',
    restaurant: 'Reserve a table',
    'local-business': 'Book now',
  }
  return ctas[goal] || 'Get started'
}

/* ═══ Sections by Goal ═══ */

function getSectionsForGoal(goal: string, brand: string): SectionSpec[] {
  const b = { scrollStart: 0, scrollEnd: 0, frameIndex: 0 }

  const GOALS: Record<string, SectionSpec[]> = {
    saas: [
      { ...b, id: 'hero', type: 'hero', headline: '', subtext: '', scrollStart: 0, scrollEnd: 0.12, frameIndex: 0 },
      { ...b, id: 'logos', type: 'logos-marquee', headline: 'Trusted by', subtext: '', scrollStart: 0.12, scrollEnd: 0.17, frameIndex: 5 },
      { ...b, id: 'features', type: 'features', headline: 'Everything you need', subtext: 'Nothing you don\u2019t.',
        items: [
          { title: 'Lightning fast', description: 'Sub-second responses, globally distributed.' },
          { title: 'Enterprise ready', description: 'SOC 2, SSO, and audit logs from day one.' },
          { title: 'Developer first', description: 'APIs, SDKs, and webhooks. Build anything.' },
        ],
        scrollStart: 0.17, scrollEnd: 0.38, frameIndex: 8 },
      { ...b, id: 'stats', type: 'stats-counter', headline: '', subtext: '', scrollStart: 0.38, scrollEnd: 0.48, frameIndex: 16 },
      { ...b, id: 'testimonials', type: 'testimonials-single', headline: '', subtext: '', scrollStart: 0.48, scrollEnd: 0.6, frameIndex: 22 },
      { ...b, id: 'pricing', type: 'pricing', headline: 'Simple pricing', subtext: 'No surprises.', scrollStart: 0.6, scrollEnd: 0.78, frameIndex: 28 },
      { ...b, id: 'cta', type: 'cta', headline: 'Ready?', subtext: 'Start building in minutes, not months.', scrollStart: 0.78, scrollEnd: 0.9, frameIndex: 38 },
      { ...b, id: 'contact', type: 'contact', headline: 'Talk to us', subtext: 'We reply within 4 hours.', scrollStart: 0.9, scrollEnd: 1.0, frameIndex: 48 },
    ],
    launch: [
      { ...b, id: 'hero', type: 'hero', headline: '', subtext: '', scrollStart: 0, scrollEnd: 0.2, frameIndex: 0 },
      { ...b, id: 'features', type: 'features', headline: 'What makes it different', subtext: 'The details others skip.',
        items: [
          { title: 'Precision built', description: 'Every tolerance measured twice, cut once.' },
          { title: 'Obsessively tested', description: '10,000 hours of real-world validation.' },
          { title: 'Beautifully finished', description: 'Because what you touch should feel considered.' },
        ],
        scrollStart: 0.2, scrollEnd: 0.42, frameIndex: 8 },
      { ...b, id: 'showcase', type: 'showcase', headline: 'See it', subtext: 'Every angle, every detail.', scrollStart: 0.42, scrollEnd: 0.58, frameIndex: 18 },
      { ...b, id: 'stats', type: 'stats-counter', headline: '', subtext: '', scrollStart: 0.58, scrollEnd: 0.68, frameIndex: 28 },
      { ...b, id: 'cta', type: 'cta', headline: 'Your move.', subtext: 'Limited first run. Once they\u2019re gone, they\u2019re gone.', scrollStart: 0.68, scrollEnd: 0.85, frameIndex: 36 },
      { ...b, id: 'contact', type: 'contact', headline: 'Get in touch', subtext: 'Questions? We\u2019re here.', scrollStart: 0.85, scrollEnd: 1.0, frameIndex: 48 },
    ],
    'product-reveal': [
      { ...b, id: 'hero', type: 'hero', headline: '', subtext: '', scrollStart: 0, scrollEnd: 0.25, frameIndex: 0 },
      { ...b, id: 'showcase', type: 'showcase', headline: 'The product', subtext: 'Years in the making. Seconds to understand.', scrollStart: 0.25, scrollEnd: 0.42, frameIndex: 10 },
      { ...b, id: 'features', type: 'features', headline: 'Under the surface', subtext: 'What you can\u2019t see matters most.',
        items: [
          { title: 'Engineered', description: 'Not assembled. Engineered from first principles.' },
          { title: 'Enduring', description: 'Built to outlast trends and planned obsolescence.' },
          { title: 'Honest', description: 'No hidden costs. No fine print. No asterisks.' },
        ],
        scrollStart: 0.42, scrollEnd: 0.62, frameIndex: 20 },
      { ...b, id: 'stats', type: 'stats-counter', headline: '', subtext: '', scrollStart: 0.62, scrollEnd: 0.72, frameIndex: 32 },
      { ...b, id: 'cta', type: 'cta', headline: 'Claim yours.', subtext: 'First batch ships in 6 weeks.', scrollStart: 0.72, scrollEnd: 0.88, frameIndex: 40 },
      { ...b, id: 'contact', type: 'contact', headline: 'Notify me', subtext: 'Be first to know.', scrollStart: 0.88, scrollEnd: 1.0, frameIndex: 52 },
    ],
    agency: [
      { ...b, id: 'hero', type: 'hero', headline: '', subtext: '', scrollStart: 0, scrollEnd: 0.15, frameIndex: 0 },
      { ...b, id: 'logos', type: 'logos-marquee', headline: '', subtext: '', scrollStart: 0.15, scrollEnd: 0.2, frameIndex: 6 },
      { ...b, id: 'showcase', type: 'showcase', headline: 'The work', subtext: 'Selected projects.', scrollStart: 0.2, scrollEnd: 0.4, frameIndex: 10 },
      { ...b, id: 'features', type: 'features', headline: 'How we work', subtext: 'Three things. Done exceptionally.',
        items: [
          { title: 'Strategy', description: 'Positioning that gives you an unfair advantage.' },
          { title: 'Design', description: 'Interfaces people screenshot and share.' },
          { title: 'Engineering', description: 'Code that\u2019s as clean as the design.' },
        ],
        scrollStart: 0.4, scrollEnd: 0.6, frameIndex: 20 },
      { ...b, id: 'testimonials', type: 'testimonials-single', headline: '', subtext: '', scrollStart: 0.6, scrollEnd: 0.72, frameIndex: 30 },
      { ...b, id: 'cta', type: 'cta', headline: 'Let\u2019s talk.', subtext: 'Every great project starts with a conversation.', scrollStart: 0.72, scrollEnd: 0.88, frameIndex: 38 },
      { ...b, id: 'contact', type: 'contact', headline: 'Start a project', subtext: 'We respond within 24 hours.', scrollStart: 0.88, scrollEnd: 1.0, frameIndex: 48 },
    ],
    portfolio: [
      { ...b, id: 'hero', type: 'hero', headline: '', subtext: '', scrollStart: 0, scrollEnd: 0.2, frameIndex: 0 },
      { ...b, id: 'gallery', type: 'gallery', headline: 'Selected work', subtext: '', scrollStart: 0.2, scrollEnd: 0.45, frameIndex: 8 },
      { ...b, id: 'features', type: 'features', headline: 'What I do', subtext: 'Three disciplines. One vision.',
        items: [
          { title: 'Design', description: 'Visual systems that scale beautifully.' },
          { title: 'Code', description: 'Performance-first, pixel-perfect builds.' },
          { title: 'Direction', description: 'From concept to launch, I own the details.' },
        ],
        scrollStart: 0.45, scrollEnd: 0.65, frameIndex: 20 },
      { ...b, id: 'testimonials', type: 'testimonials-single', headline: '', subtext: '', scrollStart: 0.65, scrollEnd: 0.8, frameIndex: 32 },
      { ...b, id: 'contact', type: 'contact', headline: 'Say hello', subtext: 'Always open to the right project.', scrollStart: 0.8, scrollEnd: 1.0, frameIndex: 42 },
    ],
    ecommerce: [
      { ...b, id: 'hero', type: 'hero', headline: '', subtext: '', scrollStart: 0, scrollEnd: 0.2, frameIndex: 0 },
      { ...b, id: 'features', type: 'features', headline: 'Why this', subtext: 'Because you can feel the difference.',
        items: [
          { title: 'Handcrafted', description: 'Made by people who care more than they should.' },
          { title: 'Sustainable', description: 'Materials that don\u2019t cost the earth.' },
          { title: 'Guaranteed', description: 'If it\u2019s not right, we make it right.' },
        ],
        scrollStart: 0.2, scrollEnd: 0.4, frameIndex: 8 },
      { ...b, id: 'showcase', type: 'showcase', headline: 'The collection', subtext: 'Our finest.', scrollStart: 0.4, scrollEnd: 0.55, frameIndex: 18 },
      { ...b, id: 'testimonials', type: 'testimonials-single', headline: '', subtext: '', scrollStart: 0.55, scrollEnd: 0.68, frameIndex: 26 },
      { ...b, id: 'cta', type: 'cta', headline: 'Shop now', subtext: 'Free shipping. Free returns. Always.', scrollStart: 0.68, scrollEnd: 0.85, frameIndex: 34 },
      { ...b, id: 'contact', type: 'contact', headline: 'Questions?', subtext: 'We\u2019re actual humans. Ask us anything.', scrollStart: 0.85, scrollEnd: 1.0, frameIndex: 44 },
    ],
    restaurant: [
      { ...b, id: 'hero', type: 'hero', headline: '', subtext: '', scrollStart: 0, scrollEnd: 0.15, frameIndex: 0 },
      { ...b, id: 'menu', type: 'menu', headline: 'The menu', subtext: 'Small. Seasonal. Uncompromising.',
        items: [
          { title: 'Charred octopus', description: 'Smoked paprika, confit potato, lemon aioli.', price: '$24' },
          { title: 'Dry-aged ribeye', description: '45 days, bone marrow butter, charcoal salt.', price: '$58' },
          { title: 'Burnt basque cheesecake', description: 'Caramelized top, raw center, olive oil.', price: '$14' },
        ],
        scrollStart: 0.15, scrollEnd: 0.4, frameIndex: 10 },
      { ...b, id: 'features', type: 'features', headline: 'The philosophy', subtext: 'Three rules the kitchen lives by.',
        items: [
          { title: 'Fire first', description: 'Everything touches the open flame before your plate.' },
          { title: 'Morning market', description: 'The menu changes with what the market gives us.' },
          { title: 'No shortcuts', description: 'Stocks from bones, bread from starter, always.' },
        ],
        scrollStart: 0.4, scrollEnd: 0.58, frameIndex: 24 },
      { ...b, id: 'gallery', type: 'gallery', headline: 'The room', subtext: '', scrollStart: 0.58, scrollEnd: 0.7, frameIndex: 32 },
      { ...b, id: 'testimonials', type: 'testimonials-single', headline: '', subtext: '',
        testimonials: [{ quote: 'The kind of meal you measure other meals against for years.', name: 'Amara Chen', title: 'Food critic' }],
        scrollStart: 0.7, scrollEnd: 0.8, frameIndex: 38 },
      { ...b, id: 'location', type: 'location', headline: 'Find us', subtext: '',
        items: [
          { title: 'Address', description: '14 Rue des Artisans, Old Town' },
          { title: 'Hours', description: 'Tue–Sun · 17:00–23:00' },
          { title: 'Reservations', description: 'Walk-ins at the bar, bookings for the room' },
        ],
        scrollStart: 0.8, scrollEnd: 0.9, frameIndex: 44 },
      { ...b, id: 'contact', type: 'contact', headline: 'Reserve a table', subtext: 'Evenings fill fast — book ahead.', scrollStart: 0.9, scrollEnd: 1.0, frameIndex: 50 },
    ],
    'local-business': [
      { ...b, id: 'hero', type: 'hero', headline: '', subtext: '', scrollStart: 0, scrollEnd: 0.15, frameIndex: 0 },
      { ...b, id: 'menu', type: 'menu', headline: 'Services', subtext: 'Straightforward work at straightforward prices.',
        items: [
          { title: 'Signature session', description: 'The full treatment, tailored to you.', price: 'from $80' },
          { title: 'Express visit', description: 'In and out in thirty minutes.', price: '$45' },
          { title: 'Monthly membership', description: 'Priority booking and member pricing.', price: '$120/mo' },
        ],
        scrollStart: 0.15, scrollEnd: 0.38, frameIndex: 10 },
      { ...b, id: 'team', type: 'team', headline: 'The people', subtext: 'Small team, deep craft.',
        items: [
          { title: 'Jordan Reyes', description: 'Founder · 15 years in the chair' },
          { title: 'Sam Okafor', description: 'Senior specialist' },
        ],
        scrollStart: 0.38, scrollEnd: 0.52, frameIndex: 22 },
      { ...b, id: 'testimonials', type: 'testimonials-single', headline: '', subtext: '',
        testimonials: [{ quote: 'Booked once on a whim. Been coming back for three years.', name: 'Priya Nair', title: 'Regular since 2023' }],
        scrollStart: 0.52, scrollEnd: 0.64, frameIndex: 30 },
      { ...b, id: 'location', type: 'location', headline: 'Visit us', subtext: '',
        items: [
          { title: 'Address', description: '229 Market Street' },
          { title: 'Hours', description: 'Mon–Sat · 9:00–19:00' },
          { title: 'Phone', description: '(555) 014-2288' },
        ],
        scrollStart: 0.64, scrollEnd: 0.78, frameIndex: 38 },
      { ...b, id: 'cta', type: 'cta', headline: 'Book now', subtext: 'Same-week appointments usually available.', scrollStart: 0.78, scrollEnd: 0.9, frameIndex: 44 },
      { ...b, id: 'contact', type: 'contact', headline: 'Get in touch', subtext: 'Questions before you book? Ask away.', scrollStart: 0.9, scrollEnd: 1.0, frameIndex: 50 },
    ],
  }

  return GOALS[goal] || GOALS['launch']
}

/* ═══ Inference ═══ */

function extractBrandName(prompt: string): string {
  // Try to find quoted text or capitalized phrases
  const quoted = prompt.match(/["']([^"']+)["']/)
  if (quoted) return quoted[1]

  const words = prompt.split(/\s+/).filter(w => w.length > 2)
  const capitalized = words.filter(w => /^[A-Z]/.test(w) && !/^(A|An|The|For|And|But|Or|In|On|At|To|Is|My|We|I)$/.test(w))
  if (capitalized.length >= 1) return capitalized.slice(0, 2).join(' ')

  // Use the first meaningful noun
  const nouns = words.filter(w => !['want', 'need', 'make', 'build', 'create', 'landing', 'page', 'website', 'site', 'for', 'with', 'and', 'the', 'that'].includes(w.toLowerCase()))
  if (nouns.length > 0) return nouns[0].charAt(0).toUpperCase() + nouns[0].slice(1)

  return 'Studio'
}

function inferIndustry(prompt: string): string {
  const lower = prompt.toLowerCase()
  // Product-defining industries (perfume, food…) are checked BEFORE the
  // generic ones, and every keyword matches on WORD BOUNDARIES — plain
  // substring matching once classified a perfume house as automotive because
  // 'ev' matched inside "product-reveal", so its Veo clip morphed the flacon
  // into a sports car.
  const map: [string, string[]][] = [
    ['fashion', ['fashion', 'clothing', 'apparel', 'wear', 'style', 'couture', 'luxury', 'perfume', 'fragrance', 'flacon', 'scent', 'watch', 'jewelry']],
    ['food', ['food', 'coffee', 'restaurant', 'cafe', 'drink', 'beverage', 'wine', 'chef', 'kitchen', 'bakery']],
    ['automotive', ['car', 'cars', 'vehicle', 'electric', 'ev', 'motor', 'drive', 'automotive', 'tesla', 'truck', 'hypercar', 'supercar']],
    ['architecture', ['architecture', 'building', 'interior', 'space', 'home', 'real estate', 'property']],
    ['finance', ['finance', 'fintech', 'crypto', 'bank', 'invest', 'trading', 'money', 'payment']],
    ['health', ['health', 'wellness', 'fitness', 'medical', 'pharma', 'yoga', 'supplement', 'organic']],
    ['technology', ['ai', 'tech', 'software', 'app', 'saas', 'platform', 'startup', 'digital', 'api', 'data', 'cloud']],
  ]
  const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  for (const [name, keywords] of map) {
    if (keywords.some(k => new RegExp(`\\b${escape(k)}\\b`).test(lower))) return name
  }
  return 'technology'
}

function inferGoal(prompt: string): string {
  const lower = prompt.toLowerCase()
  if (/restaurant|cafe|café|bistro|bar\b|bakery|pizzeria|diner|eatery|food truck|menu/.test(lower)) return 'restaurant'
  if (/salon|spa|gym|studio class|clinic|dentist|barber|yoga|tattoo|photograph(er|y) service|repair|plumb|landscap/.test(lower)) return 'local-business'
  if (/portfolio|showcase|work/.test(lower)) return 'portfolio'
  if (/agency|studio|firm/.test(lower)) return 'agency'
  if (/shop|store|ecommerce|buy|sell/.test(lower)) return 'ecommerce'
  if (/saas|platform|app|tool|dashboard/.test(lower)) return 'saas'
  if (/launch|reveal|announce|coming soon|pre-order/.test(lower)) return 'product-reveal'
  return 'launch'
}

function inferMood(prompt: string, industry: string): string {
  const lower = prompt.toLowerCase()
  if (/dark|moody|noir|dramatic|cinematic|industrial/.test(lower)) return 'dark and dramatic'
  if (/minimal|clean|simple|white|light/.test(lower)) return 'clean and minimal'
  if (/luxury|premium|elegant|gold|rich/.test(lower)) return 'luxurious and refined'
  if (/bold|loud|vibrant|energy|power/.test(lower)) return 'bold and powerful'
  if (/organic|natural|warm|earth/.test(lower)) return 'organic and warm'

  const defaults: Record<string, string> = {
    automotive: 'dark and powerful',
    technology: 'clean and sophisticated',
    fashion: 'luxurious and editorial',
    architecture: 'minimal and spatial',
    finance: 'professional and trustworthy',
    health: 'serene and natural',
    food: 'warm and inviting',
  }
  return defaults[industry] || 'cinematic and polished'
}
