// Shared mutable story state, driven by the scroll timeline and read by the renderer.
export const journey = {
  D: 37, el: 11, az: 0.25, roll: 0.5, // camera orbiting the black hole (distance, elevation deg, azimuth, roll)
  aspect: 1.78, // viewport aspect, written by the renderer
  lx: 0, ly: 0.06, // frame the hole off-centre (-1..1)
  exposure: 1, // global light level
  jump: null, // set by Journey: scroll offset of a chapter
}

// Story positions on the 0..100 scroll timeline.
export const CHAPTER_AT = { about: 13, work: 29, skills: 59, process: 69, resume: 80, contact: 92 }
