import type { ProjectSpec, StylePreset } from '@zlevel/types'

export function generatePricing(spec: ProjectSpec, preset: StylePreset): string {
  const specPricing = spec.sections.find(s => s.type === 'pricing')?.pricing
  const plans = (specPricing?.length ? specPricing : [
    { name: 'Starter', price: 'Free', period: '', features: ['3 projects', 'Basic templates', 'Community support'], cta: 'Get Started', popular: false },
    { name: 'Pro', price: '$29', period: '/mo', features: ['Unlimited projects', 'All templates', 'Priority support', 'Custom domains'], cta: 'Start Free Trial', popular: true },
    { name: 'Agency', price: '$99', period: '/mo', features: ['Everything in Pro', 'White-label', 'Team seats', 'API access'], cta: 'Contact Sales', popular: false },
  ]).map(p => ({ name: p.name, price: p.price, period: p.period ?? '', desc: '', features: p.features, cta: p.cta, featured: !!p.popular }))
  return `'use client'

import { motion } from 'framer-motion'
import { Section } from '@/components/ui/Section'

const PLANS = ${JSON.stringify(plans)}

const reveal = {
  hidden: { opacity: 0, transform: 'translate3d(0, 40px, -60px) rotateX(10deg)' },
  visible: (i: number) => ({
    opacity: 1,
    transform: 'translate3d(0, 0, 0) rotateX(0deg)',
    transition: { duration: 0.8, delay: i * 0.1, ease: [0.16, 1, 0.3, 1] },
  }),
}

export function Pricing() {
  return (
    <Section className="py-32 md:py-44" id="pricing">
      <div className="max-w-5xl mx-auto px-6" style={{ perspective: '1200px' }}>
        <motion.div
          initial={{ opacity: 0, y: 40 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-80px' }}
          transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
          className="text-center mb-16 md:mb-24"
        >
          <p className="text-[11px] uppercase tracking-[0.3em] mb-5" style={{ color: 'rgba(255,255,255,0.4)' }}>Pricing</p>
          <h2 className="text-gradient mb-4">Simple, transparent pricing</h2>
          <p className="text-[15px]" style={{ color: 'rgba(255,255,255,0.5)' }}>No hidden fees. Cancel anytime.</p>
        </motion.div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {PLANS.map((plan, i) => (
            <motion.div
              key={plan.name}
              custom={i}
              variants={reveal}
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true, margin: '-40px' }}
              className={'glass rounded-3xl p-8 transition-all duration-500 ' + (plan.featured ? 'ring-1 ring-white/20' : '')}
              style={plan.featured ? { background: 'rgba(255,255,255,0.06)' } : {}}
            >
              {plan.featured && (
                <span className="inline-block text-[9px] uppercase tracking-widest font-semibold px-3 py-1 rounded-full mb-6"
                  style={{ backgroundColor: '${preset.palette.accent}', color: '#000' }}>
                  Most Popular
                </span>
              )}
              <h3 className="text-lg font-semibold mb-1" style={{ fontFamily: 'var(--font-display)' }}>{plan.name}</h3>
              {plan.desc && <p className="text-xs mb-6" style={{ color: 'rgba(255,255,255,0.4)' }}>{plan.desc}</p>}
              <div className="flex items-baseline gap-1 mb-8">
                <span className="text-4xl font-bold" style={{ fontFamily: 'var(--font-display)' }}>{plan.price}</span>
                {plan.period && <span className="text-sm" style={{ color: 'rgba(255,255,255,0.4)' }}>{plan.period}</span>}
              </div>
              <ul className="space-y-3 mb-8">
                {plan.features.map(f => (
                  <li key={f} className="flex items-center gap-2.5 text-[13px]" style={{ color: 'rgba(255,255,255,0.7)' }}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M20 6L9 17l-5-5"/></svg>
                    {f}
                  </li>
                ))}
              </ul>
              <button
                className="w-full py-3 rounded-xl text-[13px] font-semibold transition-all duration-300 hover:-translate-y-0.5"
                style={plan.featured
                  ? { backgroundColor: '#fff', color: '#000' }
                  : { backgroundColor: 'rgba(255,255,255,0.06)', color: '#fff', border: '1px solid rgba(255,255,255,0.1)' }
                }
              >
                {plan.cta}
              </button>
            </motion.div>
          ))}
        </div>
      </div>
    </Section>
  )
}
`
}
