// Real-time Schwarzschild black hole in the style of Interstellar's Gargantua.
//
// Textures (baked in Blender, see blender/build_blackhole.py): a silky gas-disk map in polar space
//   (u = angle, v = log radius) and a deep-space nebula. The disk map is mip-mapped so the heavily
//   lensed parts of the disk stay smooth.
// Pass 2 (every frame): each pixel traces a light ray backwards from the camera,
//   bent by the Schwarzschild null-geodesic acceleration a = -1.5 h^2 p / r^5.
//   Where a ray crosses the equatorial plane it samples the disk texture, which
//   is rotated per radius (Keplerian shear) and Doppler-beamed. Rays that
//   escape sample a vivid, slowly drifting galaxy with twinkling stars, so the
//   lensing (halo above/below, Einstein ring, stretched stars) is real.

const COMMON = `
const float RIN = 3.0;    // inner disk edge (ISCO = 3 * horizon radius)
const float ROUT = 36.0;  // outer disk edge (wide, so a grazing camera sees it sweep across the whole view)
const float TAU = 6.28318531;

float hash13(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vnoise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash13(i), hash13(i + vec3(1, 0, 0)), f.x), mix(hash13(i + vec3(0, 1, 0)), hash13(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash13(i + vec3(0, 0, 1)), hash13(i + vec3(1, 0, 1)), f.x), mix(hash13(i + vec3(0, 1, 1)), hash13(i + vec3(1, 1, 1)), f.x), f.y),
    f.z);
}
float fbm(vec3 p) {
  float a = 0.5, s = 0.0;
  for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = p * 2.03 + 17.1; a *= 0.5; }
  return s;
}
`

export const VERT = `#version 300 es
in vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`

