import { useLayoutEffect, useRef } from 'react'
import { VERT, FRAG, FRAG_BLUR, FRAG_COMP } from '../lib/blackholeShader'
import { reducedMotion, store } from '../lib/store'
import { journey } from '../lib/journey'
import { createPose, solvePose, shaderCamera } from '../lib/pose'

function compile(gl, type, src) {
  const sh = gl.createShader(type)
  gl.shaderSource(sh, src)
  gl.compileShader(sh)
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) || 'shader compile failed')
  return sh
}

export default function BlackHole() {
  const root = useRef()
  const canvas = useRef()
  const state = useRef({ mx: 0, my: 0 })

  // WebGL setup + render loop.
  useLayoutEffect(() => {
    const cv = canvas.current
    const gl = cv.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' })
    if (!gl) return // CSS background image remains as fallback
    const still = reducedMotion()
    let raf = 0, visible = true, ready = false, dead = false, scale = 1, dtMul = 1

    const makeProg = (frag) => {
      const pr = gl.createProgram()
      gl.attachShader(pr, compile(gl, gl.VERTEX_SHADER, VERT))
      gl.attachShader(pr, compile(gl, gl.FRAGMENT_SHADER, frag))
      gl.bindAttribLocation(pr, 0, 'aPos')
      gl.linkProgram(pr)
      if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr) || 'link failed')
      return pr
    }
    let prog, progBlur, progComp
    try {
      prog = makeProg(FRAG)
      progBlur = makeProg(FRAG_BLUR)
      progComp = makeProg(FRAG_COMP)
    } catch (e) {
      console.error(e)
      return
    }

    const buf = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buf)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)

    // Blender-baked textures: the gas disk (RGBA, u = angle, v = log radius) and the deep-space nebula.
    const loadTexture = async (url, unit, { mips, wrapS }) => {
      const blob = await (await fetch(url)).blob()
      const bmp = await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })
      const tex = gl.createTexture()
      gl.activeTexture(gl.TEXTURE0 + unit)
      gl.bindTexture(gl.TEXTURE_2D, tex)
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, bmp)
      if (mips) {
        gl.generateMipmap(gl.TEXTURE_2D)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
        const an = gl.getExtension('EXT_texture_filter_anisotropic')
        if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(an.MAX_TEXTURE_MAX_ANISOTROPY_EXT)))
      } else {
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
      }
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrapS)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
      bmp.close?.()
    }

    gl.useProgram(prog)
    gl.uniform1i(gl.getUniformLocation(prog, 'uDisk'), 0)
    gl.uniform1i(gl.getUniformLocation(prog, 'uBg'), 1)
    const U = (n) => gl.getUniformLocation(prog, n)
    const u = { res: U('uRes'), time: U('uTime'), dtMul: U('uDtMul'), pos: U('uCamPos'), f: U('uCamF'), r: U('uCamR'), up: U('uCamU'), tan: U('uTanY'), exp: U('uExposure') }
    const pose = createPose()
    if (import.meta.env.DEV) window.__journey = journey

    // Off-screen targets: full-size scene + two quarter-size buffers for the soft glow.
    const targets = {}
    const makeTarget = (key, w, h, unit) => {
      if (targets[key]) { gl.deleteTexture(targets[key].tex); gl.deleteFramebuffer(targets[key].fbo) }
      const tex = gl.createTexture()
      gl.activeTexture(gl.TEXTURE0 + unit)
      gl.bindTexture(gl.TEXTURE_2D, tex)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
      const fbo = gl.createFramebuffer()
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0)
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      targets[key] = { tex, fbo, w, h, unit }
    }
    const lBlur = { tex: gl.getUniformLocation(progBlur, 'uTex'), dir: gl.getUniformLocation(progBlur, 'uDir'), inv: gl.getUniformLocation(progBlur, 'uInvRes'), th: gl.getUniformLocation(progBlur, 'uThresh'), src: gl.getUniformLocation(progBlur, 'uSrc') }
    const lComp = { scene: gl.getUniformLocation(progComp, 'uScene'), bloom: gl.getUniformLocation(progComp, 'uBloom'), inv: gl.getUniformLocation(progComp, 'uInvRes'), k: gl.getUniformLocation(progComp, 'uStrength'), scale: gl.getUniformLocation(progComp, 'uScale') }
    const blur = (src, dst, dx, dy, thresh, srcFrac = 1) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fbo)
      gl.viewport(0, 0, dst.w, dst.h)
      gl.useProgram(progBlur)
      gl.uniform1i(lBlur.tex, src.unit)
      gl.uniform2f(lBlur.dir, dx, dy)
      gl.uniform2f(lBlur.inv, 1 / dst.w, 1 / dst.h)
      gl.uniform1f(lBlur.th, thresh)
      gl.uniform1f(lBlur.src, srcFrac)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }

    const resize = () => {
      // Ray marching is heavy: cap resolution, and adapt it to keep the frame rate smooth.
      // The black hole is smooth, soft content: render it at ~1.2x and let the browser upscale (big GPU saving).
      const dpr = Math.min(window.devicePixelRatio || 1, window.innerWidth < 768 ? 1 : 1.2) * scale
      cv.width = Math.round(cv.clientWidth * dpr)
      cv.height = Math.round(cv.clientHeight * dpr)
      makeTarget('scene', cv.width, cv.height, 2)
      makeTarget('a', Math.max(2, cv.width >> 2), Math.max(2, cv.height >> 2), 3)
      makeTarget('b', Math.max(2, cv.width >> 2), Math.max(2, cv.height >> 2), 4)
      gl.useProgram(prog)
      gl.uniform2f(u.res, cv.width, cv.height)
      if (still || !raf) draw(8)
    }

    const smooth = { x: 0, y: 0 }
    // Dynamic resolution: while the camera is moving (you are scrolling) the scene is ray-traced into a smaller
    // part of the same buffer and the GPU stretches it; when you stop it eases back to full sharpness.
    // Nothing is reallocated, so there is no flicker.
    let dyn = 1
    const draw = (t, dynScale = 1) => {
      if (!ready) return
      const sw = Math.max(2, Math.round(cv.width * dynScale)), sh = Math.max(2, Math.round(cv.height * dynScale))
      gl.uniform2f(u.res, sw, sh)
      gl.uniform1f(u.time, t)
      gl.uniform1f(u.dtMul, dtMul * (1 + (1 - dynScale) * 0.7))
      journey.aspect = cv.width / cv.height
      solvePose(pose, t)
      const c = shaderCamera(pose, cv.width / cv.height)
      gl.uniform3fv(u.pos, c.pos)
      gl.uniform3fv(u.f, c.fwd)
      gl.uniform3fv(u.r, c.right)
      gl.uniform3fv(u.up, c.up)
      gl.uniform1f(u.tan, c.tanY)
      gl.uniform1f(u.exp, journey.exposure)
      // 1) ray-trace the scene into an off-screen buffer
      gl.bindFramebuffer(gl.FRAMEBUFFER, targets.scene.fbo)
      gl.viewport(0, 0, sw, sh)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      // 2) soft glow: bright-pass + two blur iterations at quarter resolution
      blur(targets.scene, targets.a, 1.6, 0, 0.66, sw / cv.width)
      blur(targets.a, targets.b, 0, 1.6, 0)
      // 3) composite to the screen
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.viewport(0, 0, cv.width, cv.height)
      gl.useProgram(progComp)
      gl.uniform1i(lComp.scene, 2)
      gl.uniform1i(lComp.bloom, 4)
      gl.uniform2f(lComp.inv, 1 / cv.width, 1 / cv.height)
      gl.uniform1f(lComp.k, 0.32)
      gl.uniform1f(lComp.scale, sw / cv.width)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      gl.useProgram(prog)
      if (!store.ready) store.ready = true
    }

    const t0 = performance.now()
    // The scene moves slowly, so it is drawn at ~30 fps (frames in between keep the last image):
    // half the GPU work with no visible difference, and plenty of headroom for the page's UI.
    const FRAME_MS = 30
    let lastDraw = 0, ema = 33, frames = 0, lastSig = 0, lastMove = 0
    const MOVE_SCALE = 0.6      // share of the width/height ray-traced while scrolling
    const SETTLE_MS = 260       // how long the camera must rest before the full-resolution image returns
    const loop = () => {
      raf = requestAnimationFrame(loop)
      const now = performance.now()
      if (!visible || document.hidden) { lastDraw = now; return }
      if (now - lastDraw < FRAME_MS) return
      ema += (now - lastDraw - ema) * 0.08
      lastDraw = now
      const sig = journey.D * 7 + journey.el * 3 + journey.az * 11 + journey.roll * 5 + journey.lx * 13 + journey.ly * 17
      if (Math.abs(sig - lastSig) > 0.002) lastMove = now
      lastSig = sig
      const target = now - lastMove < SETTLE_MS ? MOVE_SCALE : 1
      dyn += (target - dyn) * (target < dyn ? 0.5 : 0.18)   // drop quickly, recover gently
      draw((now - t0) / 1000 + 8, Math.min(1, Math.abs(1 - dyn) < 0.015 ? 1 : dyn))
      // Governor: if we cannot even hold ~25 fps, trade ray-step precision and then resolution for speed.
      if (++frames % 40 === 0) {
        if (ema > 44) {
          if (dtMul < 1.6) dtMul = Math.min(1.6, dtMul + 0.3)
          else if (scale > 0.6) { scale = Math.max(0.6, scale - 0.08); resize() }
        } else if (ema < 36 && (scale < 1 || dtMul > 1)) {
          if (scale < 1) { scale = Math.min(1, scale + 0.05); resize() }
          else dtMul = Math.max(1, dtMul - 0.2)
        }
      }
    }

    Promise.all([
      loadTexture(`${import.meta.env.BASE_URL}textures/disk.webp`, 0, { mips: true, wrapS: gl.REPEAT }),
      loadTexture(`${import.meta.env.BASE_URL}textures/nebula.jpg`, 1, { mips: false, wrapS: gl.REPEAT }),
    ]).then(() => {
      if (dead) return
      ready = true
      resize()
      cv.classList.add('is-live')
      if (!still) loop()
    }).catch((e) => console.error('black hole textures failed', e))

    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting), { threshold: 0 })
    io.observe(root.current)
    const ro = new ResizeObserver(resize)
    ro.observe(cv)
    const onMove = (e) => {
      state.current.mx = e.clientX / window.innerWidth - 0.5
      state.current.my = e.clientY / window.innerHeight - 0.5
    }
    window.addEventListener('pointermove', onMove)

    return () => {
      dead = true
      cancelAnimationFrame(raf)
      io.disconnect(); ro.disconnect()
      window.removeEventListener('pointermove', onMove)
    }
  }, [])

  return (
    <div ref={root} className="bh">
      <canvas ref={canvas} className="bh-canvas" />
    </div>
  )
}
