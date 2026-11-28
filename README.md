# Black-Hole Portfolio

**A portfolio you scroll through, not scroll past.**
One continuous journey around a real-time, ray-traced black hole. Every chapter of the site pours out of the hole and is pulled back into it when you move on.

**Live:** https://rohanjaswara88-art.github.io/blackhole-portfolio/
**Author:** [Rohan Jaswara](https://github.com/rohanjaswara88-art)

![The site: hero view](public/og.png)

_The gas disk the shader samples, rendered in Blender:_

![Blender render of the accretion disk used by the site](blender/preview.png)

---

## What makes it different

| Most portfolios | This one |
| --- | --- |
| A black-hole picture or looping video behind the text | A real ray tracer: light is bent around the hole in your GPU, every frame |
| Sections fade or slide in | Each chapter **pours out of the black hole like a macOS Dock window** and is drawn back in as you leave |
| Animations play once and cannot be reversed | Everything is a pure function of scroll position, so scrolling backwards plays it exactly in reverse |
| Hero image, then a normal page | **One** scene, one camera, one scroll. There are no page breaks |
| Heavy on a laptop | Resolution adapts on the fly: it drops while you scroll and sharpens when you stop |

## The most important part: how everything comes together

All of it hangs on **one number: scroll progress, 0 to 100**.

```
          scroll (Lenis, smoothed)
                   │
        one GSAP ScrollTrigger timeline  (scrub)
                   │
   ┌───────────────┼────────────────────────────┐
   ▼               ▼                            ▼
 camera path    chapter timing            project deck
 (distance,     (when each chapter        (cover-flow cards)
 height, angle) enters and leaves)
   │               │
   ▼               ▼
 solvePose()    holeNDC()  ← where the hole lands on screen
   │               │
   ▼               ▼
 WebGL2 ray     genie effect: each chapter is bent and
 tracer         squeezed along a curve that starts at that
 (the hole)     exact screen point
```

The key trick is the link between the two halves. The camera pose is solved once per frame (`src/lib/pose.js`). The same pose feeds the ray tracer **and** `holeNDC()`, which tells the DOM where the black hole currently is on screen. The genie effect (`src/lib/genie.js`) uses that point as the mouth of the funnel. That is why the text really does come out of the hole, even while the camera is moving.

Because nothing keeps its own state, scrubbing back and forth stays in sync and never glitches.

## How it was built

1. **Blender (Cycles) bakes the look.** `blender/build_blackhole.py` procedurally builds the gas disk and a deep-space nebula and renders them to `disk.webp` and `nebula.jpg`. A Blender scene and a beauty render are saved alongside.
2. **A GLSL ray tracer does the physics.** `src/lib/blackholeShader.js` marches each pixel's ray through curved space (Schwarzschild-style bending), then samples the baked disk and sky. It adds Doppler beaming (one side of the disk brighter), a soft glow, bloom and ACES tone mapping. It is written in raw WebGL2 with no engine.
3. **One camera for everything.** `src/lib/journey.js` holds the story state; `pose.js` turns it into a camera.
4. **GSAP ScrollTrigger drives the story.** `src/components/Journey.jsx` builds a single scrubbed timeline for the camera, the chapters and the project deck. Lenis smooths the scroll.
5. **The genie effect.** `src/lib/genie.js` copies each chapter into overlapping soft-edged slices and warps each slice with a CSS `matrix3d` homography along a curved, rubber-like spine toward the hole. The slices are blended so you never see seams. Hidden copies are prepared a few per frame so scrolling never stalls.
6. **Performance work.** Drawing is throttled to 30 Hz, a governor lowers quality if the GPU struggles, and resolution scales down only while the camera moves (rendered into a sub-viewport, so nothing is reallocated).

## Chapters

Intro, About, Work (a cover-flow deck of six projects), Skills, Process, Resume and Contact.
All copy lives in `src/content.js`, so editing the site means editing one file.

## Tech

React 18 · Vite 5 · GSAP + ScrollTrigger · Lenis · raw WebGL2 / GLSL · Blender (Cycles) · Three.js (math only: camera and quaternions)

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # production build in dist/
```

Regenerate the textures (needs Blender 4+): `blender -b --python blender/build_blackhole.py`
Regenerate the resume PDF: `python resume/build_resume.py`

## Project layout

```
src/
  components/   BlackHole (WebGL renderer), Journey (timeline + chapters), ProjectVisual, Cursor, Preloader
  lib/          blackholeShader (GLSL), pose (camera), genie (funnel effect), journey (shared state), smooth (Lenis)
  content.js    all text and project data
  journey.css   chapter, deck and genie styles
blender/        scripts and scene that bake the textures
resume/         script that builds the one-page resume PDF
public/         baked textures and the resume
```

## Good to know

- Needs WebGL2 for the black hole. Without it the page still works, just on a plain dark background.
- People who prefer reduced motion get a static, stacked layout instead of the animated journey.
- Narrow phone screens re-frame the hole so the scene still fits.

## License

Code: MIT. Content, text and resume are © Rohan Jaswara.
