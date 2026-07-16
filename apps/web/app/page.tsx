'use client'

import { useState, useRef, useCallback, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { SUBSCRIPTION_PLANS } from '@/lib/pricing'


// Curated starter prompts — specific + cinematic so the first result lands well.
const STARTER_PROMPTS: { label: string; prompt: string }[] = [
  { label: 'Luxury perfume', prompt: 'A luxury niche perfume house — a sculptural glass flacon of deep amber-gold fragrance on black stone, nocturnal and expensive. A cinematic product-reveal site like a Tom Ford film.' },
  { label: 'AI SaaS', prompt: 'A modern SaaS landing page for an AI analytics platform. Dark theme, gradient hero, feature grid, a stats band, pricing with three tiers, and a customer testimonial.' },
  { label: 'Studio portfolio', prompt: 'A minimal portfolio for a motion-design studio — full-bleed showreel, selected work in a bento grid, lots of whitespace, editorial typography.' },
  { label: 'Electric hypercar', prompt: 'A cinematic product reveal for an electric hypercar inside a vast concrete warehouse — dramatic single-source lighting, slow dolly push, specs, and a reserve CTA.' },
  { label: 'Single-origin coffee', prompt: 'A DTC landing page for single-origin coffee — warm golden-hour macro of the beans, the origin story, tasting notes, and a shop-now CTA.' },
]

export default function HomePage() {
  const router = useRouter()
  const [prompt, setPrompt] = useState('')
  const [loading, setLoading] = useState(false)
  const [productImg, setProductImg] = useState<{ p: string; b: string; m: string } | null>(null)
  const [inspImg, setInspImg] = useState<{ p: string; b: string; m: string } | null>(null)
  const [sliderPos, setSliderPos] = useState(50)
  const sliderRef = useRef<HTMLDivElement>(null)
  const dragging = useRef(false)

  const handleSliderMove = useCallback((clientX: number) => {
    if (!sliderRef.current) return
    const rect = sliderRef.current.getBoundingClientRect()
    const x = Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100))
    setSliderPos(x)
  }, [])

  useEffect(() => {
    const onMove = (e: MouseEvent | TouchEvent) => {
      if (!dragging.current) return
      const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX
      handleSliderMove(clientX)
    }
    const onUp = () => { dragging.current = false }
    window.addEventListener('mousemove', onMove)
    window.addEventListener('touchmove', onMove)
    window.addEventListener('mouseup', onUp)
    window.addEventListener('touchend', onUp)
    return () => {
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('touchmove', onMove)
      window.removeEventListener('mouseup', onUp)
      window.removeEventListener('touchend', onUp)
    }
  }, [handleSliderMove])

  const upload = (e: React.ChangeEvent<HTMLInputElement>, s: typeof setProductImg) => {
    const f = e.target.files?.[0]; if (!f) return
    const r = new FileReader(); r.onload = () => {
      const d = r.result as string; const [h, b] = d.split(',')
      s({ p: d, b, m: h.match(/:(.*?);/)?.[1] || 'image/jpeg' })
    }; r.readAsDataURL(f)
  }

  const go = async () => {
    if (!prompt.trim() || loading) return; setLoading(true)
    try {
      const r = await fetch('/api/generate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
        prompt: prompt.trim(),
        // No manual style picker: the pipeline infers the preset from the
        // brief (inferPreset) or the inspiration screenshot (suggestedPresetId),
        // then overlays the spec's brand colors/fonts (applySpecBranding).
        productImageBase64: productImg?.b,
        productImageMimeType: productImg?.m,
        inspirationImageBase64: inspImg?.b,
        inspirationImageMimeType: inspImg?.m,
      }) })
      const d = await r.json()
      if (d.projectId) { router.push(`/studio?p=${d.projectId}`); return }
      if (d.code === 'INSUFFICIENT_CREDITS') { router.push('/billing'); return }
      if (r.status === 401) { router.push('/login'); return }
    } catch (e) { console.error(e) }
    setLoading(false)
  }

  return (
    <div className="selection:bg-tertiary/30 selection:text-tertiary-fixed">

      {/* ═══ NAV — exact copy ═══ */}
      <header className="fixed top-0 w-full z-50 bg-zinc-950/40 backdrop-blur-xl shadow-[0_24px_48px_rgba(0,0,0,0.5)]">
        <nav className="flex justify-between items-center px-8 py-4 max-w-screen-2xl mx-auto">
          <div className="text-2xl font-black tracking-tighter text-zinc-100 font-headline">Z-Level</div>
          <div className="hidden md:flex gap-8 items-center">
            <a className="font-headline tracking-tight font-bold uppercase text-xs text-indigo-300 border-b border-indigo-500/50 pb-1" href="#bento-grid">Product</a>
            <a className="font-headline tracking-tight font-bold uppercase text-xs text-zinc-400 hover:text-zinc-100 transition-colors" href="#how">Use Cases</a>
            <a className="font-headline tracking-tight font-bold uppercase text-xs text-zinc-400 hover:text-zinc-100 transition-colors" href="#pricing">Pricing</a>
          </div>
          <button onClick={() => document.querySelector('input')?.focus()} className="magnetic-btn bg-gradient-to-br from-primary to-primary-container px-6 py-2 rounded text-on-primary font-bold text-sm tracking-tight active:scale-95 transition-all duration-200">Start Building</button>
        </nav>
      </header>

      {/* ═══ HERO ═══ */}
      <section className="relative min-h-screen flex items-center justify-center pt-32 pb-20 overflow-hidden">
        {/* 3D Edge Scene — wireframes + particles + glow */}
        <div className="absolute inset-0 z-0 overflow-hidden">
          <canvas id="hero-scene" className="absolute inset-0 w-full h-full" />
          <script dangerouslySetInnerHTML={{ __html: `(function(){
            var c=document.getElementById('hero-scene');if(!c)return;
            var x=c.getContext('2d'),t=0;
            var particles=[];
            for(var i=0;i<80;i++){
              var side=Math.random()>0.5?1:-1;
              particles.push({
                x:side>0?0.78+Math.random()*0.2:Math.random()*0.22,
                y:Math.random(),
                vy:-0.0002-Math.random()*0.0004,
                size:Math.random()*2+0.5,
                alpha:Math.random()*0.4+0.1,
                pulse:Math.random()*6.28,
                pulseSpeed:0.002+Math.random()*0.003,
                color:side>0?'0,219,233':'184,195,255'
              });
            }
            var shapes=[
              {cx:0.12,cy:0.35,size:80,rot:0,rotSpeed:0.003,type:'cube',color:'184,195,255',alpha:0.06},
              {cx:0.08,cy:0.65,size:50,rot:1,rotSpeed:-0.002,type:'ring',color:'0,219,233',alpha:0.05},
              {cx:0.18,cy:0.5,size:35,rot:2,rotSpeed:0.004,type:'diamond',color:'114,0,244',alpha:0.04},
              {cx:0.88,cy:0.4,size:70,rot:0.5,rotSpeed:-0.003,type:'ring',color:'0,219,233',alpha:0.06},
              {cx:0.92,cy:0.7,size:55,rot:1.5,rotSpeed:0.002,type:'cube',color:'46,91,255',alpha:0.05},
              {cx:0.82,cy:0.25,size:40,rot:3,rotSpeed:-0.004,type:'diamond',color:'184,195,255',alpha:0.04},
            ];
            function drawCube(cx,cy,sz,rot,alpha,color){
              var cos=Math.cos(rot),sin=Math.sin(rot),s=sz*0.5;
              var pts=[[-s,-s],[s,-s],[s,s],[-s,s]];
              var back=[[-s*0.6,-s*0.6],[s*0.6,-s*0.6],[s*0.6,s*0.6],[-s*0.6,s*0.6]];
              x.strokeStyle='rgba('+color+','+alpha+')';x.lineWidth=0.8;
              x.beginPath();
              for(var i=0;i<4;i++){var rx=pts[i][0]*cos-pts[i][1]*sin+cx;var ry=pts[i][0]*sin+pts[i][1]*cos+cy;i===0?x.moveTo(rx,ry):x.lineTo(rx,ry);}
              x.closePath();x.stroke();
              x.strokeStyle='rgba('+color+','+(alpha*0.5)+')';x.beginPath();
              for(var i=0;i<4;i++){var ox=15*Math.cos(rot*0.5),oy=10*Math.sin(rot*0.3);var rx=back[i][0]*cos-back[i][1]*sin+cx+ox;var ry=back[i][0]*sin+back[i][1]*cos+cy+oy;i===0?x.moveTo(rx,ry):x.lineTo(rx,ry);}
              x.closePath();x.stroke();
              x.strokeStyle='rgba('+color+','+(alpha*0.3)+')';x.beginPath();
              for(var i=0;i<4;i++){var ox=15*Math.cos(rot*0.5),oy=10*Math.sin(rot*0.3);x.moveTo(pts[i][0]*cos-pts[i][1]*sin+cx,pts[i][0]*sin+pts[i][1]*cos+cy);x.lineTo(back[i][0]*cos-back[i][1]*sin+cx+ox,back[i][0]*sin+back[i][1]*cos+cy+oy);}
              x.stroke();
            }
            function drawRing(cx,cy,sz,rot,alpha,color){
              var seg=24;x.strokeStyle='rgba('+color+','+alpha+')';x.lineWidth=0.8;x.beginPath();
              for(var i=0;i<=seg;i++){var a=i/seg*Math.PI*2;var rx=Math.cos(a)*sz*0.5;var ry=Math.sin(a)*sz*0.2;var cr=Math.cos(rot),sr=Math.sin(rot);var px=rx*cr-ry*sr+cx;var py=rx*sr+ry*cr+cy;i===0?x.moveTo(px,py):x.lineTo(px,py);}
              x.stroke();
              x.strokeStyle='rgba('+color+','+(alpha*0.4)+')';x.beginPath();
              for(var i=0;i<=seg;i++){var a=i/seg*Math.PI*2;var rx=Math.cos(a)*sz*0.3;var ry=Math.sin(a)*sz*0.12;var cr=Math.cos(rot+0.3),sr=Math.sin(rot+0.3);var px=rx*cr-ry*sr+cx;var py=rx*sr+ry*cr+cy;i===0?x.moveTo(px,py):x.lineTo(px,py);}
              x.stroke();
            }
            function drawDiamond(cx,cy,sz,rot,alpha,color){
              var s=sz*0.5,cos=Math.cos(rot),sin=Math.sin(rot);var pts=[[0,-s],[s,0],[0,s],[-s,0]];
              x.strokeStyle='rgba('+color+','+alpha+')';x.lineWidth=0.8;x.beginPath();
              for(var i=0;i<4;i++){var rx=pts[i][0]*cos-pts[i][1]*sin+cx;var ry=pts[i][0]*sin+pts[i][1]*cos+cy;i===0?x.moveTo(rx,ry):x.lineTo(rx,ry);}
              x.closePath();x.stroke();
              x.strokeStyle='rgba('+color+','+(alpha*0.3)+')';x.beginPath();
              x.moveTo(pts[0][0]*cos-pts[0][1]*sin+cx,pts[0][0]*sin+pts[0][1]*cos+cy);x.lineTo(pts[2][0]*cos-pts[2][1]*sin+cx,pts[2][0]*sin+pts[2][1]*cos+cy);
              x.moveTo(pts[1][0]*cos-pts[1][1]*sin+cx,pts[1][0]*sin+pts[1][1]*cos+cy);x.lineTo(pts[3][0]*cos-pts[3][1]*sin+cx,pts[3][0]*sin+pts[3][1]*cos+cy);
              x.stroke();
            }
            function draw(){
              t+=1;var w=innerWidth,h=innerHeight,dpr=devicePixelRatio||1;
              if(c.width!==w*dpr||c.height!==h*dpr){c.width=w*dpr;c.height=h*dpr;c.style.width=w+'px';c.style.height=h+'px';x.setTransform(dpr,0,0,dpr,0,0)}
              x.clearRect(0,0,w,h);
              var g1=x.createRadialGradient(w*0.08,h*0.4,0,w*0.08,h*0.4,300);g1.addColorStop(0,'rgba(184,195,255,0.03)');g1.addColorStop(1,'transparent');x.fillStyle=g1;x.fillRect(0,0,w*0.35,h);
              var g2=x.createRadialGradient(w*0.92,h*0.5,0,w*0.92,h*0.5,300);g2.addColorStop(0,'rgba(0,219,233,0.03)');g2.addColorStop(1,'transparent');x.fillStyle=g2;x.fillRect(w*0.65,0,w*0.35,h);
              for(var i=0;i<shapes.length;i++){var s=shapes[i];s.rot+=s.rotSpeed;var bobY=Math.sin(t*0.015+i)*8;var sx=s.cx*w,sy=s.cy*h+bobY;var pulse=1+Math.sin(t*0.02+i*1.5)*0.15;if(s.type==='cube')drawCube(sx,sy,s.size*pulse,s.rot,s.alpha,s.color);else if(s.type==='ring')drawRing(sx,sy,s.size*pulse,s.rot,s.alpha,s.color);else drawDiamond(sx,sy,s.size*pulse,s.rot,s.alpha,s.color);}
              for(var i=0;i<particles.length;i++){var p=particles[i];p.y+=p.vy;p.pulse+=p.pulseSpeed;if(p.y<-0.05)p.y=1.05;var pa=p.alpha*(0.5+Math.sin(p.pulse)*0.5);var px=p.x*w+Math.sin(t*0.008+i)*15;var py=p.y*h;var grd=x.createRadialGradient(px,py,0,px,py,p.size*3);grd.addColorStop(0,'rgba('+p.color+','+(pa*0.5)+')');grd.addColorStop(1,'transparent');x.fillStyle=grd;x.fillRect(px-p.size*3,py-p.size*3,p.size*6,p.size*6);x.beginPath();x.arc(px,py,p.size,0,6.283);x.fillStyle='rgba('+p.color+','+pa+')';x.fill();}
              x.lineWidth=0.3;for(var i=0;i<particles.length;i++){for(var j=i+1;j<particles.length;j++){var pi2=particles[i],pj=particles[j];if((pi2.x<0.3&&pj.x<0.3)||(pi2.x>0.7&&pj.x>0.7)){var dx=(pi2.x-pj.x)*w,dy=(pi2.y-pj.y)*h;var dist=Math.sqrt(dx*dx+dy*dy);if(dist<120){var la=0.06*(1-dist/120);x.strokeStyle='rgba('+pi2.color+','+la+')';x.beginPath();x.moveTo(pi2.x*w+Math.sin(t*0.008+i)*15,pi2.y*h);x.lineTo(pj.x*w+Math.sin(t*0.008+j)*15,pj.y*h);x.stroke();}}}}
              requestAnimationFrame(draw);
            }
            requestAnimationFrame(draw);
          })();`}} />
        </div>
        <div className="relative z-10 max-w-7xl mx-auto px-8 text-center">
          <span className="font-label text-[10px] tracking-[0.2em] uppercase text-tertiary mb-6 block font-black">The 3D website engine</span>
          <h1 className="font-headline font-black text-5xl md:text-7xl tracking-tighter leading-[0.95] mb-8 max-w-6xl mx-auto">
            Don&apos;t build flat websites.<br />Your brand deserves <span className="liquid-text">more.</span>
          </h1>
          <p className="font-body text-xl text-on-surface-variant max-w-2xl mx-auto mb-12 font-light">
            From one prompt to a cinematic, depth-rich website in minutes.
          </p>

          {/* Prompt Interface */}
          <div className="max-w-4xl mx-auto glass-panel p-2 rounded-xl bloom-primary border border-outline-variant/10">
            <div className="flex flex-col md:flex-row gap-2">
              <div className="flex-1 relative">
                <span className="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-tertiary opacity-50">auto_awesome</span>
                <input value={prompt} onChange={e => setPrompt(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') go() }}
                  className="w-full bg-surface-container-lowest border-none rounded-lg pl-12 py-5 text-on-surface placeholder:text-zinc-600 focus:ring-1 focus:ring-tertiary"
                  placeholder="A brutalist fashion portfolio for a Neo-Tokyo designer..." />
              </div>
              <button onClick={go} disabled={!prompt.trim() || loading}
                className="bg-primary text-on-primary font-bold px-8 py-4 rounded-lg flex items-center justify-center gap-2 hover:bg-primary-fixed-dim transition-all active:scale-95 disabled:opacity-40">
                {loading ? 'Generating...' : 'Generate'} <span className="material-symbols-outlined text-sm">bolt</span>
              </button>
            </div>
            {/* Starter prompts — show until the user types their own */}
            {!prompt.trim() && (
              <div className="flex flex-wrap items-center gap-2 mt-3 px-2">
                <span className="text-[10px] uppercase tracking-wider text-zinc-600">Try</span>
                {STARTER_PROMPTS.map(s => (
                  <button key={s.label} type="button" onClick={() => setPrompt(s.prompt)}
                    className="text-[11px] px-3 py-1.5 rounded-full border border-outline-variant/15 text-zinc-400 hover:text-white hover:border-tertiary/40 transition-colors">
                    {s.label}
                  </button>
                ))}
              </div>
            )}
            {/* Upload row */}
            <div className="flex items-center gap-2 mt-3 px-2">
              {productImg ? (
                <div className="flex items-center gap-2 px-3 py-1.5 bg-surface-container-high/80 rounded-lg border border-outline-variant/10 group">
                  <img src={productImg.p} alt="" className="w-6 h-6 rounded object-cover" />
                  <span className="text-[10px] font-bold text-zinc-300">Product</span>
                  <button onClick={() => setProductImg(null)} className="text-zinc-500 hover:text-white text-[10px] opacity-0 group-hover:opacity-100 transition-opacity ml-1">
                    <span className="material-symbols-outlined text-[14px]">close</span>
                  </button>
                </div>
              ) : (
                <label className="flex items-center gap-2 px-3 py-1.5 rounded-lg cursor-pointer transition-all hover:bg-surface-container-high/50 border border-dashed border-outline-variant/10 hover:border-tertiary/20 group">
                  <span className="material-symbols-outlined text-[16px] text-zinc-600 group-hover:text-tertiary transition-colors">add_photo_alternate</span>
                  <span className="text-[10px] font-bold text-zinc-500 group-hover:text-zinc-300 transition-colors">Product Image</span>
                  <input type="file" accept="image/*" onChange={e => upload(e, setProductImg)} className="hidden" />
                </label>
              )}
              {inspImg ? (
                <div className="flex items-center gap-2 px-3 py-1.5 bg-surface-container-high/80 rounded-lg border border-primary/10 group">
                  <img src={inspImg.p} alt="" className="w-6 h-6 rounded object-cover" />
                  <span className="text-[10px] font-bold text-zinc-300">Inspiration</span>
                  <button onClick={() => setInspImg(null)} className="text-zinc-500 hover:text-white text-[10px] opacity-0 group-hover:opacity-100 transition-opacity ml-1">
                    <span className="material-symbols-outlined text-[14px]">close</span>
                  </button>
                </div>
              ) : (
                <label className="flex items-center gap-2 px-3 py-1.5 rounded-lg cursor-pointer transition-all hover:bg-surface-container-high/50 border border-dashed border-outline-variant/10 hover:border-primary/20 group">
                  <span className="material-symbols-outlined text-[16px] text-zinc-600 group-hover:text-primary transition-colors">photo_library</span>
                  <span className="text-[10px] font-bold text-zinc-500 group-hover:text-zinc-300 transition-colors">Inspiration</span>
                  <input type="file" accept="image/*" onChange={e => upload(e, setInspImg)} className="hidden" />
                </label>
              )}
            </div>
          </div>

        </div>
      </section>

      {/* ═══ SOCIAL PROOF — 3D tilted marquee ═══ */}
      <section className="bg-surface-container-low py-12 border-y border-outline-variant/5 overflow-hidden">
        <p className="text-center font-label text-[11px] tracking-[0.3em] uppercase text-zinc-500 mb-8 font-bold">Built for the future-proofed industry</p>
        <div className="marquee-3d-plane">
          <div className="marquee-3d-inner">
            <div className="marquee-track opacity-30 grayscale contrast-125">
              {[...Array(2)].map((_, r) => (
                <div key={r} className="flex items-center gap-16 md:gap-24 px-12 shrink-0">
                  {['STUDIO_X', 'PRISMA', 'ALT_MODA', 'VELOCITY', 'DEEP_LAB', 'NØRD_SYS', 'KINETICA', 'AETHER'].map(n => (
                    <span key={`${r}-${n}`} className="text-2xl font-headline font-black tracking-tighter whitespace-nowrap">{n}</span>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ═══ METRICS — 3D counter stats ═══ */}
      <section className="py-24 relative overflow-hidden">
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute top-1/2 left-1/4 -translate-y-1/2 w-[500px] h-[500px] bg-primary/5 rounded-full blur-[120px]" />
          <div className="absolute top-1/2 right-1/4 -translate-y-1/2 w-[400px] h-[400px] bg-tertiary/5 rounded-full blur-[100px]" />
        </div>
        <div className="max-w-7xl mx-auto px-8 relative z-10">
          <div className="grid md:grid-cols-4 gap-8" style={{ perspective: '1200px' }}>
            {/* True product facts only — no fabricated adoption/engagement metrics. */}
            {[
              { value: '1080', suffix: 'p', label: 'Cinematic Resolution', icon: 'hd', color: 'text-tertiary', glow: 'rgba(0,219,233,0.12)', z: 20 },
              { value: '2', suffix: ' min', label: 'Avg Build Time', icon: 'bolt', color: 'text-primary', glow: 'rgba(46,91,255,0.12)', z: 35 },
              { value: '24', suffix: ' fps', label: 'Native Frame Rate', icon: 'speed', color: 'text-secondary', glow: 'rgba(211,187,255,0.12)', z: 15 },
              { value: '100', suffix: '%', label: 'Your Code, Exportable', icon: 'code', color: 'text-tertiary', glow: 'rgba(0,219,233,0.12)', z: 30 },
            ].map((s, i) => (
              <div key={s.label}
                className="stat-3d-card reveal-3d group relative p-8 bg-surface-container border border-outline-variant/5 rounded-xl text-center transition-all duration-500 hover:bg-surface-container-high"
                data-delay={String(i * 0.1)}
                style={{ transform: `perspective(1200px) translateZ(${s.z}px)`, transformStyle: 'preserve-3d' }}
              >
                <div className="absolute inset-0 rounded-xl opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none" style={{ boxShadow: `0 0 50px ${s.glow}` }} />
                <span className={`material-symbols-outlined ${s.color} text-3xl mb-4 block`}>{s.icon}</span>
                <div className="flex items-baseline justify-center gap-1 mb-3">
                  <span suppressHydrationWarning className="text-5xl font-black font-headline count-up" data-target={s.value} data-suffix={s.suffix}>{s.value}{s.suffix}</span>
                </div>
                <p className="font-label text-[10px] uppercase tracking-[0.2em] text-zinc-500 font-bold">{s.label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ═══ HOW IT WORKS — 3D pipeline + depth cards ═══ */}
      <section id="how" className="py-32">
        <div className="max-w-7xl mx-auto px-8">
          <div className="mb-20 text-center">
            <span className="font-label text-[10px] tracking-[0.2em] uppercase text-primary mb-4 block font-bold reveal-up">Architecture</span>
            <h2 className="font-headline text-5xl font-black tracking-tight reveal-up" data-delay="0.1">The Blueprint of Creation</h2>
          </div>
          <div className="grid md:grid-cols-[1fr_auto_1fr_auto_1fr] gap-0 items-center" style={{ perspective: '1200px' }}>
            {[
              { icon: 'edit_note', color: 'text-tertiary', glowColor: 'rgba(0,219,233,0.15)', num: '01', t: 'Prompt your vision', d: 'Describe your project, brand tone, and functional requirements. Our AI understands spatial intent, not just keywords.' },
              { icon: 'architecture', color: 'text-primary', glowColor: 'rgba(46,91,255,0.2)', num: '02', t: 'Z-Level builds depth', d: 'Our engine generates a multi-dimensional structure with interactive depth, parallax layers, and cinematic lighting.' },
              { icon: 'rocket_launch', color: 'text-secondary', glowColor: 'rgba(211,187,255,0.15)', num: '03', t: 'Refine and publish', d: 'Tweak components in real-time with our spatial HUD. Launch on a globally distributed edge network with one click.' },
            ].flatMap((s, i) => {
              const card = (
                <div key={s.t} className="pipeline-step reveal-3d p-10 bg-surface-container border border-outline-variant/5 rounded-xl hover:bg-surface-container-high transition-colors group" data-delay={String(i * 0.15)}>
                  <span className="font-label text-[10px] tracking-[0.3em] uppercase text-zinc-600 mb-4 block font-black">{s.num}</span>
                  <div className="mb-8 w-12 h-12 flex items-center justify-center bg-surface-container-low rounded-lg shadow-lg transition-shadow" style={{ boxShadow: `0 0 0 ${s.glowColor}` }}>
                    <span className={`material-symbols-outlined text-3xl ${s.color}`}>{s.icon}</span>
                  </div>
                  <h3 className="font-headline text-2xl font-bold mb-4">{s.t}</h3>
                  <p className="font-body text-zinc-400 leading-relaxed text-sm">{s.d}</p>
                </div>
              )
              if (i < 2) {
                const connector = (
                  <div key={`conn-${i}`} className="hidden md:flex items-center justify-center px-2">
                    <div className="pipeline-connector w-12 h-[2px] bg-gradient-to-r from-tertiary/40 to-primary/40 rounded-full" />
                  </div>
                )
                return [card, connector]
              }
              return [card]
            })}
          </div>
        </div>
      </section>

      {/* ═══ LIVE DEMO — autoplay product walkthrough ═══ */}
      <section className="py-32 bg-surface-container-low relative overflow-hidden">
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[400px] bg-primary/4 rounded-full blur-[150px]" />
        </div>
        <div className="max-w-7xl mx-auto px-8 relative z-10">
          <div className="text-center mb-16">
            <span className="font-label text-[10px] tracking-[0.2em] uppercase text-tertiary mb-4 block font-bold reveal-up">See It in Action</span>
            <h2 className="font-headline text-5xl font-black tracking-tight mb-4 reveal-up" data-delay="0.1">From Prompt to Production</h2>
            <p className="text-zinc-500 max-w-xl mx-auto">Watch Z-Level transform a single sentence into a cinematic, depth-rich website in real-time.</p>
          </div>

          {/* Video player with 3D frame */}
          <div className="relative max-w-5xl mx-auto reveal-3d" data-delay="0.2" style={{ perspective: '1200px' }}>
            {/* 3D floating browser chrome */}
            <div className="relative bg-surface-container-highest rounded-2xl border border-outline-variant/10 overflow-hidden shadow-[0_40px_100px_rgba(0,0,0,0.5)]" style={{ transformStyle: 'preserve-3d' }}>
              {/* Browser bar */}
              <div className="flex items-center gap-3 px-5 py-3 bg-surface-container border-b border-outline-variant/10">
                <div className="flex gap-2">
                  <div className="w-3 h-3 rounded-full bg-red-500/60" />
                  <div className="w-3 h-3 rounded-full bg-yellow-500/60" />
                  <div className="w-3 h-3 rounded-full bg-green-500/60" />
                </div>
                <div className="flex-1 flex justify-center">
                  <div className="flex items-center gap-2 px-4 py-1.5 bg-surface-container-low rounded-lg max-w-md w-full">
                    <span className="material-symbols-outlined text-zinc-600 text-sm">lock</span>
                    <span className="text-[11px] text-zinc-500 font-mono">z-level.app/generate</span>
                  </div>
                </div>
                <div className="w-16" />
              </div>

              {/* Video area with inline canvas animation simulating the generation flow */}
              <div className="relative aspect-video bg-surface-dim">
                <canvas id="demo-scene" className="absolute inset-0 w-full h-full" />
                <script dangerouslySetInnerHTML={{ __html: `(function(){
                  var c=document.getElementById('demo-scene');if(!c)return;
                  var x=c.getContext('2d'),t=0,phase=0,phaseTimer=0;
                  var blocks=[];
                  for(var i=0;i<12;i++){blocks.push({x:0.1+Math.random()*0.8,y:0.15+Math.random()*0.7,w:0.08+Math.random()*0.2,h:0.04+Math.random()*0.12,targetX:0,targetY:0,targetW:0,targetH:0,color:['46,91,255','0,219,233','184,195,255','114,0,244'][i%4],alpha:0,born:0});}
                  // layout targets
                  var layouts=[
                    // scattered
                    function(b,i){b.targetX=0.1+Math.random()*0.8;b.targetY=0.1+Math.random()*0.8;b.targetW=0.03;b.targetH=0.03;},
                    // wireframe grid
                    function(b,i){var col=i%4,row=Math.floor(i/4);b.targetX=0.12+col*0.2;b.targetY=0.15+row*0.22;b.targetW=0.16;b.targetH=i<4?0.04:0.15;},
                    // final layout
                    function(b,i){
                      if(i===0){b.targetX=0.05;b.targetY=0.05;b.targetW=0.9;b.targetH=0.25;}
                      else if(i<4){b.targetX=0.05+(i-1)*0.31;b.targetY=0.35;b.targetW=0.28;b.targetH=0.2;}
                      else if(i===4){b.targetX=0.05;b.targetY=0.6;b.targetW=0.55;b.targetH=0.3;}
                      else if(i===5){b.targetX=0.63;b.targetY=0.6;b.targetW=0.32;b.targetH=0.3;}
                      else{b.targetX=0.05+(i-6)*0.16;b.targetY=0.93;b.targetW=0.13;b.targetH=0.04;}
                    }
                  ];
                  function setPhase(p){phase=p;blocks.forEach(function(b,i){layouts[p](b,i);b.born=t;});}
                  setPhase(0);
                  function lerp(a,b,t){return a+(b-a)*t;}
                  function draw(){
                    t++;phaseTimer++;
                    if(phaseTimer>180){phaseTimer=0;setPhase((phase+1)%3);}
                    var par=c.parentElement;if(!par)return;var w=par.offsetWidth,h=par.offsetHeight,dpr=devicePixelRatio||1;
                    if(c.width!==w*dpr){c.width=w*dpr;c.height=h*dpr;c.style.width=w+'px';c.style.height=h+'px';x.setTransform(dpr,0,0,dpr,0,0);}
                    x.clearRect(0,0,w,h);
                    // background gradient
                    var g=x.createLinearGradient(0,0,0,h);g.addColorStop(0,'#0d0d0e');g.addColorStop(1,'#131314');x.fillStyle=g;x.fillRect(0,0,w,h);
                    // subtle grid
                    x.strokeStyle='rgba(255,255,255,0.02)';x.lineWidth=0.5;
                    for(var gx=0;gx<w;gx+=40){x.beginPath();x.moveTo(gx,0);x.lineTo(gx,h);x.stroke();}
                    for(var gy=0;gy<h;gy+=40){x.beginPath();x.moveTo(0,gy);x.lineTo(w,gy);x.stroke();}
                    // phase label
                    var labels=['Parsing prompt...','Building wireframe...','Rendering final site'];
                    x.font='bold 11px Inter,sans-serif';x.fillStyle='rgba(0,219,233,0.6)';x.textAlign='left';
                    x.fillText(labels[phase],w*0.05,h*0.06);
                    // progress
                    var prog=Math.min(1,phaseTimer/160);
                    x.fillStyle='rgba(255,255,255,0.05)';x.fillRect(w*0.05,h*0.08,w*0.2,3);
                    x.fillStyle='rgba(0,219,233,0.5)';x.fillRect(w*0.05,h*0.08,w*0.2*prog,3);
                    // blocks
                    for(var i=0;i<blocks.length;i++){
                      var b=blocks[i];
                      var age=Math.min(1,(t-b.born)/40);
                      var ease=1-Math.pow(1-age,3);
                      b.x=lerp(b.x,b.targetX,0.06);b.y=lerp(b.y,b.targetY,0.06);
                      b.w=lerp(b.w,b.targetW,0.06);b.h=lerp(b.h,b.targetH,0.06);
                      b.alpha=lerp(b.alpha,phase===2?0.25:0.12,0.04);
                      var bx=b.x*w,by=b.y*h,bw=b.w*w,bh=b.h*h;
                      // glow
                      if(phase===2){
                        x.shadowBlur=15;x.shadowColor='rgba('+b.color+',0.15)';
                      }
                      x.fillStyle='rgba('+b.color+','+b.alpha+')';
                      x.strokeStyle='rgba('+b.color+','+(b.alpha*1.5)+')';
                      x.lineWidth=0.8;
                      x.beginPath();x.roundRect(bx,by,bw,bh,4);x.fill();x.stroke();
                      x.shadowBlur=0;
                    }
                    // cursor
                    var cx2=w*0.5+Math.sin(t*0.02)*w*0.15,cy2=h*0.4+Math.cos(t*0.015)*h*0.2;
                    x.beginPath();x.moveTo(cx2,cy2);x.lineTo(cx2+8,cy2+12);x.lineTo(cx2+3,cy2+12);x.lineTo(cx2+5,cy2+18);x.lineTo(cx2+2,cy2+19);x.lineTo(cx2-1,cy2+13);x.lineTo(cx2-5,cy2+16);x.closePath();
                    x.fillStyle='rgba(255,255,255,0.8)';x.fill();
                    x.strokeStyle='rgba(0,0,0,0.4)';x.lineWidth=1;x.stroke();
                    requestAnimationFrame(draw);
                  }
                  requestAnimationFrame(draw);
                })();`}} />
                {/* Play overlay hint */}
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                  <div className="absolute bottom-6 left-6 flex items-center gap-2 glass-panel px-3 py-2 rounded-lg border border-outline-variant/10">
                    <div className="w-2 h-2 rounded-full bg-tertiary animate-pulse" />
                    <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest">Live Preview</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Floating annotation cards */}
            <div className="absolute -left-12 top-1/3 glass-panel rounded-xl p-3 border border-outline-variant/10 shadow-2xl hidden lg:block" style={{ transform: 'translateZ(40px) rotate(-2deg)' }}>
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-tertiary text-sm">auto_awesome</span>
                <span className="text-[10px] font-bold text-zinc-300">AI Parsing</span>
              </div>
            </div>
            <div className="absolute -right-12 top-2/3 glass-panel rounded-xl p-3 border border-outline-variant/10 shadow-2xl hidden lg:block" style={{ transform: 'translateZ(60px) rotate(2deg)' }}>
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-primary text-sm">deployed_code</span>
                <span className="text-[10px] font-bold text-zinc-300">3D Engine</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ═══ FEATURES BENTO — 3D parallax depth ═══ */}
      <section className="py-32 bg-surface-dim relative">
        <div className="max-w-7xl mx-auto px-8">
          <div className="bento-3d grid md:grid-cols-4 grid-rows-2 gap-4 h-auto md:h-[600px]" id="bento-grid">
            <div className="bento-cell md:col-span-2 md:row-span-2 glass-panel p-10 flex flex-col justify-between border border-outline-variant/10 rounded-xl" style={{ transform: 'translateZ(20px)' }}>
              <div>
                <h4 className="font-headline text-4xl font-black mb-6 reveal-up">Prompt-to-site<br />Generation</h4>
                <p className="text-zinc-400 max-w-sm">The world&apos;s most advanced LLM tailored specifically for 3D layout and cinematic web design.</p>
              </div>
              <div className="h-48 mt-8 bg-surface-container-lowest rounded-lg border border-outline-variant/20 overflow-hidden relative">
                <canvas id="terrain-canvas" className="absolute inset-0 w-full h-full" />
                <script dangerouslySetInnerHTML={{ __html: `(function(){
                  var c=document.getElementById('terrain-canvas');if(!c)return;
                  var x=c.getContext('2d'),t=0;
                  function draw(){
                    t+=0.015;
                    var par=c.parentElement;if(!par)return;var w=par.offsetWidth,h=par.offsetHeight,dpr=devicePixelRatio||1;
                    if(c.width!==w*dpr){c.width=w*dpr;c.height=h*dpr;c.style.width=w+'px';c.style.height=h+'px';x.setTransform(dpr,0,0,dpr,0,0)}
                    x.clearRect(0,0,w,h);
                    var rows=28,cols=50,cellW=w/(cols-1),perspective=200;
                    for(var r=0;r<rows;r++){
                      x.beginPath();
                      var rowRatio=r/rows;
                      var alpha=0.15+rowRatio*0.25;
                      x.strokeStyle='rgba(0,219,233,'+alpha+')';
                      x.lineWidth=0.5;
                      for(var c2=0;c2<cols;c2++){
                        var xp=c2*cellW;
                        var z=r*12;
                        var elevation=Math.sin(c2*0.15+t+r*0.3)*15+Math.sin(c2*0.08-t*0.7+r*0.2)*10+Math.cos(t*0.5+c2*0.05)*8;
                        var scale=perspective/(perspective+z);
                        var screenX=w/2+(xp-w/2)*scale;
                        var screenY=h*0.3+(z*scale)+(elevation*scale);
                        if(c2===0)x.moveTo(screenX,screenY);else x.lineTo(screenX,screenY);
                      }
                      x.stroke();
                    }
                    for(var c2=0;c2<cols;c2+=3){
                      x.beginPath();
                      x.strokeStyle='rgba(0,219,233,0.08)';
                      x.lineWidth=0.3;
                      for(var r=0;r<rows;r++){
                        var xp=c2*cellW,z=r*12;
                        var elevation=Math.sin(c2*0.15+t+r*0.3)*15+Math.sin(c2*0.08-t*0.7+r*0.2)*10+Math.cos(t*0.5+c2*0.05)*8;
                        var scale=perspective/(perspective+z);
                        var screenX=w/2+(xp-w/2)*scale;
                        var screenY=h*0.3+(z*scale)+(elevation*scale);
                        if(r===0)x.moveTo(screenX,screenY);else x.lineTo(screenX,screenY);
                      }
                      x.stroke();
                    }
                    requestAnimationFrame(draw);
                  }
                  requestAnimationFrame(draw);
                })();`}} />
              </div>
            </div>
            <div className="bento-cell md:col-span-1 bg-surface-container-high p-8 flex flex-col gap-4 border border-outline-variant/5 rounded-xl" style={{ transform: 'translateZ(40px)' }}>
              <span className="material-symbols-outlined text-tertiary">layers</span>
              <h5 className="font-bold text-lg">Real 3D depth</h5>
              <p className="text-xs text-zinc-500">True Z-axis movement and intersection between page elements.</p>
            </div>
            <div className="bento-cell md:col-span-1 bg-surface-container-high p-8 flex flex-col gap-4 border border-outline-variant/5 rounded-xl" style={{ transform: 'translateZ(30px)' }}>
              <span className="material-symbols-outlined text-primary">palette</span>
              <h5 className="font-bold text-lg">Art direction</h5>
              <p className="text-xs text-zinc-500">Curated style presets that ensure high-end aesthetic consistency.</p>
            </div>
            <div className="bento-cell md:col-span-2 bg-surface-container-low p-8 flex items-center justify-between border border-outline-variant/5 rounded-xl" style={{ transform: 'translateZ(10px)' }}>
              <div className="max-w-[60%]">
                <h5 className="font-bold text-xl mb-2">Motion-rich components</h5>
                <p className="text-xs text-zinc-500">Interaction-triggered animations that feel physical and fluid.</p>
              </div>
              <div className="w-24 h-24 bg-surface-container-highest rounded-full border border-tertiary/20 flex items-center justify-center animate-pulse">
                <span className="material-symbols-outlined text-4xl text-tertiary">play_circle</span>
              </div>
            </div>
          </div>
          <div className="bento-3d grid md:grid-cols-3 gap-4 mt-4">
            {[
              { i: 'speed', t: 'Performance Conscious', d: 'Optimized 3D rendering for 60fps.', z: 15 },
              { i: 'devices', t: 'Responsive by Default', d: 'Spatial layouts that collapse perfectly.', z: 25 },
              { i: 'group', t: 'Built for Agencies', d: 'Multi-user real-time workspace.', z: 10 },
            ].map(f => (
              <div key={f.t} className="bento-cell bg-surface-container p-6 rounded-xl border border-outline-variant/5 flex gap-4 items-start" style={{ transform: `translateZ(${f.z}px)` }}>
                <span className="material-symbols-outlined text-zinc-500">{f.i}</span>
                <div><h6 className="font-bold text-sm">{f.t}</h6><p className="text-xs text-zinc-500">{f.d}</p></div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ═══ BEFORE / AFTER — flat vs 3D comparison slider ═══ */}
      <section className="py-32 overflow-hidden">
        <div className="max-w-7xl mx-auto px-8">
          <div className="text-center mb-16">
            <span className="font-label text-[10px] tracking-[0.2em] uppercase text-tertiary mb-4 block font-bold reveal-up">The Difference</span>
            <h2 className="font-headline text-5xl font-black tracking-tight mb-4 reveal-up" data-delay="0.1">Flat Web vs. Z-Level</h2>
            <p className="text-zinc-500 max-w-xl mx-auto">Drag the slider to see what depth, lighting, and spatial design actually look like.</p>
          </div>

          <div
            ref={sliderRef}
            className="relative max-w-5xl mx-auto aspect-video rounded-2xl overflow-hidden border border-outline-variant/10 shadow-[0_40px_100px_rgba(0,0,0,0.5)] cursor-col-resize select-none reveal-3d"
            data-delay="0.2"
            onMouseDown={() => { dragging.current = true }}
            onTouchStart={() => { dragging.current = true }}
          >
            {/* "After" — 3D side (full background) */}
            <div className="absolute inset-0">
              <canvas id="compare-3d" className="absolute inset-0 w-full h-full" />
              <script dangerouslySetInnerHTML={{ __html: `(function(){
                var c=document.getElementById('compare-3d');if(!c)return;
                var x=c.getContext('2d'),t=0;
                function draw(){
                  t+=0.01;
                  var par=c.parentElement;if(!par)return;var w=par.offsetWidth,h=par.offsetHeight,dpr=devicePixelRatio||1;
                  if(c.width!==w*dpr){c.width=w*dpr;c.height=h*dpr;c.style.width=w+'px';c.style.height=h+'px';x.setTransform(dpr,0,0,dpr,0,0);}
                  x.clearRect(0,0,w,h);
                  // rich dark gradient bg
                  var g=x.createRadialGradient(w*0.5,h*0.4,0,w*0.5,h*0.5,w*0.7);
                  g.addColorStop(0,'#1a1a2e');g.addColorStop(0.5,'#131314');g.addColorStop(1,'#0a0a0c');
                  x.fillStyle=g;x.fillRect(0,0,w,h);
                  // animated glow orbs
                  var orbs=[{cx:0.3,cy:0.3,r:150,color:'46,91,255'},{cx:0.7,cy:0.6,r:120,color:'0,219,233'},{cx:0.5,cy:0.8,r:100,color:'114,0,244'}];
                  orbs.forEach(function(o,i){
                    var ox=o.cx*w+Math.sin(t+i*2)*40,oy=o.cy*h+Math.cos(t*0.7+i)*30;
                    var gr=x.createRadialGradient(ox,oy,0,ox,oy,o.r);
                    gr.addColorStop(0,'rgba('+o.color+',0.08)');gr.addColorStop(1,'transparent');
                    x.fillStyle=gr;x.fillRect(ox-o.r,oy-o.r,o.r*2,o.r*2);
                  });
                  // hero block
                  x.fillStyle='rgba(184,195,255,0.04)';x.beginPath();x.roundRect(w*0.08,h*0.08,w*0.84,h*0.35,12);x.fill();
                  x.strokeStyle='rgba(184,195,255,0.08)';x.lineWidth=1;x.stroke();
                  // hero text sim
                  x.fillStyle='rgba(229,226,227,0.9)';x.font='bold '+Math.round(h*0.07)+'px Space Grotesk,sans-serif';x.textAlign='center';
                  x.fillText('Cinematic Portfolio',w*0.5,h*0.22);
                  x.fillStyle='rgba(229,226,227,0.4)';x.font=Math.round(h*0.025)+'px Manrope,sans-serif';
                  x.fillText('Immersive 3D experience with parallax depth',w*0.5,h*0.3);
                  // 3d cards with perspective
                  var cards=[{x:0.08,y:0.5,w:0.26,h:0.35,rot:-0.03},{x:0.37,y:0.48,w:0.26,h:0.38,rot:0},{x:0.66,y:0.5,w:0.26,h:0.35,rot:0.03}];
                  cards.forEach(function(cd,i){
                    var cx2=cd.x*w,cy2=cd.y*h,cw=cd.w*w,ch=cd.h*h;
                    var bob=Math.sin(t*1.5+i*1.2)*4;
                    x.save();x.translate(cx2+cw/2,cy2+ch/2+bob);x.rotate(cd.rot);
                    x.fillStyle='rgba(53,52,54,0.5)';x.beginPath();x.roundRect(-cw/2,-ch/2,cw,ch,8);x.fill();
                    x.strokeStyle='rgba(184,195,255,0.1)';x.lineWidth=0.8;x.stroke();
                    // shimmer gradient inside card
                    var sg=x.createLinearGradient(-cw/2,-ch/2,-cw/2+cw,-ch/2+ch);
                    sg.addColorStop(0,'rgba(46,91,255,0.04)');sg.addColorStop(0.5,'rgba(0,219,233,0.06)');sg.addColorStop(1,'rgba(114,0,244,0.04)');
                    x.fillStyle=sg;x.beginPath();x.roundRect(-cw/2,-ch/2,cw,ch*0.6,8);x.fill();
                    // card label
                    x.fillStyle='rgba(229,226,227,0.7)';x.font='bold '+Math.round(h*0.022)+'px Manrope,sans-serif';x.textAlign='left';
                    x.fillText(['Fashion','Tech','Studio'][i],-cw/2+12,ch/2-20);
                    // glow under card
                    x.shadowBlur=20;x.shadowColor='rgba('+['46,91,255','0,219,233','114,0,244'][i]+',0.15)';
                    x.fillStyle='transparent';x.beginPath();x.roundRect(-cw/2,-ch/2,cw,ch,8);x.fill();
                    x.shadowBlur=0;
                    x.restore();
                  });
                  // label
                  x.fillStyle='rgba(0,219,233,0.6)';x.font='bold 10px Inter,sans-serif';x.textAlign='right';
                  x.fillText('Z-LEVEL • 3D SPATIAL',w*0.95,h*0.96);
                  requestAnimationFrame(draw);
                }
                requestAnimationFrame(draw);
              })();`}} />
            </div>

            {/* "Before" — flat side (clipped) */}
            <div className="absolute inset-0 overflow-hidden" style={{ clipPath: `inset(0 ${100 - sliderPos}% 0 0)` }}>
              <canvas id="compare-flat" className="absolute inset-0 w-full h-full" />
              <script dangerouslySetInnerHTML={{ __html: `(function(){
                var c=document.getElementById('compare-flat');if(!c)return;
                var x=c.getContext('2d');
                function draw(){
                  var par=c.parentElement&&c.parentElement.parentElement;if(!par)return;var w=par.offsetWidth,h=par.offsetHeight,dpr=devicePixelRatio||1;
                  if(c.width!==w*dpr){c.width=w*dpr;c.height=h*dpr;c.style.width=w+'px';c.style.height=h+'px';x.setTransform(dpr,0,0,dpr,0,0);}
                  x.clearRect(0,0,w,h);
                  // flat white bg
                  x.fillStyle='#ffffff';x.fillRect(0,0,w,h);
                  // nav bar
                  x.fillStyle='#f5f5f5';x.fillRect(0,0,w,h*0.07);
                  x.fillStyle='#333';x.font='bold '+Math.round(h*0.025)+'px Arial,sans-serif';x.textAlign='left';
                  x.fillText('Portfolio',w*0.05,h*0.045);
                  x.fillStyle='#999';x.font=Math.round(h*0.018)+'px Arial,sans-serif';
                  ['Home','Work','About','Contact'].forEach(function(l,i){x.fillText(l,w*0.55+i*w*0.1,h*0.045);});
                  // hero box
                  x.fillStyle='#f0f0f0';x.fillRect(w*0.05,h*0.1,w*0.9,h*0.3);
                  x.fillStyle='#333';x.font='bold '+Math.round(h*0.05)+'px Arial,sans-serif';x.textAlign='center';
                  x.fillText('My Portfolio',w*0.5,h*0.27);
                  x.fillStyle='#888';x.font=Math.round(h*0.022)+'px Arial,sans-serif';
                  x.fillText('A simple website for my work',w*0.5,h*0.33);
                  // flat cards grid
                  x.fillStyle='#e8e8e8';
                  x.fillRect(w*0.05,h*0.48,w*0.28,h*0.35);
                  x.fillRect(w*0.36,h*0.48,w*0.28,h*0.35);
                  x.fillRect(w*0.67,h*0.48,w*0.28,h*0.35);
                  // card titles
                  x.fillStyle='#555';x.font='bold '+Math.round(h*0.02)+'px Arial,sans-serif';x.textAlign='left';
                  x.fillText('Project 1',w*0.07,h*0.78);x.fillText('Project 2',w*0.38,h*0.78);x.fillText('Project 3',w*0.69,h*0.78);
                  // borders
                  x.strokeStyle='#ddd';x.lineWidth=1;
                  x.strokeRect(w*0.05,h*0.48,w*0.28,h*0.35);
                  x.strokeRect(w*0.36,h*0.48,w*0.28,h*0.35);
                  x.strokeRect(w*0.67,h*0.48,w*0.28,h*0.35);
                  // label
                  x.fillStyle='rgba(0,0,0,0.3)';x.font='bold 10px Arial,sans-serif';x.textAlign='left';
                  x.fillText('TRADITIONAL • FLAT BUILDER',w*0.05,h*0.96);
                  requestAnimationFrame(draw);
                }
                requestAnimationFrame(draw);
              })();`}} />
            </div>

            {/* Slider handle */}
            <div className="absolute top-0 bottom-0 z-20 flex items-center" style={{ left: `${sliderPos}%`, transform: 'translateX(-50%)' }}>
              <div className="w-[2px] h-full bg-white/80 shadow-[0_0_12px_rgba(255,255,255,0.3)]" />
              <div className="absolute top-1/2 -translate-y-1/2 left-1/2 -translate-x-1/2 w-10 h-10 rounded-full bg-white shadow-[0_0_20px_rgba(255,255,255,0.4)] flex items-center justify-center">
                <span className="material-symbols-outlined text-zinc-900 text-sm">drag_handle</span>
              </div>
            </div>

            {/* Labels */}
            <div className="absolute top-4 left-4 z-10 glass-panel px-3 py-1.5 rounded-lg border border-outline-variant/10">
              <span className="text-[10px] font-black uppercase tracking-widest text-zinc-400">Flat</span>
            </div>
            <div className="absolute top-4 right-4 z-10 glass-panel px-3 py-1.5 rounded-lg border border-outline-variant/10">
              <span className="text-[10px] font-black uppercase tracking-widest text-tertiary">Z-Level</span>
            </div>
          </div>
        </div>
      </section>

      {/* ═══ SHOWCASE ═══ */}
      <section className="py-32 overflow-hidden">
        <div className="max-w-7xl mx-auto px-8 mb-16">
          <span className="font-label text-[10px] tracking-[0.2em] uppercase text-tertiary mb-4 block font-bold reveal-up">Showcase</span>
          <h2 className="font-headline text-4xl font-black tracking-tight mb-4 reveal-up" data-delay="0.1">Generated Masterpieces</h2>
          <p className="text-zinc-500">A glimpse into what&apos;s possible with a single prompt.</p>
        </div>
        <div className="flex gap-6 px-8 pb-4 overflow-x-auto no-scrollbar scroll-smooth">
          {[
            { img: 'https://lh3.googleusercontent.com/aida-public/AB6AXuArLV9yCv0c0iMzvYJnzCK7L-AHgyu8Rgv3fI8DUOuhBzQLXnUd8NZF49-zj7q_3PsndC9RdsXz4VKF5N1F1VxhyoQEQoFsv71eshPTs6AV9VzVC61T8wJdIlcgxV10vYcd-TbAo2uCsqTeLmT2MoNKZ6SqIO3BEFb6V9tw6VSiA2ycdq_-3Udv9spQQgb4nahVQJ0Hba-Md93A-RsfSIgBbWE4NHuN40fgYBHF1cinnAdawF-lUIviNN-S2NUlngTZA3D7NvzwEw', cat: 'Fashion Launch', title: 'Noir Couture', color: 'text-tertiary' },
            { img: 'https://lh3.googleusercontent.com/aida-public/AB6AXuAYjSR_Rtpqv2yHpF_UVWzHJTJWTFj9FQMgTqycIfcljd6gsEX2_1pvyAPrle72ZVYUd4NruA6lNBeGfwhpxI4iWAgZb0FWpD2qrV_z3OaRdcn4n_KOUiGBhEMgaKBTmkf4h2MoqoZ6Z520RxzAMASS-cA2gsCAu2l2TT9_Vq4McM6A0OOSjHYG7NuHtpj9xzpXQy8d9GNNbXgunWsZ6urwp94FWULnzjPftgH1QxRH1HidjbLp9vP0ItrBIwVwgzqUKfcq6tSe1A', cat: 'Tech Product', title: 'Quantum Hub', color: 'text-primary' },
            { img: 'https://lh3.googleusercontent.com/aida-public/AB6AXuBkP1O0OYB2zBf2hh4RpGXB_aZLcOMq6mdIWVfFZ2FjMp337rhGd_U0KNwE3xf48bp3ir-GYCqSMhuL6qXrq5dcnMaA40tVD-wMhnmVauUlfGEHQedm70oO4wcj_Q0ngwQKtzxU0eLAd2F6TD3zUHr6GGj9lG3HRGAMrT8ujkxop86LOxEFwMXHbYGVB6rvElCB_rwJbdQfR-yNfXuHUE8AQEkqrtAf3i_K39xdpUGjzao7WeRWnr9419Cqzq4sN-NzjpF52PJiTA', cat: 'Architecture', title: 'Structure_One', color: 'text-secondary' },
            { img: 'https://lh3.googleusercontent.com/aida-public/AB6AXuAcsUQeV-u0pFjMbE_zlFG5KaWvD2uLh5ZdzQtXJb8r6P7vM88wPitD-960btdHx-JZ3VVk4WU1213XcyOCyOeGIvG08MpwquastBNOunb-lvN5Vl_uhYH2cpAzJUDzfBJnP3lVGutdbGnBBlh9LSNd4Yttsc2rXtn5z5LPSba8aLaIlVZZi0qaRnAf2yv8nfpeb6AZ1ICOvsff3fghUNKo1B9ZwiSjJm3ObhOTsLER8hiosrGgmObDZMwz6q_WFzngerEBDGIIpQ', cat: 'Luxury Brand', title: 'Lumia Skin', color: 'text-tertiary' },
          ].map(c => (
            <div key={c.title} className="min-w-[340px] md:min-w-[400px] aspect-[4/5] bg-surface-container rounded-2xl relative overflow-hidden group tilt-card shrink-0 border border-outline-variant/5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110" alt={c.title} src={c.img} />
              <div className="absolute inset-0 bg-gradient-to-t from-zinc-950 via-zinc-950/30 to-transparent p-8 md:p-10 flex flex-col justify-end">
                <span className={`${c.color} text-[10px] font-black uppercase tracking-widest mb-2`}>{c.cat}</span>
                <h4 className="text-2xl md:text-3xl font-headline font-black mb-4">{c.title}</h4>
                <button className="bg-white/10 backdrop-blur-md px-4 py-2 rounded text-xs font-bold hover:bg-white/20 transition-colors w-fit">View Demo</button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ═══ BEYOND TEMPLATES — parallax layers + book-turn text ═══ */}
      <section className="py-32 bg-surface-container-low">
        <div className="max-w-7xl mx-auto px-8 flex flex-col md:flex-row items-center gap-20">
          <div className="md:w-1/2">
            <span className="font-label text-[10px] tracking-[0.2em] uppercase text-zinc-500 mb-6 block font-bold reveal-up">Beyond Templates</span>
            <h2 className="font-headline text-5xl font-black tracking-tight leading-tight mb-8 reveal-up" data-delay="0.1">
              Stop building flat.<br />Start building <span className="text-tertiary">worlds.</span>
            </h2>
            <div className="space-y-10">
              <div className="flex gap-6 book-turn-in">
                <div className="flex-shrink-0 w-1 bg-gradient-to-b from-tertiary to-transparent rounded-full" />
                <div>
                  <h5 className="font-bold text-xl mb-2 italic">Visual Taste Over Rules</h5>
                  <p className="text-sm text-zinc-400">Standard builders follow grid rules. Z-Level follows art direction. It understands negative space, depth-of-field, and visual hierarchy like a world-class designer.</p>
                </div>
              </div>
              <div className="flex gap-6 book-turn-in">
                <div className="flex-shrink-0 w-1 bg-gradient-to-b from-primary to-transparent rounded-full" />
                <div>
                  <h5 className="font-bold text-xl mb-2 italic">Physical Presence</h5>
                  <p className="text-sm text-zinc-400">Pages aren&apos;t just scrolls. They are environments. Layers respond to cursor movement and gravity, creating a sense of weight and premium physicality.</p>
                </div>
              </div>
            </div>
          </div>
          <div className="md:w-1/2 relative parallax-scene" id="parallax-beyond">
            {/* Background layer */}
            <div className="parallax-layer absolute -inset-8 bg-gradient-to-br from-primary/5 to-tertiary/5 rounded-3xl" data-depth="0.3" />
            {/* Mid layer — main image */}
            <div className="parallax-layer relative aspect-square bg-surface-container-highest rounded-2xl overflow-hidden border border-outline-variant/20 shadow-2xl" data-depth="0.15">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="w-full h-full object-cover" alt="3D glass sculpture"
                src="https://lh3.googleusercontent.com/aida-public/AB6AXuACNyzIfsA5yX6ZskU9l7kc5eZ6hXxABe4etLjEURaE6GAY8Tsslh3Fe5eIRCRGSD0IidlN8Xu9nNmmXlx4fue4iDXk7AIm1wznHvclK5sAUUFfWWlHwn4ZCYnVt03X1-E8FMP7Hk7Fz7WAbLIcSGrmeuNEDj0HKAHo0XziYmJ2joAPFIbFWmmAXIrXV-VDPV4MY1YUENHccfMQlIGuqJ7vCmeEBWlOqMlX0oJQlcpdsv_BInKz1BM4FKt8I0W0-pKwQsfjrlsJ8A" />
            </div>
            {/* Foreground floating element */}
            <div className="parallax-layer absolute -bottom-6 -right-6 glass-panel rounded-xl p-4 border border-outline-variant/10 shadow-2xl" data-depth="0.05">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-tertiary/20 flex items-center justify-center"><span className="material-symbols-outlined text-tertiary text-sm">3d_rotation</span></div>
                <div>
                  <p className="text-[10px] font-black uppercase tracking-widest text-tertiary">Depth Engine</p>
                  <p className="text-[9px] text-zinc-500">Active • 60fps</p>
                </div>
              </div>
            </div>
            <div className="absolute -bottom-10 -left-10 w-48 h-48 bg-tertiary/20 blur-[60px] rounded-full z-0 pointer-events-none" />
          </div>
        </div>
      </section>

      {/* ═══ USE CASES — 3D isometric floating platforms ═══ */}
      <section className="py-32">
        <div className="max-w-7xl mx-auto px-8">
          <h2 className="font-headline text-center text-4xl font-black mb-16 reveal-up">Built for the Elite</h2>
          <div className="iso-grid grid grid-cols-2 md:grid-cols-4 gap-4">
            {[
              { i: 'person_outline', t: 'Founders', c: 'group-hover:text-tertiary', b: 'hover:border-tertiary/30', glow: 'group-hover:shadow-[0_0_30px_rgba(0,219,233,0.1)]' },
              { i: 'brush', t: 'Studios', c: 'group-hover:text-primary', b: 'hover:border-primary/30', glow: 'group-hover:shadow-[0_0_30px_rgba(46,91,255,0.1)]' },
              { i: 'rocket', t: 'Launches', c: 'group-hover:text-secondary', b: 'hover:border-secondary/30', glow: 'group-hover:shadow-[0_0_30px_rgba(211,187,255,0.1)]' },
              { i: 'diamond', t: 'Luxury', c: 'group-hover:text-tertiary', b: 'hover:border-tertiary/30', glow: 'group-hover:shadow-[0_0_30px_rgba(0,219,233,0.1)]' },
              { i: 'album', t: 'Drops', c: 'group-hover:text-primary', b: 'hover:border-primary/30', glow: 'group-hover:shadow-[0_0_30px_rgba(46,91,255,0.1)]' },
              { i: 'campaign', t: 'Agencies', c: 'group-hover:text-secondary', b: 'hover:border-secondary/30', glow: 'group-hover:shadow-[0_0_30px_rgba(211,187,255,0.1)]' },
              { i: 'contact_page', t: 'Portfolios', c: 'group-hover:text-tertiary', b: 'hover:border-tertiary/30', glow: 'group-hover:shadow-[0_0_30px_rgba(0,219,233,0.1)]' },
              { i: 'business_center', t: 'Brands', c: 'group-hover:text-primary', b: 'hover:border-primary/30', glow: 'group-hover:shadow-[0_0_30px_rgba(46,91,255,0.1)]' },
            ].map(u => (
              <div key={u.t} className={`iso-platform p-8 bg-surface-container-low border border-outline-variant/10 rounded-lg ${u.b} ${u.glow} transition-all text-center group`}>
                <span className={`material-symbols-outlined mb-4 text-zinc-600 ${u.c} block text-3xl transition-colors`}>{u.i}</span>
                <h6 className="font-bold text-sm uppercase tracking-widest">{u.t}</h6>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ═══ TESTIMONIALS — 3D assembling cards ═══ */}
      <section className="py-32 bg-surface-dim overflow-hidden">
        <div className="max-w-7xl mx-auto px-8">
          <h2 className="font-headline text-center text-4xl font-black mb-16 reveal-up">Why Z-Level</h2>
          {/* Honest product promises — no fabricated testimonials. Swap in real
              customer quotes here once you have them (see the gallery, Sprint 4). */}
          <div className="testi-3d grid md:grid-cols-3 gap-12">
            {[
              { icon: 'preview', title: 'See it before you pay', body: 'An editable plan and keyframe approval before any costly generation — you never eat a bad one-shot.', color: 'text-tertiary' },
              { icon: 'code', title: 'Real, exportable code', body: 'Static HTML or a full Next.js project, push to GitHub, or publish to a custom domain. Your site, your code.', color: 'text-primary' },
              { icon: 'movie', title: 'Cinematic, not flat', body: 'Scroll-driven motion from Imagen keyframes and Veo video — depth and pacing a flat template can’t fake.', color: 'text-secondary' },
            ].map(t => (
              <div key={t.title} className="testi-card flex flex-col gap-5 p-8 glass-panel border border-outline-variant/5 rounded-xl">
                <span className={`material-symbols-outlined ${t.color} text-3xl`}>{t.icon}</span>
                <h3 className="font-headline text-xl font-bold">{t.title}</h3>
                <p className="font-body text-[15px] leading-relaxed text-zinc-400">{t.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ═══ PRICING — 3D holographic pillars ═══ */}
      <section id="pricing" className="py-32">
        <div className="max-w-7xl mx-auto px-8">
          <div className="text-center mb-20">
            <h2 className="font-headline text-5xl font-black mb-4 reveal-up">Invest in the Third Dimension</h2>
            <p className="text-zinc-500">Monthly credits to build and edit — a full cinematic site is 20 credits, spend yours however you like. Native 1080p and true 3D depth on every plan. Cancel anytime.</p>
          </div>
          <div className="pricing-3d grid md:grid-cols-2 xl:grid-cols-4 gap-6">
            {SUBSCRIPTION_PLANS.map((plan, i) => {
              // Pillar styling by position; sites/credits/prices/features come
              // from the shared SUBSCRIPTION_PLANS so the homepage matches
              // billing + checkout.
              const style = [
                { cls: 'border-outline-variant/10', btn: 'border border-outline-variant/20 hover:bg-white/5' },
                { cls: 'border-outline-variant/10', btn: 'border border-outline-variant/20 hover:bg-white/5' },
                { cls: 'border-tertiary/20 bloom-tertiary', btn: 'bg-tertiary text-on-tertiary', badge: 'Most Popular', badgeCls: 'bg-tertiary text-on-tertiary' },
                { cls: 'border-primary/20 bloom-primary', btn: 'bg-primary text-on-primary', badge: 'Agencies', badgeCls: 'bg-primary text-on-primary' },
              ][i] as { cls: string; btn: string; badge?: string; badgeCls?: string }
              return {
                name: plan.name,
                credits: `${plan.creditsPerMonth} credits`,
                price: `$${plan.priceUsd}`,
                items: plan.features,
                cta: 'Subscribe',
                cls: style.cls, btn: style.btn, badge: style.badge, badgeCls: style.badgeCls,
                featured: plan.popular,
              }
            }).map(p => (
              <div key={p.name} className={`pricing-pillar ${p.featured ? 'pricing-pillar--featured' : ''} p-8 bg-surface-container-low border ${p.cls} rounded-xl flex flex-col justify-between relative overflow-visible`}>
                {p.badge && <div className={`absolute top-4 right-4 ${p.badgeCls} text-[8px] font-black px-2 py-1 rounded uppercase z-10`}>{p.badge}</div>}
                {p.featured && <div className="pricing-spotlight" />}
                <div>
                  <h4 className="font-headline text-xl font-bold mb-2">{p.name}</h4>
                  <div className="flex items-baseline gap-2 mb-2"><span className="text-4xl font-black">{p.price}</span><span className="text-zinc-500 text-sm">/month</span></div>
                  <div className="text-xl font-bold mb-8">{p.credits}<span className="text-sm text-zinc-500 font-medium"> / month</span></div>
                  <ul className="space-y-3 text-[13px] text-zinc-400">
                    {p.items.map(i => <li key={i} className="flex items-start gap-2"><span className="material-symbols-outlined text-xs text-tertiary mt-0.5">check_circle</span> <span>{i}</span></li>)}
                  </ul>
                </div>
                <button onClick={() => router.push('/billing')} className={`mt-10 w-full py-4 rounded font-bold text-xs uppercase tracking-widest active:scale-95 transition-all ${p.btn}`}>{p.cta}</button>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ═══ FAQ — 3D hinge-fold accordion ═══ */}
      <section className="py-32 bg-surface-dim">
        <div className="max-w-3xl mx-auto px-8">
          <h2 className="font-headline text-center text-4xl font-black mb-16 italic reveal-up">System Queries</h2>
          <div className="faq-3d space-y-4" style={{ perspective: '800px', transformStyle: 'preserve-3d' }}>
            {[
              { q: 'Can I export the code?', a: 'Yes. Download as static HTML + CSS + JS. All site performance is pre-bundled for high-speed delivery.' },
              { q: 'Is it mobile responsive?', a: 'Absolutely. Z-Level uses a responsive system where layouts automatically adapt for mobile viewports while maintaining cinematic quality.' },
              { q: 'Do I need 3D design skills?', a: 'Zero skills required. Our AI acts as the architect and developer. You just act as the visionary director.' },
              { q: 'What makes Z-Level different from Framer or Webflow?', a: 'Z-Level generates sites with true 3D depth, cinematic lighting, and scroll-driven spatial effects. Traditional builders create flat pages — we create environments.' },
              { q: 'Can I use my own domain?', a: 'Yes. Pro and Studio plans support custom domain connections with automatic SSL provisioning and global CDN distribution.' },
            ].map(f => (
              <details key={f.q} className="group glass-panel rounded-lg border border-outline-variant/10 overflow-hidden">
                <summary className="list-none p-6 flex justify-between items-center cursor-pointer font-bold text-on-surface-variant hover:text-white transition-colors">
                  {f.q}
                  <span className="material-symbols-outlined group-open:rotate-180 transition-transform duration-300">expand_more</span>
                </summary>
                <div className="faq-answer p-6 pt-0 text-sm text-zinc-500 leading-relaxed">{f.a}</div>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* ═══ CTA — 3D extruded text + video bg + particle overlay ═══ */}
      <section className="relative py-40 overflow-hidden text-center">
        <div className="absolute inset-0 z-0 overflow-hidden">
          {/* Video background layer */}
          <video autoPlay loop muted playsInline className="absolute inset-0 w-full h-full object-cover opacity-30" src="/waves-bg.mp4" />
          {/* Particle overlay on top of video */}
          <canvas id="cta-particles" className="absolute inset-0 w-full h-full" style={{ mixBlendMode: 'screen' }} />
          <script dangerouslySetInnerHTML={{ __html: `(function(){
            var c=document.getElementById('cta-particles');if(!c)return;
            var x=c.getContext('2d'),t=0,mx=0.5,my=0.5;
            var pts=[];for(var i=0;i<60;i++){pts.push({x:Math.random(),y:Math.random(),vx:(Math.random()-0.5)*0.0003,vy:(Math.random()-0.5)*0.0003,size:Math.random()*1.5+0.5,alpha:Math.random()*0.3+0.1,color:Math.random()>0.5?'184,195,255':'46,91,255'});}
            c.addEventListener('mousemove',function(e){var r=c.getBoundingClientRect();mx=(e.clientX-r.left)/r.width;my=(e.clientY-r.top)/r.height;});
            function draw(){
              t++;var par=c.parentElement;if(!par)return;var w=par.offsetWidth,h=par.offsetHeight,dpr=devicePixelRatio||1;
              if(c.width!==w*dpr){c.width=w*dpr;c.height=h*dpr;c.style.width=w+'px';c.style.height=h+'px';x.setTransform(dpr,0,0,dpr,0,0);}
              x.clearRect(0,0,w,h);
              for(var i=0;i<pts.length;i++){var p=pts[i];
                var dx=p.x-mx,dy=p.y-my,dist=Math.sqrt(dx*dx+dy*dy);
                var push=dist<0.2?(0.2-dist)*0.002:0;
                p.x+=p.vx+dx*push;p.y+=p.vy+dy*push;
                if(p.x<0)p.x=1;if(p.x>1)p.x=0;if(p.y<0)p.y=1;if(p.y>1)p.y=0;
                var px=p.x*w,py=p.y*h;
                var grd=x.createRadialGradient(px,py,0,px,py,p.size*4);
                grd.addColorStop(0,'rgba('+p.color+','+(p.alpha*0.6)+')');grd.addColorStop(1,'transparent');
                x.fillStyle=grd;x.fillRect(px-p.size*4,py-p.size*4,p.size*8,p.size*8);
                x.beginPath();x.arc(px,py,p.size,0,6.283);x.fillStyle='rgba('+p.color+','+p.alpha+')';x.fill();
              }
              for(var i=0;i<pts.length;i++){for(var j=i+1;j<pts.length;j++){
                var pi2=pts[i],pj=pts[j];var ddx=(pi2.x-pj.x)*w,ddy=(pi2.y-pj.y)*h;var d=Math.sqrt(ddx*ddx+ddy*ddy);
                if(d<100){x.strokeStyle='rgba(184,195,255,'+(0.06*(1-d/100))+')';x.lineWidth=0.3;x.beginPath();x.moveTo(pi2.x*w,pi2.y*h);x.lineTo(pj.x*w,pj.y*h);x.stroke();}
              }}
              requestAnimationFrame(draw);
            }
            requestAnimationFrame(draw);
          })();`}} />
          <div className="absolute inset-0 bg-gradient-to-t from-[#131314] via-transparent to-[#131314]/80" />
        </div>
        <div className="relative z-10 max-w-4xl mx-auto px-8">
          <h2 className="font-headline text-5xl md:text-7xl font-black mb-8 leading-[0.9] tracking-tighter reveal-up text-3d-extrude">Build your next site on a <span className="italic text-primary">higher plane.</span></h2>
          <p className="text-zinc-400 text-lg mb-12 max-w-xl mx-auto">Join thousands of architects of the new web. No credit card required to start your first vision.</p>
          <div className="flex flex-col md:flex-row gap-4 justify-center" style={{ transform: 'translateZ(20px)' }}>
            <button onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} className="magnetic-btn bg-primary text-on-primary font-black px-10 py-5 rounded text-sm uppercase tracking-[0.2em] active:scale-95 transition-all bloom-primary shadow-[0_12px_40px_rgba(46,91,255,0.3)]">Start Building Now</button>
            <button onClick={() => router.push('/signup')} className="magnetic-btn bg-surface-container-high text-tertiary font-black px-10 py-5 rounded text-sm uppercase tracking-[0.2em] border border-tertiary/10 active:scale-95 transition-all shadow-[0_12px_40px_rgba(0,0,0,0.3)]">Get Started Free</button>
          </div>
        </div>
      </section>

      {/* ═══ FOOTER — 3D recessed surface ═══ */}
      <footer className="footer-recessed bg-zinc-950 w-full py-20 px-8 border-t border-zinc-800/20 relative">
        <div className="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/60 to-transparent pointer-events-none" />
        <div className="max-w-7xl mx-auto grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-12 relative z-10">
          <div className="col-span-2">
            <div className="text-xl font-black text-zinc-100 font-headline mb-6">Z-Level</div>
            <p className="text-zinc-500 text-sm max-w-xs mb-8">Architecting the future of the dimensional web through artificial intelligence and spatial design.</p>
          </div>
          {[
            { t: 'Product', l: [{ n: 'Features', h: '#bento-grid' }, { n: 'Showcase', h: '#showcase' }, { n: 'Pricing', h: '#pricing' }] },
            { t: 'Use Cases', l: [{ n: 'Agencies', h: '#how' }, { n: 'Founders', h: '#how' }, { n: 'Studios', h: '#how' }, { n: 'E-commerce', h: '#how' }] },
            { t: 'Resources', l: [{ n: 'Support', h: 'mailto:support@zlevel.ai' }] },
            { t: 'Legal', l: [{ n: 'Privacy', h: '/privacy' }, { n: 'Terms', h: '/terms' }] },
          ].map(col => (
            <div key={col.t}>
              <h6 className="font-bold text-zinc-100 text-xs uppercase tracking-widest mb-6">{col.t}</h6>
              <ul className="space-y-4 text-sm tracking-wide" style={{ transformStyle: 'preserve-3d' }}>
                {col.l.map(l => <li key={l.n}><a className="footer-link-3d text-zinc-500" href={l.h}>{l.n}</a></li>)}
              </ul>
            </div>
          ))}
        </div>
        <div className="max-w-7xl mx-auto mt-20 pt-8 border-t border-zinc-800/20 text-center relative z-10">
          <p className="text-zinc-500 text-[10px] uppercase tracking-widest">&copy; 2026 Z-Level Spatial Architect. All rights reserved.</p>
        </div>
      </footer>
    </div>
  )
}