// ---------------------------------------------------------------- pass 2: ray tracer
export const FRAG = `#version 300 es
precision highp float;
uniform vec2 uRes;
uniform float uTime;
uniform vec3 uCamPos;
uniform vec3 uCamF;
uniform vec3 uCamR;
uniform vec3 uCamU;
uniform float uTanY;
uniform float uExposure;
uniform sampler2D uDisk;
uniform sampler2D uBg;
uniform float uDtMul;
out vec4 outColor;
const int STEPS = 100;
${COMMON}

// Soft twinkling stars on the sphere of directions; some flash now and then.
vec3 starLayer(vec2 sp, float scale, float seed, float dens, float boost) {
  vec2 p = vec2(sp.x * cos(sp.y), sp.y) * scale;
  vec2 id = floor(p), f = fract(p) - 0.5;
  float h = hash12(id + seed);
  if (h < dens) return vec3(0.0);
  vec2 off = vec2(hash12(id + seed + 3.1), hash12(id + seed + 7.7)) - 0.5;
  float d = length(f - off * 0.55);
  float mag = pow(hash12(id + seed + 2.0), 3.0);
  float size = 0.045 + 0.05 * mag;
  float core = exp(-(d * d) / (size * size));
  float halo = 0.0;
  float tw = 0.65 + 0.35 * sin(uTime * (1.0 + 2.5 * hash12(id + 9.0)) + h * 60.0);
  float flash = pow(max(0.0, sin(uTime * 0.42 + h * 90.0)), 16.0) * 3.5 * (0.3 + mag);
  vec3 tint = mix(vec3(0.62, 0.76, 1.0), vec3(1.0, 0.88, 0.78), hash12(id + seed + 5.5));
  return tint * (core + halo) * (0.6 + 2.6 * mag) * (tw + flash) * boost;
}

float bandOf(vec3 d) {
  float bz = dot(d, normalize(vec3(-0.35, 0.8, 0.5)));
  return exp(-bz * bz * 16.0);
}

vec3 background(vec3 d) {
  float a = uTime * 0.006;                         // very slow galaxy drift
  d.xz = mat2(cos(a), -sin(a), sin(a), cos(a)) * d.xz;
  vec2 euv = vec2(atan(d.z, d.x) / TAU + 0.5, 1.0 - (asin(clamp(d.y, -1.0, 1.0)) / 3.14159265 + 0.5));
  vec3 col = pow(textureLod(uBg, euv, 0.0).rgb, vec3(2.2)) * 1.6;
  vec2 sp = vec2(atan(d.z, d.x), asin(clamp(d.y, -1.0, 1.0)));
  float sb = 0.75 + bandOf(d) * 1.1;
  col += starLayer(sp, 46.0, 1.0, 0.955, sb) + starLayer(sp, 88.0, 7.0, 0.972, sb) * 0.8;
  return col;
}

// Accretion disk light at plane hit "hp" seen along ray direction "v".
vec3 disk(vec3 hp, vec3 v, float lod, float layer, out float alpha) {
  float rr = length(hp.xz);
  float t = clamp(log(rr / RIN) / log(ROUT / RIN), 0.0, 1.0);
  float a = atan(hp.z, hp.x);
  // Slow differential rotation (faster near the hole). Two phase-shifted samples are cross-faded and each
  // phase restarts every 40 s, so the gas never winds up into fine concentric rings however long the page is open.
  const float PERIOD = 40.0;
  float ph1 = fract(uTime / PERIOD), ph2 = fract(uTime / PERIOD + 0.5);
  float w1 = sin(3.14159265 * ph1); w1 *= w1;
  float om = 1.4 / pow(rr, 0.75);
  float u1 = fract((a - om * ph1 * PERIOD) / TAU + layer * 0.37);
  float u2 = fract((a - om * ph2 * PERIOD) / TAU + layer * 0.37);
  vec4 s = textureLod(uDisk, vec2(u1, 1.0 - t), lod) * w1 + textureLod(uDisk, vec2(u2, 1.0 - t), lod) * (1.0 - w1);

  vec3 tang = normalize(vec3(-hp.z, 0.0, hp.x));
  float beta = clamp(0.62 * sqrt(RIN / rr), 0.0, 0.7);
  float dop = 1.0 / (1.0 - beta * dot(tang, -v));  // beaming: approaching side brighter
  float I = clamp(pow(dop, 1.5), 0.4, 1.9);          // gentle beaming: no blown-out approaching side
  vec3 tint = mix(vec3(1.2, 0.82, 0.65), vec3(0.88, 0.96, 1.25), smoothstep(0.7, 1.4, dop));
  float shimmer = 1.0;                              // steady light: no flicker

  // keep the shadow clean (disk starts a little outside it) and let the outer disk fade away
  float edge = smoothstep(4.0, 5.6, rr) * (1.0 - smoothstep(19.0, 27.0, rr));
  alpha = s.a * edge * (layer == 0.0 ? 1.0 : 0.18);
  return s.rgb * 2.0 * 1.05 * I * tint * shimmer;
}

// Traces one ray; returns linear HDR colour and the closest approach to the hole.
vec3 trace(vec2 uv, out float rmin) {
  vec3 ro = uCamPos;
  vec3 v = normalize(uCamF + (uv.x * uCamR + uv.y * uCamU) * uTanY);
  vec3 v0 = v;
  vec3 p = ro;
  float h2 = dot(cross(p, v), cross(p, v));
  vec3 acc = vec3(0.0);
  float trans = 1.0, ring = 0.0, travel = 0.0;
  rmin = 1e9;
  int hits = 0;
  bool swallowed = false;

  for (int i = 0; i < STEPS; i++) {
    float r2 = dot(p, p), r = sqrt(r2);
    rmin = min(rmin, r);
    if (r < 1.02) { swallowed = true; break; }
    if (r > 60.0 && dot(p, v) > 0.0) break;
    float dt = clamp((0.065 * r + 0.01) * uDtMul, 0.02, 1.1);
    vec3 acc3 = -1.5 * h2 * p / (r2 * r2 * r);
    vec3 vn = normalize(v + acc3 * dt);
    vec3 pn = p + vn * dt;
    travel += dt;
    ring += exp(-pow((r - 1.5) * 13.0, 2.0)) * dt;
    if (abs(p.y) < 0.7 || abs(pn.y) < 0.7) {
      // thin slab: three layers (mid plane + two faint outer layers) give the disk real thickness
      {
        const float k = 0.0;   // single disk plane (the extra thickness layers cost 3x for no visible gain)
        float yk = 0.0;
        if ((p.y - yk) * (pn.y - yk) < 0.0) {
          float s = (p.y - yk) / (p.y - pn.y);
          vec3 hp = mix(p, pn, s);
          float rr = length(hp.xz);
          if (rr > RIN && rr < ROUT) {
            // Filter by the true pixel footprint on the disk (so the map is never under-sampled = no grain):
            // world size of one pixel here, stretched by grazing incidence and by gravitational compression.
            float bend = acos(clamp(dot(vn, v0), -1.0, 1.0));
            float foot = (2.0 * uTanY / uRes.y) * (travel + 0.5) * (1.0 + 3.0 * bend * bend) / sqrt(max(abs(vn.y), 0.05));
            float texel = rr * TAU / 4096.0;
            float lod = clamp(log2(max(foot / texel, 1.0)) + 0.7 + 0.8 * float(hits) + abs(k), 0.7, 10.0);
            float al;
            vec3 em = disk(hp, vn, lod, k, al);
            acc += trans * em * al;
            trans *= 1.0 - al;
            hits++;
          }
        }
      }
    }
    p = pn; v = vn;
    if (trans < 0.02) break;
  }

  vec3 col = acc;
  if (!swallowed && trans > 0.02) col += trans * background(v);
  col += vec3(0.95, 0.88, 1.0) * ring * 1.5 * (swallowed ? 0.0 : 1.0);
  return col;
}

void main() {
  float px = 2.0 / uRes.y;                         // one pixel in uv units
  vec2 uv = (gl_FragCoord.xy * 2.0 - uRes) / uRes.y;

  float rmin;
  vec3 col = trace(uv + px * vec2(-0.375, -0.125), rmin);
  // Supersample only where the lensing is extreme (the shadow edge, photon ring, inner disk):
  // that is where aliasing shows, and those rays are cheap or rare.
  if (rmin < 2.3) {
    float r2;
    col += trace(uv + px * vec2(0.25, -0.25), r2);
    col += trace(uv + px * vec2(0.375, 0.25), r2);
    col *= 0.3333;
  }

  col *= uExposure;
  vec3 x = col * 0.85;                             // ACES filmic curve: smooth white -> lavender -> violet gradient
  col = clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
  col *= mix(0.78, 1.0, smoothstep(1.8, 0.3, length(uv * vec2(0.8, 1.0))));
  col += (hash12(gl_FragCoord.xy) - 0.5) / 255.0;   // static dither (no animated noise)
  outColor = vec4(col, 1.0);
}`

