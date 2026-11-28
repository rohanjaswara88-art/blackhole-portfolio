import * as THREE from 'three'
import { journey } from './journey'

// One shared camera for the black-hole shader and the three.js ship.
// World "U" = the shader's world with x mirrored (three.js is right-handed, the shader's basis is not).
// The black hole sits at the origin, disk in the y = 0 plane, horizon radius 1.
// solvePose() is a pure function of the scroll-driven `journey` values, so scrubbing backwards is exact.

const V = (x, y, z) => new THREE.Vector3(x, y, z)
const m4 = new THREE.Matrix4()
const qRoll = new THREE.Quaternion()
const ZAXIS = V(0, 0, 1)

// Narrow (portrait) screens widen the vertical field of view so the scene still fits.
export const effFov = (fov, aspect) => (2 * Math.atan(Math.tan((fov * Math.PI) / 360) * Math.max(1, 1.1 / aspect)) * 180) / Math.PI

export function createPose() {
  return {
    cam: { position: new THREE.Vector3(), quaternion: new THREE.Quaternion(), fov: 50 },
  }
}

const tmp = { f: V(0, 0, 0), r: V(0, 0, 0), u: V(0, 0, 0), t: V(0, 0, 0), up: V(0, 1, 0) }

export function solvePose(out, time) {
  const J = journey
  const el = (J.el * Math.PI) / 180
  const pos = out.cam.position.set(-J.D * Math.sin(J.az) * Math.cos(el), J.D * Math.sin(el), -J.D * Math.cos(J.az) * Math.cos(el))

  // Frame the hole off-centre (so text can sit opposite it) by aiming slightly beside it.
  tmp.f.copy(pos).negate().normalize()
  tmp.r.crossVectors(tmp.f, tmp.up).normalize()
  tmp.u.crossVectors(tmp.r, tmp.f).normalize()
  const half = J.D * Math.tan((50 * Math.PI) / 360) // half height of the view at the hole
  const portrait = J.aspect < 0.95
  const sx = portrait ? 0 : -J.lx * half * Math.min(J.aspect, 2) * 0.55
  const sy = portrait ? -Math.abs(J.lx) * half * 0.6 : -J.ly * half
  tmp.t.set(0, 0, 0).addScaledVector(tmp.r, sx).addScaledVector(tmp.u, sy)

  // Matrix4.lookAt(eye, target, up) builds a rotation whose -Z axis points at the target (camera convention)
  m4.lookAt(pos, tmp.t, tmp.up)
  out.cam.quaternion.setFromRotationMatrix(m4)
  qRoll.setFromAxisAngle(ZAXIS, -J.roll)
  out.cam.quaternion.multiply(qRoll)
  out.cam.fov = 50

  return out
}

// Where the black hole (the origin) lands on screen, in normalised device coords (-1..1, y up).
export function holeNDC(pose, aspect, out) {
  const q = pose.cam.quaternion
  const f = tmp.f.set(0, 0, -1).applyQuaternion(q)
  const r = tmp.r.set(1, 0, 0).applyQuaternion(q)
  const u = tmp.u.set(0, 1, 0).applyQuaternion(q)
  const toHole = tmp.t.copy(pose.cam.position).negate()
  const df = toHole.dot(f)
  const tanY = Math.tan((effFov(pose.cam.fov, aspect) * Math.PI) / 360)
  out.x = toHole.dot(r) / df / (tanY * aspect)
  out.y = toHole.dot(u) / df / tanY
  return out
}

// camera basis in the shader's (x-mirrored) world
export function shaderCamera(pose, aspect) {
  const q = pose.cam.quaternion
  const f = tmp.f.set(0, 0, -1).applyQuaternion(q)
  const r = tmp.r.set(1, 0, 0).applyQuaternion(q)
  const u = tmp.u.set(0, 1, 0).applyQuaternion(q)
  const p = pose.cam.position
  return {
    pos: [-p.x, p.y, p.z],
    fwd: [-f.x, f.y, f.z],
    right: [-r.x, r.y, r.z],
    up: [-u.x, u.y, u.z],
    tanY: Math.tan((effFov(pose.cam.fov, aspect) * Math.PI) / 360),
  }
}
