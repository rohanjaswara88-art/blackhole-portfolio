import { useLayoutEffect, useRef } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { createGenie } from '../lib/genie'
import BlackHole from './BlackHole'
import ProjectVisual from './ProjectVisual'
import { journey } from '../lib/journey'
import { about, projects, skills, steps, resume, contact, profile } from '../content'

// Camera keyframes along the 0..100 timeline: [at, distance, elevation°, azimuth, roll, lx]
// lx frames the hole off-centre so it always sits opposite the text.
const PATH = [
  [0, 37, 11, 0.25, 0.5, 0],
  [10, 34, 10.5, 0.4, 0.46, 0],
  [13, 33, 9, 0.6, 0.4, 0.8],
  [25, 29, 8, 0.75, 0.34, 0.8],
  [29, 26.5, 7, 0.95, 0.28, -0.9],
  [56, 22, 5.5, 1.3, 0.2, -0.9],
  [59, 21, 5, 1.4, 0.18, 0.8],
  [66, 19, 4.5, 1.5, 0.16, 0.8],
  [69, 16, 4, 1.65, 0.14, -0.7],
  [77, 15, 3.6, 1.8, 0.12, -0.7],
  [80, 17, 5, 1.95, 0.1, 0.7],
  [88, 19, 7, 2.2, 0.07, 0.7],
  [91, 26, 10.5, 2.4, 0.05, 0],
  [100, 38, 12, 2.7, 0.04, 0],
]

const SCENES = [
  ['.s-about', 13, 12],
  ['.s-skills', 59, 8],
  ['.s-process', 69, 9],
  ['.s-resume', 80, 9],
]

