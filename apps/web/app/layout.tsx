import type { Metadata } from 'next'
import { PostHogProvider } from '@/components/PostHogProvider'
import { DotGrid } from '@/components/DotGrid'
import './globals.css'

const APP_URL = process.env.NEXT_PUBLIC_APP_URL || 'https://zlevel.app'
const DESCRIPTION = 'Turn a prompt into a cinematic, scroll-driven 3D website — with real, exportable code.'

export const metadata: Metadata = {
  metadataBase: new URL(APP_URL),
  title: { default: 'Z-Level — Cinematic AI Website Engine', template: '%s · Z-Level' },
  description: DESCRIPTION,
  applicationName: 'Z-Level',
  keywords: ['AI website builder', '3D website', 'cinematic website', 'scroll animation', 'landing page generator'],
  openGraph: {
    title: 'Z-Level — Cinematic AI Website Engine',
    description: DESCRIPTION,
    url: APP_URL,
    siteName: 'Z-Level',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Z-Level — Cinematic AI Website Engine',
    description: DESCRIPTION,
  },
  // Next auto-links app/opengraph-image.tsx, app/icon.svg, and app/manifest.ts.
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" className="dark">
      <head>
        <link href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@300;400;500;600;700;900&family=Manrope:wght@200;300;400;500;600;700;800&family=Inter:wght@100;200;300;400;500;600;700;800;900&family=Marcellus&display=swap" rel="stylesheet" />
        <link href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200&display=swap" rel="stylesheet" />
        <script type="module" src="https://unpkg.com/@splinetool/viewer@1.9.82/build/spline-viewer.js" async />
      </head>
      <body>
        <DotGrid />
        <PostHogProvider>{children}</PostHogProvider>
        <script dangerouslySetInnerHTML={{ __html: `
        // ═══ 1. SCROLL REVEALS ═══
        (function(){
          function initReveals(){
            var els=document.querySelectorAll('.reveal-up,.reveal-3d');
            var obs=new IntersectionObserver(function(entries){
              entries.forEach(function(e){
                if(e.isIntersecting){
                  var d=parseFloat(e.target.getAttribute('data-delay')||'0');
                  if(d)e.target.style.transitionDelay=d+'s';
                  e.target.classList.add('visible');
                  obs.unobserve(e.target);
                }
              });
            },{threshold:0.08,rootMargin:'-30px'});
            els.forEach(function(el){obs.observe(el)});
          }
          // Run on load and after navigation
          if(document.readyState==='complete')initReveals();
          else addEventListener('load',initReveals);
          // Re-init on route change (Next.js)
          var mo=new MutationObserver(function(){setTimeout(initReveals,100)});
          mo.observe(document.body,{childList:true,subtree:false});
        })();

        // ═══ 2. HOVER TILT ON CARDS ═══
        (function(){
          function initTilt(){
            document.querySelectorAll('.tilt-card').forEach(function(card){
              if(card._tiltBound)return;card._tiltBound=true;
              card.addEventListener('mousemove',function(e){
                var rect=card.getBoundingClientRect();
                var x=(e.clientX-rect.left)/rect.width-0.5;
                var y=(e.clientY-rect.top)/rect.height-0.5;
                card.style.transform='perspective(600px) rotateY('+x*12+'deg) rotateX('+(-y*12)+'deg) scale(1.02)';
              });
              card.addEventListener('mouseleave',function(){
                card.style.transform='perspective(600px) rotateY(0) rotateX(0) scale(1)';
              });
            });
          }
          if(document.readyState==='complete')initTilt();else addEventListener('load',initTilt);
          new MutationObserver(function(){setTimeout(initTilt,100)}).observe(document.body,{childList:true,subtree:false});
        })();

        // ═══ 3. ANIMATED COUNTERS ═══
        (function(){
          function initCounters(){
            var els=document.querySelectorAll('.count-up');
            var obs=new IntersectionObserver(function(entries){
              entries.forEach(function(e){
                if(!e.isIntersecting)return;
                var el=e.target;
                var target=parseFloat(el.getAttribute('data-target')||'0');
                var suffix=el.getAttribute('data-suffix')||'';
                var dec=target%1!==0?1:0;
                var start=performance.now(),dur=2000;
                function step(now){
                  var p=Math.min(1,(now-start)/dur);
                  var ep=1-Math.pow(1-p,4);
                  el.textContent=(target*ep).toFixed(dec)+suffix;
                  if(p<1)requestAnimationFrame(step);
                }
                requestAnimationFrame(step);
                obs.unobserve(el);
              });
            },{threshold:0.3});
            els.forEach(function(el){obs.observe(el)});
          }
          if(document.readyState==='complete')initCounters();else addEventListener('load',initCounters);
          new MutationObserver(function(){setTimeout(initCounters,100)}).observe(document.body,{childList:true,subtree:false});
        })();

        // ═══ 4. SMOOTH NAV BLUR ON SCROLL ═══
        (function(){
          function initNav(){
            var nav=document.querySelector('header.fixed');
            if(!nav)return;
            addEventListener('scroll',function(){
              var s=Math.min(scrollY/300,1);
              nav.style.backgroundColor='rgba(9,9,11,'+(0.4+s*0.5)+')';
              nav.style.backdropFilter='blur('+(12+s*20)+'px)';
              nav.style.webkitBackdropFilter='blur('+(12+s*20)+'px)';
              nav.style.borderBottom=s>0.1?'1px solid rgba(255,255,255,0.05)':'none';
            },{passive:true});
          }
          if(document.readyState==='complete')initNav();else addEventListener('load',initNav);
        })();

        // ═══ 5. MAGNETIC BUTTONS ═══
        (function(){
          function initMagnetic(){
            document.querySelectorAll('.magnetic-btn').forEach(function(btn){
              if(btn._magBound)return;btn._magBound=true;
              btn.addEventListener('mousemove',function(e){
                var rect=btn.getBoundingClientRect();
                var cx=rect.left+rect.width/2;
                var cy=rect.top+rect.height/2;
                var dx=(e.clientX-cx)*0.25;
                var dy=(e.clientY-cy)*0.25;
                btn.style.transform='translate('+dx+'px,'+dy+'px)';
              });
              btn.addEventListener('mouseleave',function(){
                btn.style.transform='translate(0,0)';
              });
            });
          }
          if(document.readyState==='complete')initMagnetic();else addEventListener('load',initMagnetic);
          new MutationObserver(function(){setTimeout(initMagnetic,100)}).observe(document.body,{childList:true,subtree:false});
        })();

        // ═══ 6. TYPING ANIMATION ═══
        (function(){
          var prompts=['A brutalist fashion portfolio for a Neo-Tokyo designer...','Luxury perfume brand with dark cinematic atmosphere...','AI startup with cosmic gradients and glass UI...','Tesla product launch with industrial lighting...'];
          var pi=0,ci=0,deleting=false,pauseTime=0;
          function initTyping(){
            var input=document.querySelector('input[placeholder*="brutalist"]');
            if(!input||input._typeBound)return;input._typeBound=true;
            // Only type when input is empty and not focused
            function tick(){
              if(document.activeElement===input||input.value!==''){
                setTimeout(tick,500);return;
              }
              var current=prompts[pi];
              if(!deleting){
                input.setAttribute('placeholder',current.substring(0,ci));
                ci++;
                if(ci>current.length){deleting=true;pauseTime=2000;}
                setTimeout(tick,deleting?pauseTime:50+Math.random()*30);
              }else{
                ci--;
                input.setAttribute('placeholder',current.substring(0,ci));
                if(ci===0){deleting=false;pi=(pi+1)%prompts.length;}
                setTimeout(tick,ci===0?500:25);
              }
            }
            setTimeout(tick,1500);
          }
          if(document.readyState==='complete')initTyping();else addEventListener('load',initTyping);
          new MutationObserver(function(){setTimeout(initTyping,200)}).observe(document.body,{childList:true,subtree:false});
        })();

        // ═══ 7. BENTO 3D MOUSE TRACKING ═══
        (function(){
          function initBento(){
            var grid=document.getElementById('bento-grid');
            if(!grid||grid._bentoBound)return;grid._bentoBound=true;
            grid.addEventListener('mousemove',function(e){
              var rect=grid.getBoundingClientRect();
              var x=(e.clientX-rect.left)/rect.width-0.5;
              var y=(e.clientY-rect.top)/rect.height-0.5;
              grid.style.transform='perspective(1200px) rotateY('+x*4+'deg) rotateX('+(-y*4)+'deg)';
            });
            grid.addEventListener('mouseleave',function(){
              grid.style.transform='perspective(1200px) rotateY(0) rotateX(0)';
              grid.style.transition='transform 0.6s ease-out';
              setTimeout(function(){grid.style.transition='';},600);
            });
          }
          if(document.readyState==='complete')initBento();else addEventListener('load',initBento);
          new MutationObserver(function(){setTimeout(initBento,100)}).observe(document.body,{childList:true,subtree:false});
        })();

        // ═══ 8. PARALLAX SCENE (Beyond Templates) ═══
        (function(){
          function initParallax(){
            var scene=document.getElementById('parallax-beyond');
            if(!scene||scene._paraBound)return;scene._paraBound=true;
            var layers=scene.querySelectorAll('.parallax-layer');
            scene.addEventListener('mousemove',function(e){
              var rect=scene.getBoundingClientRect();
              var x=(e.clientX-rect.left)/rect.width-0.5;
              var y=(e.clientY-rect.top)/rect.height-0.5;
              layers.forEach(function(layer){
                var depth=parseFloat(layer.getAttribute('data-depth')||'0.1');
                var moveX=x*depth*80;
                var moveY=y*depth*80;
                layer.style.transform='translate3d('+moveX+'px,'+moveY+'px,0)';
              });
            });
            scene.addEventListener('mouseleave',function(){
              layers.forEach(function(layer){
                layer.style.transform='translate3d(0,0,0)';
              });
            });
          }
          if(document.readyState==='complete')initParallax();else addEventListener('load',initParallax);
          new MutationObserver(function(){setTimeout(initParallax,100)}).observe(document.body,{childList:true,subtree:false});
        })();

        // ═══ 9. TESTIMONIAL + BOOK-TURN ASSEMBLY OBSERVER ═══
        (function(){
          function initAssembly(){
            var els=document.querySelectorAll('.testi-card,.book-turn-in');
            var obs=new IntersectionObserver(function(entries){
              entries.forEach(function(e){
                if(e.isIntersecting){
                  e.target.classList.add('visible');
                  obs.unobserve(e.target);
                }
              });
            },{threshold:0.15,rootMargin:'-40px'});
            els.forEach(function(el){if(!el.classList.contains('visible'))obs.observe(el)});
          }
          if(document.readyState==='complete')initAssembly();else addEventListener('load',initAssembly);
          new MutationObserver(function(){setTimeout(initAssembly,100)}).observe(document.body,{childList:true,subtree:false});
        })();`}} />
      </body>
    </html>
  )
}

// PostHogProvider wraps children inside <body> above. Anything that needs to
// render outside of it (rare) can go directly inside <body>.
