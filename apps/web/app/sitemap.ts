import type { MetadataRoute } from 'next'

const base = process.env.NEXT_PUBLIC_APP_URL || 'https://zlevel.app'

// Public, indexable marketing routes. (Gallery + /templates/[industry] get
// added here in Sprint 4 once they exist.)
export default function sitemap(): MetadataRoute.Sitemap {
  const routes = [
    { path: '', priority: 1.0, changeFrequency: 'weekly' as const },
    { path: '/gallery', priority: 0.8, changeFrequency: 'daily' as const },
    { path: '/privacy', priority: 0.3, changeFrequency: 'yearly' as const },
    { path: '/terms', priority: 0.3, changeFrequency: 'yearly' as const },
  ]
  return routes.map(r => ({
    url: `${base}${r.path || '/'}`,
    changeFrequency: r.changeFrequency,
    priority: r.priority,
  }))
}