export default function Journey({ ready }) {
  const root = useRef()

  useLayoutEffect(() => {
    const mm = gsap.matchMedia()
    const ctx = gsap.context(() => {
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        const el = root.current
        gsap.set(journey, { D: 37, el: 11, az: 0.25, roll: 0.5, lx: 0, ly: 0.06, exposure: 1 })
        gsap.set('.scene', { autoAlpha: 0 })

        const tl = gsap.timeline({
          defaults: { ease: 'none' },
          scrollTrigger: { trigger: el, start: 'top top', end: 'bottom bottom', scrub: 1.6, invalidateOnRefresh: true },
        })
        tl.set({}, {}, 100)

        // camera: glide through the keyframes
        for (let i = 1; i < PATH.length; i++) {
          const t0 = PATH[i - 1][0]
          const [t1, D, e, a, r, lx] = PATH[i]
          tl.to(journey, { D, el: e, az: a, roll: r, lx, duration: t1 - t0, ease: 'sine.inOut' }, t0)
        }
        tl.to(journey, { ly: 0, duration: 9, ease: 'sine.inOut' }, 3)
        tl.to(journey, { ly: 0.26, exposure: 0.85, duration: 9, ease: 'sine.inOut' }, 91)

        // Genie: content pours out of the black hole into place, and is drawn back in when you leave.
        const genie = createGenie(el.querySelector('.stage'), el.querySelector('.hole-glow'))
        // A whole chapter funnels out of the hole as one piece (like a window leaving the Dock);
        // its lines then settle in one by one, and the chapter is drawn back in when you leave.
        const scene = (sel, at, len) => {
          const s = el.querySelector(sel)
          const body = s.querySelector('.gn-scene')
          const out1 = at + len - 0.2
          tl.set(s, { autoAlpha: 1 }, at)
          tl.set(s, { pointerEvents: 'auto' }, at + 1)
          genie.add(body, at, at + 4.2, out1 - 3.6, out1)
          tl.set(s,{ autoAlpha: 0, pointerEvents: 'none' }, at + len)
        }
        SCENES.forEach(([sel, at, len]) => scene(sel, at, len))

        // work: a deck of glass project cards slides across as you scroll
        const work = el.querySelector('.s-work')
        const deck = work.querySelector('.deck')
        const track = work.querySelector('.track')
        tl.set(work, { autoAlpha: 1, pointerEvents: 'auto' }, 27)
        // the heading, counter and the whole deck each pour out of the hole, then fall back in
        genie.add(work.querySelector('.work-head'), 27, 31, 54.4, 57.9, 6, true, 52.4)
        genie.add(deck, 28, 33, 54.4, 57.8, 8, true, 52)
        // Cover-flow: the card at the centre of the deck is large and bright; the others turn away into depth.
        const wraps = gsap.utils.toArray('.pc-wrap', work)
        const countNow = work.querySelector('.wc-now')
        let activeIdx = -1
        const geom = () => {
          const w = wraps[0].offsetWidth, step = w + 22
          return { step, x0: deck.clientWidth / 2 - w / 2 }
        }
        const coverflow = () => {
          const g = geom()
          const f = (g.x0 - gsap.getProperty(track, 'x')) / g.step     // fractional index of the centred card
          let best = 0
          wraps.forEach((wp, i) => {
            const d = i - f, ad = Math.abs(d)
            if (ad < Math.abs(best - f)) best = i
            gsap.set(wp, { rotateY: -d * 26, z: -Math.min(ad, 2.5) * 110, scale: 1.04 - Math.min(ad, 2.5) * 0.075, opacity: 1 - Math.min(ad, 2) * 0.38, zIndex: 20 - Math.round(ad * 2) })
            wp.style.setProperty('--px', `${(-d * 18).toFixed(1)}px`)
          })
          if (best !== activeIdx) {
            activeIdx = best
            wraps.forEach((wp, i) => wp.classList.toggle('on', i === best))
            countNow.textContent = String(best + 1).padStart(2, '0')
            gsap.fromTo(countNow, { yPercent: 40, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 0.5, ease: 'power3.out', overwrite: true })
          }
        }
        tl.fromTo(track, { x: () => geom().x0 }, { x: () => geom().x0 - (wraps.length - 1) * geom().step, duration: 18.5, ease: 'none' }, 33)
        tl.fromTo(work.querySelector('.deck-prog i'), { scaleX: 0 }, { scaleX: 1, duration: 18.5, ease: 'none' }, 33)
        tl.set(work, { autoAlpha: 0, pointerEvents: 'none' }, 58)
        tl.set('.s-work', { autoAlpha: 0 }, 0)

        // hero fades as the journey starts; contact stays to the end
        tl.to('.hero', { autoAlpha: 0, y: -60, duration: 5 }, 4)
        const c = el.querySelector('.s-contact')
        tl.set(c, { autoAlpha: 1, pointerEvents: 'auto' }, 91)
        genie.add(c.querySelector('.gn-scene'), 91, 95.4)

        // side rail: how far we have descended
        const rail = el.querySelector('.rail-fill')
        const num = el.querySelector('.rail-num')
        const stage = el.querySelector('.stage')
        const measure = () => { coverflow(); genie.measure(); genie.update(tl.time(), stage.clientWidth, stage.clientHeight) }
        measure()
        ScrollTrigger.addEventListener('refresh', measure)
        document.fonts?.ready.then(measure)
        tl.eventCallback('onUpdate', () => {
          const now = tl.time()
          genie.update(now, stage.clientWidth, stage.clientHeight)
          if (now > 26 && now < 59) coverflow()
          rail.style.transform = `scaleY(${tl.progress()})`
          num.textContent = journey.D.toFixed(1)
        })

        journey.jump = (u) => el.offsetTop + (u / 100) * (el.offsetHeight - window.innerHeight)
        return () => {
          journey.jump = null
          ScrollTrigger.removeEventListener('refresh', measure)
          genie.destroy()
        }
      })

      // glass cards lean toward the cursor and follow it with a soft spotlight
      mm.add('(hover: hover) and (prefers-reduced-motion: no-preference)', () => {
        const cleanups = gsap.utils.toArray('.tilt').map((card) => {
          const move = (e) => {
            const r = card.getBoundingClientRect()
            const x = (e.clientX - r.left) / r.width - 0.5
            const y = (e.clientY - r.top) / r.height - 0.5
            gsap.to(card, { rotateY: x * 9, rotateX: -y * 9, transformPerspective: 900, duration: 0.5, ease: 'power3' })
            card.style.setProperty('--mx', `${(x + 0.5) * 100}%`)
            card.style.setProperty('--my', `${(y + 0.5) * 100}%`)
          }
          const leave = () => gsap.to(card, { rotateY: 0, rotateX: 0, duration: 0.9, ease: 'power3' })
          card.addEventListener('pointermove', move)
          card.addEventListener('pointerleave', leave)
          return () => { card.removeEventListener('pointermove', move); card.removeEventListener('pointerleave', leave) }
        })
        return () => cleanups.forEach((f) => f())
      })
    }, root)
    return () => {
      mm.revert()
      ctx.revert()
    }
  }, [])

  // Opening title reveal once the preloader is gone.
  useLayoutEffect(() => {
    if (!ready) return
    gsap.fromTo('.hero [data-in]', { yPercent: 105, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 1.8, stagger: 0.14, ease: 'expo.out' })
    gsap.fromTo('.hero-foot > *, .hero-pill', { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 1.2, stagger: 0.12, delay: 1.0, ease: 'power3.out' })
  }, [ready])

  return (
    <section id="journey" ref={root} className="journey">
      <div className="stage">
        <BlackHole />
        <div className="hole-glow" aria-hidden="true" />

        {/* hero */}
        <div className="hero">
          <p className="kicker"><span data-in>Portfolio — MMXXVI</span></p>
          <h1 className="hero-name" aria-label={profile.name}>
            <span className="mask"><span data-in>Rohan</span></span>
            <span className="mask"><span data-in><em>Jaswara</em></span></span>
          </h1>
          <p className="hero-tag"><span className="mask"><span data-in>{profile.tagline}</span></span></p>
          <div className="hero-pill glass-pill"><i className="pulse" />{profile.open}</div>
          <div className="hero-foot">
            <p>{profile.role}</p>
            <p className="dim">Scroll to descend ↓</p>
          </div>
        </div>

        {/* 01 about */}
        <section className="scene s-about">
          <div className="gn-scene">
          <p className="kicker" data-r>01 — About</p>
          <p className="eyebrow" data-r>{about.kicker}</p>
          <h2 className="lead" data-r>{about.lead}</h2>
          {about.body.map((t, i) => <p key={i} className="body" data-r>{t}</p>)}
          <div className="stats" data-r>
            {about.stats.map((s) => (
              <div key={s.l} className="stat glass"><b>{s.n}</b><span>{s.l}</span></div>
            ))}
          </div>
          </div>
        </section>

        {/* 02 selected work */}
        <section className="scene s-work">
          <div className="work-head">
            <p className="kicker" data-r>02 — Selected work</p>
            <h2 className="work-title" data-r>Things I&apos;ve <em>shipped.</em></h2>
            <div className="work-count" data-r><b className="wc-now">01</b><span>/ {String(projects.length).padStart(2, '0')}</span></div>
          </div>
          <div className="deck">
            <div className="track">
              {projects.map((p) => (
                <div key={p.key} className="pc-wrap"><article className="pcard glass tilt">
                  <ProjectVisual id={p.key} />
                  <div className="pc-top"><span className="pc-no">{p.no}</span><span className="pc-year">{p.year}</span></div>
                  <h3>{p.title}</h3>
                  <p className="pc-tag">{p.tag}</p>
                  <p className="pc-text">{p.text}</p>
                  <ul className="chips">{p.stack.map((s, i) => <li key={s} style={{ '--i': i }}>{s}</li>)}</ul>
                  <div className="pc-foot">
                    <span className="pc-stat">{p.stat}</span>
                    <span className="pc-links">
                      {p.live && <a href={p.live} target="_blank" rel="noreferrer" data-cursor="view" data-label="Live">Live ↗</a>}
                      {p.code && <a href={p.code} target="_blank" rel="noreferrer" data-cursor="grow">Code</a>}
                    </span>
                  </div>
                </article></div>
              ))}
            </div>
            <div className="deck-prog" aria-hidden="true"><i /></div>
          </div>
        </section>

        {/* 03 skills */}
        <section className="scene s-skills">
          <div className="gn-scene">
          <p className="kicker" data-r>03 — Craft</p>
          <h2 className="work-title" data-r>Tools <em>I use.</em></h2>
          <div className="skill-grid">
            {skills.map((g) => (
              <div key={g.title} className="skill-tile glass tilt" data-r>
                <h3>{g.title}</h3>
                <ul className="chips">{g.items.map((s) => <li key={s}>{s}</li>)}</ul>
              </div>
            ))}
          </div>
          <p className="learning" data-r>{resume.learning}</p>
          </div>
        </section>

        {/* 04 process */}
        <section className="scene s-process">
          <div className="gn-scene">
          <p className="kicker" data-r>04 — How I work</p>
          <h2 className="work-title" data-r>Idea to launch, <em>by hand.</em></h2>
          <div className="steps3">
            {steps.map((s) => (
              <div key={s.no} className="step-card glass tilt" data-r>
                <span className="st-no">{s.no}</span>
                <h3>{s.title}</h3>
                <p>{s.text}</p>
              </div>
            ))}
          </div>
          </div>
        </section>

        {/* 05 resume */}
        <section className="scene s-resume">
          <div className="gn-scene">
          <p className="kicker" data-r>05 — {resume.kicker}</p>
          <h2 className="work-title" data-r>The short <em>version.</em></h2>
          <div className="resume-card glass" data-r>
            <div className="rc-col">
              <p className="rc-label">Education</p>
              <p className="rc-big">{resume.education.degree}</p>
              <p className="rc-sub">{resume.education.school} · {resume.education.when}</p>
            </div>
            <div className="rc-col">
              <p className="rc-label">Certification</p>
              <p className="rc-big">{resume.cert.name}</p>
              <p className="rc-sub">{resume.cert.by}<br />{resume.cert.note}</p>
            </div>
            <div className="rc-col rc-cta">
              <a className="btn btn-primary" href={profile.resume} download data-cursor="view" data-label="PDF">Download resume ↓</a>
              <a className="btn" href={profile.linkedin} target="_blank" rel="noreferrer" data-cursor="grow">LinkedIn ↗</a>
            </div>
          </div>
          </div>
        </section>

        {/* 06 contact */}
        <section className="scene s-contact">
          <div className="gn-scene">
          <p className="kicker" data-r>06 — Contact</p>
          <h2 className="closing" data-r>{contact.title}<br /><em>Let&apos;s build something good.</em></h2>
          <p className="body contact-text" data-r>{contact.text}</p>
          <div className="contact-actions" data-r>
            <a className="btn btn-primary" href={`mailto:${profile.email}`} data-cursor="view" data-label="Write">{profile.email}</a>
            <a className="btn" href={profile.resume} download data-cursor="grow">Resume ↓</a>
            <a className="btn" href={profile.github} target="_blank" rel="noreferrer" data-cursor="grow">GitHub ↗</a>
            <a className="btn" href={profile.linkedin} target="_blank" rel="noreferrer" data-cursor="grow">LinkedIn ↗</a>
          </div>
          <p className="foot" data-r>© 2026 {profile.name} · {profile.location}</p>
          </div>
        </section>

        <div className="rail" aria-hidden="true">
          <span className="rail-label">Distance</span>
          <div className="rail-track"><i className="rail-fill" /></div>
          <span className="rail-num">30.0</span>
        </div>
      </div>
    </section>
  )
}
