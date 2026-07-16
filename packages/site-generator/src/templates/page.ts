import type { ProjectSpec } from '@zlevel/types'

export function generatePage(spec: ProjectSpec): string {
  return `import { SceneEngine } from '@/components/scene/SceneEngine'
import { Nav } from '@/components/Nav'
import { Hero } from '@/components/sections/Hero'
import { Features } from '@/components/sections/Features'
import { Showcase } from '@/components/sections/Showcase'
import { CTA } from '@/components/sections/CTA'
import { Contact } from '@/components/sections/Contact'

export default function Home() {
  return (
    <SceneEngine>
      <Nav />
      <Hero />
      <Features />
      <Showcase />
      <CTA />
      <Contact />
    </SceneEngine>
  )
}
`
}