// ---------------------------------------------------------------- glow (bright-pass + separable blur) and composite
export const FRAG_BLUR = `#version 300 es
precision highp float;
uniform sampler2D uTex;
uniform vec2 uDir;
uniform vec2 uInvRes;
uniform float uThresh;
uniform float uSrc;      // fraction of the source texture that holds the image (dynamic resolution)
out vec4 outColor;
void main() {
  vec2 uv = gl_FragCoord.xy * uInvRes;
  float w[5] = float[5](0.2270270270, 0.1945945946, 0.1216216216, 0.0540540541, 0.0162162162);
  vec3 c = vec3(0.0);
  for (int i = -4; i <= 4; i++) {
    vec3 s = texture(uTex, (uv + uDir * uInvRes * float(i) * 1.6) * uSrc).rgb;
    if (uThresh > 0.0) s *= smoothstep(uThresh, uThresh + 0.3, dot(s, vec3(0.299, 0.587, 0.114)));
    c += s * w[abs(i)];
  }
  outColor = vec4(c, 1.0);
}`

export const FRAG_COMP = `#version 300 es
precision highp float;
uniform sampler2D uScene;
uniform sampler2D uBloom;
uniform vec2 uInvRes;
uniform float uStrength;
uniform float uScale;    // fraction of the scene texture that holds the image (dynamic resolution)
out vec4 outColor;
void main() {
  vec2 uv = gl_FragCoord.xy * uInvRes;
  vec2 suv = clamp(uv * uScale, 0.5 * uInvRes, vec2(uScale) - 0.5 * uInvRes);   // stay inside the rendered part
  vec3 c = texture(uScene, suv).rgb + texture(uBloom, uv).rgb * uStrength;
  float r = length(uv - 0.5) / 0.7071;
  c *= 1.0 - 0.62 * clamp((r - 0.52) / 0.48, 0.0, 1.0);   // edge vignette
  outColor = vec4(c, 1.0);
}`
