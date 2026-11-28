import { journey } from './journey'
import { createPose, solvePose, holeNDC, effFov } from './pose'

// "Genie" effect aimed at the black hole.
// A chapter is cut into overlapping slices; every slice is a copy of the content, soft-masked to its part and
// pushed along a smoothly bent spine that runs from a narrow neck inside the hole out to the chapter's place on
// the page. The neck end dissolves into the dark (it is transparent where it touches the hole) and becomes solid
// as it flows out — and the reverse when it is drawn back in. Everything is a pure function of the timeline
// time, so scrubbing backwards un-pours it exactly.
//
// Performance: copies are built a few per frame shortly BEFORE they are needed (never in one long task), then
// kept and reused. Slices are few (16) and the copies are stripped of shadows.

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x)
const smooth = (x) => { const c = clamp01(x); return c * c * (3 - 2 * c) }
const BACK = 0.9
// ease-out with a little overshoot (rubber): rises past 1 and settles back to exactly 1
const easeOutBack = (x) => { const c = clamp01(x) - 1; return 1 + (BACK + 1) * c * c * c + BACK * c * c }

const LAG = 0.42        // how long the neck trails behind the leading edge
const SWIRL = 0.3       // radians the stream curls around the hole
const LEAD = 4          // timeline units ahead of a transition at which its copies start being built
const PER_FRAME = 2     // slices built per animation frame while preparing

// Homography mapping a ws×hs box (origin top-left) onto quad q = [TL, TR, BR, BL].
function quadMatrix(ws, hs, q) {
  const [x0, y0] = q[0], [x1, y1] = q[1], [x2, y2] = q[2], [x3, y3] = q[3]
  const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3
  const dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3
  const den = dx1 * dy2 - dy1 * dx2
  if (Math.abs(den) < 1e-9) return null
  const g = (dx3 * dy2 - dy3 * dx2) / den
  const hh = (dx1 * dy3 - dy1 * dx3) / den
  // extreme perspective (a corner almost at infinity or behind the viewer) is both wrong-looking and very slow to draw
  const lo = Math.min(1, 1 + g, 1 + hh, 1 + g + hh)
  const hi = Math.max(1, 1 + g, 1 + hh, 1 + g + hh)
  if (lo < 0.2 || hi / lo > 6) return null
  const a = x1 - x0 + g * x1, b = x3 - x0 + hh * x3
  const d = y1 - y0 + g * y1, e = y3 - y0 + hh * y3
  const f = (n) => String(+n.toPrecision(9))
  return `matrix3d(${f(a / ws)},${f(d / ws)},0,${f(g / ws)},${f(b / hs)},${f(e / hs)},0,${f(hh / hs)},0,0,1,0,${f(x0)},${f(y0)},0,1)`
}

