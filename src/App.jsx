import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { reducedMotion } from './lib/store'
import { journey, CHAPTER_AT } from './lib/journey'
import { startSmoothScroll, jumpTo } from './lib/smooth'
import Preloader from './components/Preloader'
import Cursor from './components/Cursor'
import Journey from './components/Journey'
import { profile } from './content'

gsap.registerPlugin(ScrollTrigger)

const NAV = [
  ['about', 'About'],
  ['work', 'Work'],
  ['skills', 'Craft'],
  ['process', 'Process'],
  ['resume', 'Resume'],
  ['contact', 'Contact'],
]

export default function App() {
  const [ready, setReady] = useState(false)
  const curtain = useRef()
  const busy = useRef(false)
  const onDone = useCallback(() => setReady(true), [])

  useLayoutEffect(() => {
    const stopScroll = reducedMotion() ? () => {} : startSmoothScroll()
    const bar = gsap.to('.progress i', {
      scaleX: 1, ease: 'none',
      scrollTrigger: { trigger: document.documentElement, start: 'top top', end: 'bottom bottom', scrub: 0.3 },
    })
    // Magnetic pull on interactive elements.
    const offs = [...document.querySelectorAll('.nav [data-cursor="grow"]')].map((el) => {
      const mv = (e) => {
        const r = el.getBoundingClientRect()
        gsap.to(el, { x: (e.clientX - r.left - r.width / 2) * 0.25, y: (e.clientY - r.top - r.height / 2) * 0.25, duration: 0.4, ease: 'power3' })
      }
      const lv = () => gsap.to(el, { x: 0, y: 0, duration: 0.8, ease: 'elastic.out(1, 0.4)' })
      el.addEventListener('pointermove', mv)
      el.addEventListener('pointerleave', lv)
      return () => { el.removeEventListener('pointermove', mv); el.removeEventListener('pointerleave', lv) }
    })
    document.fonts?.ready.then(() => ScrollTrigger.refresh())
    return () => {
      bar.scrollTrigger?.kill(); bar.kill()
      offs.forEach((f) => f())
      stopScroll()
    }
  }, [])

  // Curtain wipe, then jump to that chapter of the journey.
  const go = (e, id) => {
    e.preventDefault()
    if (busy.current) return
    const target = () => (id === 'top' ? 0 : journey.jump ? journey.jump(CHAPTER_AT[id] - 1) : 0)
    if (reducedMotion()) return jumpTo(target())
    busy.current = true
    gsap
      .timeline({ onComplete: () => (busy.current = false) })
      .set(curtain.current, { transformOrigin: 'bottom', display: 'block' })
      .fromTo(curtain.current, { scaleY: 0 }, { scaleY: 1, duration: 0.55, ease: 'expo.inOut' })
      .add(() => jumpTo(target()))
      .set(curtain.current, { transformOrigin: 'top' })
      .to(curtain.current, { scaleY: 0, duration: 0.7, ease: 'expo.inOut' }, '+=0.25')
      .set(curtain.current, { display: 'none' })
  }

  return (
    <>
      <Preloader onDone={onDone} />
      <Cursor />
      <div ref={curtain} className="curtain" aria-hidden="true" />
      <div className="progress" aria-hidden="true"><i /></div>

      <header className={`nav ${ready ? 'is-in' : ''}`}>
        <a href="#top" className="nav-logo" onClick={(e) => go(e, 'top')} data-cursor="grow">{profile.name}</a>
        <nav className="nav-pill" aria-label="Primary">
          {NAV.map(([id, label]) => (
            <a key={id} href={`#${id}`} onClick={(e) => go(e, id)} data-cursor="grow">{label}</a>
          ))}
        </nav>
        <a className="nav-cta" href={profile.resume} download data-cursor="grow">Resume ↓</a>
      </header>

      <main>
        <Journey ready={ready} />
      </main>
    </>
  )
}
