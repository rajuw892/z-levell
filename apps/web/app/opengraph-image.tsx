import { ImageResponse } from 'next/og'

// Branded default OG card for the marketing site. Next links this automatically
// as og:image / twitter:image for routes without their own. (Published sites set
// their own per-site og:image at serve time — see app/_sites/[slug]/route.ts.)
export const runtime = 'edge'
export const alt = 'Z-Level — Cinematic AI Website Engine'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          height: '100%',
          width: '100%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#0a0a0c',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 26 }}>
          <div style={{ width: 26, height: 26, borderRadius: 9999, background: '#2e5bff' }} />
          <div style={{ fontSize: 132, fontWeight: 800, color: '#ffffff', letterSpacing: -4 }}>Z-Level</div>
        </div>
        <div style={{ fontSize: 40, color: '#8b8b95', marginTop: 18 }}>
          Cinematic 3D websites from a prompt
        </div>
      </div>
    ),
    { ...size },
  )
}
