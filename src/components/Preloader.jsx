import { useEffect, useRef } from 'react'
import gsap from 'gsap'
import { store, reducedMotion } from '../lib/store'

const LETTERS = 'ROHAN JASWARA'.split('')

export default function Preloader({ onDone }) {
  const root = useRef()
  const count = useRef()
  const bar = useRef()

  useEffect(() => {
    const still = reducedMotion()
    const state = { n: 0 }
    let finished = false
    const paint = () => {
      count.current.textContent = String(Math.round(state.n)).padStart(3, '0')
      bar.current.style.transform = `scaleX(${state.n / 100})`
    }
    const ctx = gsap.context(() => {
      gsap.from('.pre-name span', { yPercent: 110, duration: 1, stagger: 0.06, ease: 'power4.out' })
      // Count to 90 while loading, then wait for the 3D scene to be ready.
      const counter = gsap.to(state, { n: 90, duration: still ? 0.4 : 1.8, ease: 'power2.out', onUpdate: paint })
      const finish = () => {
        if (finished) return
        finished = true
        gsap.ticker.remove(poll)
        gsap.to(state, { n: 100, duration: 0.4, onUpdate: paint })
        gsap.timeline({ delay: 0.5 })
          .to('.pre-name span', { yPercent: -110, duration: 0.7, stagger: 0.04, ease: 'power3.in' })
          .to(root.current, { yPercent: -100, duration: 1, ease: 'expo.inOut' }, '-=0.2')
          .add(() => onDone(), '-=0.7')
          .set(root.current, { display: 'none' })
      }
      function poll() {
        if (store.ready && !counter.isActive()) finish()
      }
      gsap.ticker.add(poll)
      // Safety: never block longer than 6s (e.g. WebGL unavailable).
      gsap.delayedCall(6, finish)
    }, root)
    return () => ctx.revert()
  }, [onDone])

  return (
    <div ref={root} className="preloader" role="status" aria-label="Loading">
      <div className="pre-name" aria-hidden="true">
        {LETTERS.map((c, i) => (
          <div key={i} className="pre-mask"><span>{c === ' ' ? ' ' : c}</span></div>
        ))}
      </div>
      <div className="pre-foot">
        <span>Portfolio — 2026</span>
        <span ref={count}>000</span>
      </div>
      <div className="pre-bar"><i ref={bar} /></div>
    </div>
  )
}
