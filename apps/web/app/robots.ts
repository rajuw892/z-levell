import type { MetadataRoute } from 'next'

const base = process.env.NEXT_PUBLIC_APP_URL || 'https://zlevel.app'

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      // Authenticated app surfaces + APIs shouldn't be indexed.
      disallow: ['/api/', '/dashboard', '/studio', '/billing', '/auth/'],
    },
    sitemap: `${base}/sitemap.xml`,
  }
}
