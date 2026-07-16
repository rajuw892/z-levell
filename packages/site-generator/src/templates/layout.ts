import type { ProjectSpec, StylePreset } from '@zlevel/types'

export function generateLayout(spec: ProjectSpec, preset: StylePreset): string {
  return `import type { Metadata } from 'next'
import { CursorGlow } from '@/components/ui/CursorGlow'
import './globals.css'

export const metadata: Metadata = {
  title: '${spec.brandName} \u2014 ${spec.tagline}',
  description: '${spec.subheadline}',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <body style={{ fontFamily: "'${preset.typography.bodyFont}', sans-serif" }}>
        <CursorGlow />
        {children}
      </body>
    </html>
  )
}
`
}