export function createGenie(stage, glow) {
  const items = []
  const pose = createPose()
  const ndc = { x: 0, y: 0 }
  const T = { x: 0, y: 0 }
  let glowLevel = 0
  let alive = true

  // in0..in1: the item pours out of the hole; out0..out1 (optional): it is drawn back in.
  // dynamic: the content looks different when it leaves than when it arrives (the project deck), so it keeps two copies.
  // outReadyAt: the timeline time after which the content has stopped changing, so the copy used for leaving
  // (which is built from the live content) matches exactly what is on screen.
  const add = (el, in0, in1, out0, out1, slices = 16, dynamic = false, outReadyAt = null) => {
    items.push({ el, in0, in1, out0, out1, slices, dynamic, outReadyAt, state: '', xf: false, rect: null, sets: {} })
  }

  const dropSets = (it) => {
    Object.values(it.sets).forEach((s) => { s.cancelled = true; s.box.remove() })
    it.sets = {}
  }

  const measure = () => {
    const sr = stage.getBoundingClientRect()
    items.forEach((it) => {
      const r = it.el.getBoundingClientRect()
      it.rect = { x: r.left - sr.left, y: r.top - sr.top, w: it.el.offsetWidth || r.width, h: it.el.offsetHeight || r.height }
      it.off = { l: it.el.offsetLeft, t: it.el.offsetTop }
      it.state = ''
      dropSets(it)
    })
  }

  // ---- building the copies -------------------------------------------------------------------------------
  const makeStrip = (set, it, k) => {
    const { w, h } = it.rect
    const n = it.slices
    const centre = k / (n - 1), half = 1 / (n - 1)
    const a0 = Math.max(0, centre - half), a1 = Math.min(1, centre + half)
    const peak = ((centre - a0) / (a1 - a0)) * 100
    const dir = set.horiz ? 'to right' : 'to bottom'
    const grad = `linear-gradient(${dir}, transparent 0%, #000 ${peak}%, transparent 100%)`
    const [x0, x1, y0, y1] = set.horiz ? [a0 * w, a1 * w, 0, h] : [0, w, a0 * h, a1 * h]
    // The layer is only as big as the slice it shows (not the whole chapter), which keeps the browser's work small.
    const strip = document.createElement('div')
    strip.className = 'gstrip'
    Object.assign(strip.style, {
      left: `${it.off.l + x0}px`, top: `${it.off.t + y0}px`, width: `${x1 - x0}px`, height: `${y1 - y0}px`,
      overflow: 'hidden', maskImage: grad, webkitMaskImage: grad,
    })
    strip._r = { x0, y0, x1, y1 }
    const inner = set.base.cloneNode(true)
    Object.assign(inner.style, { left: `${-x0}px`, top: `${-y0}px`, width: `${w}px`, height: `${h}px` })
    strip.appendChild(inner)
    strip.dataset.a0 = a0
    strip.dataset.a1 = a1
    // position of this slice along the pour: 0 at the end that touches the hole, 1 at the far end
    strip.dataset.s = set.side === 'L' || set.side === 'T' ? centre : 1 - centre
    set.box.appendChild(strip)
    set.strips.push(strip)
  }

  const startSet = (it, key) => {
    if (it.sets[key]) return it.sets[key]
    const { x, y, w, h } = it.rect
    const dx = T.x - (x + w / 2), dy = T.y - (y + h / 2)
    const horiz = Math.abs(dx) / w > Math.abs(dy) / h
    const set = { horiz, side: horiz ? (dx < 0 ? 'L' : 'R') : (dy < 0 ? 'T' : 'B'), strips: [], ready: false, cancelled: false }
    const box = document.createElement('div')
    box.className = 'gbox'
    box.setAttribute('aria-hidden', 'true')
    box.style.visibility = 'hidden'
    const base = it.el.cloneNode(true)
    base.removeAttribute('id')
    base.classList.add('gclone')
    Object.assign(base.style, { position: 'absolute', margin: '0', left: '0', top: '0', width: '100%', height: '100%', transform: 'none', opacity: '1', visibility: 'inherit', pointerEvents: 'none' })
    set.base = base
    set.box = box
    it.el.parentNode.appendChild(box)
    it.sets[key] = set
    return set
  }

  const finishSet = (it, set) => {
    while (set.strips.length < it.slices) makeStrip(set, it, set.strips.length)
    set.ready = true
    set.base = null
  }

  // build a few slices per frame so scrolling never stalls
  const prepare = (it, key) => {
    if (it.sets[key]) return
    const set = startSet(it, key)
    const step = () => {
      if (!alive || set.cancelled || set.ready) return
      for (let i = 0; i < PER_FRAME && set.strips.length < it.slices; i++) makeStrip(set, it, set.strips.length)
      if (set.strips.length >= it.slices) { set.ready = true; set.base = null; warm(set); return }
      requestAnimationFrame(step)
    }
    requestAnimationFrame(step)
  }

  // Paint a freshly built set once while it is invisible (nearly transparent, in place), so the browser has already
  // rasterised its layers by the time they are first shown for real.
  const warm = (set) => {
    if (set.warmed || !alive) return
    set.warmed = true
    set.box.style.opacity = '0.003'
    set.box.style.visibility = 'visible'
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (set.box.style.opacity === '0.003') { set.box.style.visibility = 'hidden'; set.box.style.opacity = '' }
    }))
  }

  const setKey = (it, phase) => (it.dynamic ? phase : 'any')

  // ---- placing the hole ---------------------------------------------------------------------------------
  const locateHole = (W, H) => {
    solvePose(pose, 0)
    holeNDC(pose, W / H, ndc)
    T.x = (ndc.x * 0.5 + 0.5) * W
    T.y = (0.5 - ndc.y * 0.5) * H
    const tanY = Math.tan((effFov(50, W / H) * Math.PI) / 360)
    return (1 / journey.D / tanY) * (H / 2)
  }

  // ---- the warp -------------------------------------------------------------------------------------------
  const warp = (it, set, p, handoff) => {
    const { x, y, w, h } = it.rect
    const { horiz, side } = set
    const wide = horiz ? h : w      // width across the pour
    const nat = { // natural centre of the near edge and the far edge
      L: [[x, y + h / 2], [x + w, y + h / 2]], R: [[x + w, y + h / 2], [x, y + h / 2]],
      T: [[x + w / 2, y], [x + w / 2, y + h]], B: [[x + w / 2, y + h], [x + w / 2, y]],
    }[side]
    // natural (u,v) in 0..1 -> position along the pour s and across it t
    const st = { L: (u, v) => [u, v], R: (u, v) => [1 - u, 1 - v], T: (u, v) => [v, 1 - u], B: (u, v) => [1 - v, u] }[side]

    const pF = clamp01(p / (1 - LAG)), pN = clamp01((p - LAG) / (1 - LAG))
    const tF = Math.max(0.02, easeOutBack(pF)), tN = Math.max(0.02, easeOutBack(pN))
    const Nx = T.x + (nat[0][0] - T.x) * tN, Ny = T.y + (nat[0][1] - T.y) * tN
    const Fx = T.x + (nat[1][0] - T.x) * tF, Fy = T.y + (nat[1][1] - T.y) * tF
    const lx = Fx - Nx, ly = Fy - Ny
    const Lw = Math.hypot(lx, ly)
    if (Lw < 0.5) return false
    const nx0 = -ly / Lw, ny0 = lx / Lw
    const q = 1 - p
    const widthN = Math.max(0.05, Math.pow(tN, 0.85))
    const squash = 1 + 0.08 * Math.sin(Math.PI * pF)
    const widthF = Math.max(0.05, Math.pow(tF, 0.55)) * squash
    // A thick sheet folds over itself if its spine bends tighter than the sheet is wide, so cap the bend by the width.
    const halfW = Math.max(widthN, widthF) * wide * 0.5 + 1
    const bow = -Math.min(Lw * 0.09, 0.05 * Lw * Lw / halfW) * Math.pow(q, 1.2)   // opposes the swirl: an S-bend
    const beta = 1 + 1.5 * q
    const ang = SWIRL * Math.pow(q, 1.1)
    const ca = Math.cos(ang), sa = Math.sin(ang)

    const spine = (s) => {
      const lat = bow * Math.sin(Math.PI * s)   // one smooth bend, no waves
      return [Nx + lx * s + nx0 * lat, Ny + ly * s + ny0 * lat]
    }
    // a point of the warped surface for (s, t)
    const surface = (s, t) => {
      const S = spine(s)
      const a = spine(Math.max(0, s - 0.03)), b = spine(Math.min(1, s + 0.03))
      let tx = b[0] - a[0], ty = b[1] - a[1]
      const tl = Math.hypot(tx, ty) || 1
      tx /= tl; ty /= tl
      const m = (widthN + (widthF - widthN) * Math.pow(clamp01(s), beta)) * wide * (t - 0.5)
      const px = S[0] - ty * m, py = S[1] + tx * m
      const vx = px - T.x, vy = py - T.y
      return [T.x + vx * ca - vy * sa - x, T.y + vx * sa + vy * ca - y]
    }

    // the end that touches the hole dissolves; the dissolve shrinks to nothing as the chapter settles
    const fadeLen = 0.62 * Math.pow(q, 0.75)

    let drawn = 0
    for (const c of set.strips) {
      const f = fadeLen > 0.001 ? smooth(+c.dataset.s / fadeLen) : 1
      if (f < 0.01) { c.style.visibility = 'hidden'; continue }
      const a0 = +c.dataset.a0, a1 = +c.dataset.a1
      // the slice in natural (u,v) coordinates
      const [u0, u1, v0, v1] = horiz ? [a0, a1, 0, 1] : [0, 1, a0, a1]
      const quad = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([u, v]) => { const [s, t] = st(u, v); return surface(s, t) })
      const { x0, x1, y0, y1 } = c._r
      const m = quadMatrix(x1 - x0, y1 - y0, quad.map(([qx, qy]) => [qx - x0, qy - y0]))
      if (!m) { c.style.visibility = 'hidden'; continue }
      c.style.visibility = ''
      c.style.opacity = f >= 0.999 ? '' : f.toFixed(3)
      c.style.transform = m
      drawn++
    }
    set.box.style.opacity = String(smooth(p / 0.22) * (1 - handoff))
    return drawn > 0
  }

  const hideSets = (it, except) => {
    for (const k in it.sets) if (it.sets[k] !== except) it.sets[k].box.style.visibility = 'hidden'
  }

  const update = (t, W, H) => {
    if (!W || !H) return
    const hr = locateHole(W, H)
    let act = 0
    for (const it of items) {
      if (!it.rect) continue
      const pin = smooth((t - it.in0) / (it.in1 - it.in0))
      const pout = it.out1 ? smooth((t - it.out0) / (it.out1 - it.out0)) : 0
      const p = pin * (1 - pout)
      if (p <= 0.001 || p >= 0.999) {
        const hidden = p <= 0.001
        const next = hidden ? 'hidden' : 'full'
        if (it.state !== next) { it.el.style.visibility = hidden ? 'hidden' : ''; it.el.style.opacity = ''; it.xf = false; hideSets(it); it.state = next }
        // get the copies ready a little before they are needed
        if (t < it.in0 && it.in0 - t < LEAD) prepare(it, setKey(it, 'in'))
        else if (it.out0 && t >= it.in1 && t < it.out0 && t >= (it.outReadyAt ?? it.out0 - LEAD)) prepare(it, setKey(it, 'out'))
      } else {
        act = Math.max(act, 4 * p * (1 - p))
        const key = setKey(it, pout > 0 ? 'out' : 'in')
        const set = startSet(it, key)
        if (!set.ready) finishSet(it, set)       // a fast jump got here before the copies were ready
        // Hand-over: over the last few percent the real content fades in while the copy fades out,
        // so differences (glass blur, shadows, mini-animations) never show up as a pop.
        const handoff = smooth((p - 0.965) / 0.035)
        if (handoff > 0) { it.el.style.visibility = ''; it.el.style.opacity = handoff.toFixed(3); it.xf = true }
        else if (it.xf || it.state !== 'mid') { it.el.style.visibility = 'hidden'; it.el.style.opacity = ''; it.xf = false }
        it.state = 'mid'
        hideSets(it, set)
        set.box.style.visibility = 'visible'
        if (!warp(it, set, p, handoff)) set.box.style.visibility = 'hidden'
      }
    }
    // the hole's glow swells while content is flowing in or out of it
    glowLevel += (act - glowLevel) * 0.18
    if (glow) {
      const size = Math.min(1100, Math.max(260, hr * 18))
      glow.style.opacity = (glowLevel * 0.95).toFixed(3)
      glow.style.transform = `translate(${(T.x - 200).toFixed(1)}px, ${(T.y - 200).toFixed(1)}px) scale(${(size / 400).toFixed(3)})`
    }
  }

  const destroy = () => {
    alive = false
    items.forEach((it) => { dropSets(it); it.el.style.visibility = '' })
    items.length = 0
  }

  return { add, measure, update, destroy }
}
