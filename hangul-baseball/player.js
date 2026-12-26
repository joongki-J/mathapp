// 사람 체형의 야구 선수. 관절 위치만 정하면 팔다리는 역운동학(IK)으로 이어 준다.
// 좌표: 1 = 1m, 홈 플레이트가 원점, 투수 쪽이 -z, 1루 쪽이 +x
import * as T from './vendor/three.module.min.js'

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
const UP = V(0, 1, 0)
const clamp = (x, a, b) => Math.min(b, Math.max(a, x))

/* ── 자세 ── 숫자 배열 하나로 저장해 쉽게 보간한다 */
const LAYOUT = { h: [0, 3], hy: [3, 1], cy: [4, 1], t: [5, 2], hl: [7, 3], hr: [10, 3], fl: [13, 3], fr: [16, 3], hd: [19, 1], hp: [20, 1], g: [21, 3], bd: [24, 3] }
const SIZE = 27
const ANGLES = [3, 4, 19]
const VECS = [0, 7, 10, 13, 16, 21, 24]
const STAND = { h: [0, .93, 0], hy: 0, cy: 0, t: [0, 0], hl: [.3, .92, .1], hr: [-.3, .92, .1], fl: [.14, 0, 0], fr: [-.14, 0, 0], hd: 0, hp: 0, g: [0, 1, .3], bd: [0, 1, 0] }

export function pose(o = {}, base = STAND) {
  const a = new Float32Array(SIZE), all = { ...base, ...o }
  for (const k in LAYOUT) { const [i, n] = LAYOUT[k]; n === 1 ? a[i] = all[k] : a.set(all[k], i) }
  return a
}
export function turn(p, a) {
  const o = p.slice(), c = Math.cos(a), s = Math.sin(a)
  for (const i of VECS) { const x = p[i], z = p[i + 2]; o[i] = x * c + z * s; o[i + 2] = z * c - x * s }
  o[5] = p[5] * c + p[6] * s; o[6] = p[6] * c - p[5] * s
  for (const i of ANGLES) o[i] += a
  return o
}
function mix(a, b, u) {
  const o = new Float32Array(SIZE)
  for (let i = 0; i < SIZE; i++) {
    let d = b[i] - a[i]
    if (ANGLES.includes(i)) d = Math.atan2(Math.sin(d), Math.cos(d))
    o[i] = a[i] + d * u
  }
  return o
}
// 시간이 붙은 자세들을 부드러운 곡선(에르미트)으로 잇는다
export function sample(keys, t) {
  const n = keys.length
  if (t <= keys[0][0]) return keys[0][1]
  if (t >= keys[n - 1][0]) return keys[n - 1][1]
  let k = 0; while (keys[k + 1][0] < t) k++
  const [t1, b] = keys[k], [t2, c] = keys[k + 1], [t0, a] = keys[k - 1] || keys[k], [t3, d] = keys[k + 2] || keys[k + 1]
  const L = t2 - t1, u = (t - t1) / L, u2 = u * u, u3 = u2 * u, o = new Float32Array(SIZE)
  for (let i = 0; i < SIZE; i++) {
    const m1 = (c[i] - a[i]) / (t2 - t0) * L, m2 = (d[i] - b[i]) / (t3 - t1) * L
    o[i] = (2 * u3 - 3 * u2 + 1) * b[i] + (u3 - 2 * u2 + u) * m1 + (3 * u2 - 2 * u3) * c[i] + (u3 - u2) * m2
  }
  return o
}

const D = Math.PI / 180
/* 오른손 투수: 와인드업 → 다리 들기 → 내딛기 → 릴리스 → 팔로스루 */
const set = { h: [0, .93, 0], hy: -88 * D, cy: -88 * D, hl: [-.27, 1.24, .05], hr: [-.27, 1.26, -.04], fl: [0, 0, .17], fr: [0, 0, -.17], hd: -20 * D }
export const RELEASE = 1.06
export const PITCH = [
  [0, pose(set)],
  [.45, pose({ ...set, h: [.02, .95, -.06], t: [.04, -.04], fl: [-.33, .72, .12], hl: [-.27, 1.36, .02], hr: [-.27, 1.38, -.06], hy: -100 * D, cy: -100 * D })],
  [.74, pose({ ...set, h: [0, .82, .42], t: [0, -.1], fl: [-.12, .2, 1.05], fr: [0, 0, -.17], hl: [-.1, 1.36, .95], hr: [-.12, .98, -.32], hy: -80 * D, cy: -92 * D, hd: -8 * D })],
  [.92, pose({ ...set, h: [0, .74, .82], t: [0, .06], fl: [.06, 0, 1.42], fr: [0, .03, -.13], hl: [.12, 1.3, 1.32], hr: [-.34, 1.66, .38], hy: -28 * D, cy: -62 * D, hd: 0 })],
  [RELEASE, pose({ ...set, h: [0, .76, 1.02], t: [.06, .42], fl: [.06, 0, 1.42], fr: [-.05, .16, -.02], hl: [.33, 1.08, 1.24], hr: [-.26, 1.72, 1.72], hy: 4 * D, cy: 18 * D, hd: 0 })],
  [1.24, pose({ ...set, h: [.02, .72, 1.12], t: [.1, .85], fl: [.06, 0, 1.42], fr: [-.3, .5, .25], hl: [.35, .98, 1.1], hr: [.3, .62, 1.75], hy: 25 * D, cy: 58 * D, hd: 0, hp: -.3 })],
  [1.62, pose({ ...set, h: [0, .8, 1.3], t: [0, .4], fl: [.24, 0, 1.42], fr: [-.34, 0, 1.36], hl: [.24, .85, 1.75], hr: [-.2, .85, 1.72], hy: 0, cy: 8 * D, hd: 0 })],
]
/* 오른손 타자(가슴은 +x, 투수는 -z 쪽) */
const box = { h: [0, .87, .05], hy: 88 * D, cy: 80 * D, t: [.14, .02], fl: [.02, 0, -.38], fr: [0, 0, .42], hd: 164 * D, g: [.16, 1.4, .36], bd: [-.38, .86, .32] }
export const CONTACT = .36
export const STANCE = pose(box)
export const SWING = [
  [0, STANCE],
  [.14, pose({ ...box, h: [0, .86, .1], cy: 70 * D, fl: [.03, .13, -.44], g: [.1, 1.42, .47], bd: [-.45, .84, .3] })],
  [.26, pose({ ...box, h: [.02, .84, -.04], hy: 128 * D, cy: 100 * D, fl: [.02, 0, -.62], g: [.36, 1.22, .24], bd: [-.1, .42, .9] })],
  [.31, pose({ ...box, h: [.02, .84, -.08], hy: 150 * D, cy: 130 * D, fl: [.02, 0, -.62], fr: [.04, .05, .38], g: [.52, 1.06, .06], bd: [.72, .02, .69] })],
  [CONTACT, pose({ ...box, h: [.02, .85, -.1], hy: 168 * D, cy: 156 * D, fl: [.02, 0, -.62], fr: [.06, .09, .34], g: [.5, 1.02, -.2], bd: [.95, -.14, -.28] })],
  [.42, pose({ ...box, h: [.02, .86, -.12], hy: 176 * D, cy: 186 * D, fl: [.02, 0, -.62], fr: [.08, .1, .3], g: [.3, 1.12, -.5], bd: [.12, .12, -.98] })],
  [.5, pose({ ...box, h: [.02, .88, -.13], hy: 182 * D, cy: 212 * D, fl: [.02, 0, -.62], fr: [.08, .1, .28], g: [-.12, 1.36, -.46], bd: [-.93, .3, -.2] })],
  [.68, pose({ ...box, h: [0, .89, -.12], hy: 188 * D, cy: 226 * D, fl: [.02, 0, -.62], fr: [.08, .1, .26], g: [-.28, 1.46, -.24], bd: [-.52, .1, .85] })],
]
export const READY = pose({ h: [0, .74, -.08], t: [0, .42], hl: [.2, .72, .4], hr: [-.2, .72, .38], fl: [.34, 0, .02], fr: [-.34, 0, .02] })
export const CROUCH = pose({ h: [0, .4, -.12], t: [0, .3], hl: [.1, .78, .5], hr: [-.22, .5, .02], fl: [.3, 0, .06], fr: [-.3, 0, .06] })
export const LEAD = pose({ h: [0, .8, 0], t: [0, .3], hl: [.28, .78, .28], hr: [-.28, .78, .28], fl: [.36, 0, 0], fr: [-.36, 0, 0] })
export const CHEER = pose({ hl: [.36, 1.98, .06], hr: [-.36, 1.98, .06] })
export const THROW = [
  [0, pose({ h: [0, .85, 0], hy: -70 * D, cy: -80 * D, hl: [-.05, 1.35, .5], hr: [-.2, 1.5, -.45], fl: [0, .1, .35], fr: [0, 0, -.25] })],
  [.16, pose({ h: [0, .84, .2], t: [0, .15], hy: -25 * D, cy: -50 * D, hl: [.2, 1.2, .5], hr: [-.4, 1.72, -.1], fl: [.08, 0, .6], fr: [0, 0, -.25] })],
  [.28, pose({ h: [0, .84, .35], t: [0, .35], hy: 5 * D, cy: 20 * D, hl: [.3, 1.1, .3], hr: [-.2, 1.7, .95], fl: [.08, 0, .6], fr: [-.05, .15, -.1] })],
  [.55, pose({ h: [0, .86, .4], t: [0, .4], hy: 10 * D, cy: 40 * D, hl: [.3, 1.0, .3], hr: [.15, .75, .9], fl: [.12, 0, .6], fr: [-.16, 0, .3] })],
]
export function running(dist, speed = 8) {
  const a = dist * 2.05, k = clamp(speed / 8, .45, 1), foot = (x, q) => [x, .44 * k * Math.max(0, -Math.sin(q)), .46 * k * Math.cos(q)]
  const arm = (x, q) => [x, 1.12 + .16 * Math.cos(q), .06 + .34 * k * Math.cos(q)]
  return pose({
    h: [0, .87 + .035 * Math.cos(2 * a), 0], t: [0, .2 * k], hy: .16 * Math.cos(a), cy: -.24 * Math.cos(a),
    fl: foot(.09, a), fr: foot(-.09, a + Math.PI), hl: arm(.25, a + Math.PI), hr: arm(-.25, a),
  })
}

/* ── 몸 ── */
const lathe = (pts, seg = 14) => new T.LatheGeometry(pts.map(([r, y]) => new T.Vector2(r, y)), seg)
const G = {
  torso: lathe([[.0, -.02], [.145, 0], [.15, .08], [.155, .18], [.178, .3], [.192, .39], [.18, .45], [.12, .5], [.06, .525], [0, .53]], 22).scale(1, 1, .68),
  belt: new T.CylinderGeometry(.149, .149, .042, 22, 1, true).scale(1, 1, .7),
  pelvis: new T.SphereGeometry(.158, 18, 12).scale(1, .8, .78),
  upper: lathe([[0, -.06], [.05, -.045], [.07, 0], [.072, .22], [.07, .5], [.064, .8], [.062, .84], [0, .85]]),
  fore: lathe([[0, 0], [.043, .02], [.049, .25], [.043, .6], [.031, 1], [0, 1.03]]),
  hand: new T.SphereGeometry(.047, 10, 8).scale(.85, 1.15, 1),
  thigh: lathe([[0, -.05], [.075, -.02], [.098, .1], [.096, .35], [.082, .7], [.072, 1], [0, 1.08]]),
  shin: lathe([[0, -.06], [.066, -.03], [.071, .15], [.074, .3], [.066, .55], [.06, .62], [0, .63]]),
  sock: lathe([[.052, .5], [.05, .62], [.041, .85], [.04, 1.05]]),
  shoe: new T.SphereGeometry(.06, 14, 10).scale(.82, .82, 2.25).translate(0, -.035, .055),
  sole: new T.CylinderGeometry(.05, .05, .018, 14).scale(.98, 1, 2.62).translate(0, -.078, .055),
  neck: new T.CylinderGeometry(.052, .062, .12, 12),
  skull: new T.SphereGeometry(.105, 20, 16).scale(.9, 1.15, 1),
  jaw: new T.SphereGeometry(.076, 14, 10).scale(.98, .85, 1).translate(0, -.064, .024),
  nose: new T.ConeGeometry(.015, .04, 7).rotateX(-.35).translate(0, -.022, .108),
  ear: new T.SphereGeometry(.022, 8, 6).scale(.5, 1, .8),
  eye: new T.SphereGeometry(.0105, 8, 6).scale(1.25, .85, .5),
  brow: new T.BoxGeometry(.034, .006, .01),
  hair: new T.SphereGeometry(.11, 16, 10, 0, Math.PI * 2, 0, 1.95).scale(.92, 1.1, 1).rotateX(-.42),
  cap: new T.SphereGeometry(.116, 20, 10, 0, Math.PI * 2, 0, 1.5).scale(.93, 1.05, 1.03).translate(0, .025, -.002),
  brim: new T.CylinderGeometry(.087, .087, .009, 20, 1, false, -1.57, 3.14).scale(1, 1, 1.12).rotateX(.14).translate(0, .034, .085),
  helmet: new T.SphereGeometry(.13, 22, 12, 0, Math.PI * 2, 0, 1.62).scale(.93, 1.08, 1.05).translate(0, .02, -.005),
  flap: new T.SphereGeometry(.062, 12, 10).scale(.35, 1.15, 1).translate(.104, -.045, .006),
  glove: new T.SphereGeometry(.105, 14, 10).scale(1, 1.15, .5),
  finger: new T.CapsuleGeometry(.024, .09, 3, 7),
  bat: lathe([[0, -.03], [.026, -.028], [.026, -.012], [.0135, .0], [.0135, .22], [.019, .42], [.032, .62], [.034, .8], [.026, .838], [0, .842]]),
  guard: new T.SphereGeometry(.2, 16, 10, 0, Math.PI, .5, 1.9).scale(1, 1.25, .75),
  cage: new T.TorusGeometry(.085, .008, 6, 14),
}
const std = (color, roughness = .82, extra = {}) => new T.MeshStandardMaterial({ color, roughness, ...extra })
const SKIN = [0xe9b48d, 0xdca27a, 0xf0c09b].map(c => std(c, .62))
const M = { hair: std(0x17120f, .9), eye: std(0x15100e, .3), leather: std(0x8a4a21, .7), sole: std(0xf2f2f2), belt: std(0x14161c, .5), wood: std(0xd9a866, .38), grip: std(0x1b1b1f), steel: std(0x20242e, .35, { metalness: .5 }) }

// 공격 팀과 수비 팀이 바뀌면 이 재질의 색만 바꾼다
export function makeKit() { return { shirt: 0xffffff, name: '', ink: '#123', pants: std(0xf4f4f0), main: std(0x1b4fb0), cap: std(0x1b4fb0, .6), helmet: std(0x1b4fb0, .18, { metalness: .15 }), players: [] } }
export function dress(kit, team) {
  Object.assign(kit, { shirt: team.shirt, name: team.name, ink: team.ink })
  kit.pants.color.set(team.pants); for (const k of ['main', 'cap', 'helmet']) kit[k].color.set(team.main)
  kit.players.forEach(p => p.drawJersey())
}

const tmp = { a: V(), b: V(), c: V(), d: V(), e: V(), q: new T.Quaternion(), r: new T.Quaternion() }
export class Player {
  constructor(kit, number, { role = 'field', skin = 0 } = {}) {
    this.kit = kit; this.number = number; this.role = role
    this.root = new T.Group(); this.pos = this.root.position
    this.now = pose(); this.from = null; this.blend = 1; this.act = () => STANDING
    this.reach = null; this.face = 0; this.travel = 0
    const s = SKIN[skin % 3], add = (g, m, shadow = true) => { const o = new T.Mesh(g, m); o.castShadow = shadow; o.receiveShadow = false; this.root.add(o); return o }
    this.canvas = document.createElement('canvas'); this.canvas.width = 512; this.canvas.height = 256
    this.tex = new T.CanvasTexture(this.canvas); this.tex.colorSpace = T.SRGBColorSpace; this.tex.wrapS = T.RepeatWrapping; this.tex.anisotropy = 4
    this.shirt = std(0xffffff, .85, { map: this.tex })
    const sleeve = this.sleeve = std(0xffffff, .85)
    this.torso = add(G.torso, this.shirt); this.belt = add(G.belt, M.belt, false); this.pelvis = add(G.pelvis, kit.pants)
    this.arm = [0, 1].map(() => ({ up: add(G.upper, sleeve), low: add(G.fore, s), hand: add(G.hand, s, false) }))
    this.leg = [0, 1].map(() => ({ up: add(G.thigh, kit.pants), low: add(G.shin, kit.pants), sock: add(G.sock, kit.main, false), shoe: add(G.shoe, kit.main) }))
    this.leg.forEach(l => l.shoe.add(new T.Mesh(G.sole, M.sole)))
    this.neck = add(G.neck, s, false)
    const head = this.head = new T.Group(); this.root.add(head)
    const h = (g, m, x = 0, y = 0, z = 0) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); head.add(o); return o }
    h(G.skull, s).castShadow = true; h(G.jaw, s); h(G.nose, s); h(G.ear, s, .096, -.02, 0); h(G.ear, s, -.096, -.02, 0); h(G.hair, M.hair)
    for (const x of [-.036, .036]) { h(G.eye, M.eye, x, -.002, .1); h(G.brow, M.hair, x, .018, .101) }
    if (role === 'bat') { h(G.helmet, kit.helmet); h(G.flap, kit.helmet); h(G.brim, kit.helmet, 0, .004, .012) }
    else { h(G.cap, kit.cap); h(G.brim, kit.cap) }
    if (role === 'catch') {
      for (const y of [-.075, -.03, .015]) { const c = h(G.cage, M.steel, 0, y, .062); c.rotation.x = Math.PI / 2; c.scale.set(1.15, 1.05, 1) }
      this.guard = add(G.guard, kit.main, false)
    }
    if (role !== 'bat') {
      const g = this.glove = new T.Group(); this.root.add(g)
      g.add(new T.Mesh(G.glove, M.leather)); [-.075, -.027, .022, .068].forEach((x, i) => { const f = new T.Mesh(G.finger, M.leather); f.position.set(x, .11 - Math.abs(i - 1.5) * .012, .012); f.rotation.z = -x * 3; g.add(f) })
      g.children.forEach(x => x.castShadow = true)
    } else {
      this.bat = add(G.bat, M.wood)
      const grip = new T.Mesh(new T.CylinderGeometry(.0155, .0155, .24, 10), M.grip); grip.position.y = .11; this.bat.add(grip)
    }
    kit.players.push(this)
  }
  drawJersey() {
    const c = this.canvas.getContext('2d'), k = this.kit
    c.fillStyle = k.shirt; c.fillRect(0, 0, 512, 256); this.sleeve.color.set(k.shirt)
    c.globalAlpha = .1; c.fillStyle = k.ink; for (let x = 0; x < 512; x += 16) c.fillRect(x, 0, 2, 256); c.globalAlpha = 1
    c.textAlign = 'center'; c.lineJoin = 'round'
    c.font = '900 34px sans-serif'; for (const x of [0, 512]) { c.fillRect(x - 1.5, 0, 3, 256); c.fillText(k.name, x, 116) }   // 앞면: 팀 이름
    c.font = '900 22px sans-serif'; c.fillText(k.name, 256, 84); c.font = '900 84px sans-serif'; c.fillText(this.number, 256, 162)   // 등번호
    this.tex.needsUpdate = true
  }
  play(act, blend = .16) { this.from = this.now.slice(); this.blend = blend ? 0 : 1; this.blendTime = blend; this.act = act; this.clock = 0; return this }
  hold(p, face = 0, blend) { const q = turn(p, face); this.face = face; return this.play(() => q, blend) }
  animate(keys, face = 0, then) { this.face = face; return this.play(t => { if (then && t >= keys[keys.length - 1][0]) { const f = then; then = null; f() } return turn(sample(keys, t), face) }, .08) }
  // 경유점을 따라 달리고 도착하면 done 을 부른다
  run(points, speed, done, delay = 0) {
    points = points.map(p => p.clone()); let wait = delay, dist = 0, v = 0
    return this.play((t, dt) => {
      if ((wait -= dt) > 0) return this.now
      if (!points.length) return this.now
      v = Math.min(speed, v + dt * 16); let step = v * dt; dist += step
      while (step > 0 && points.length) {
        tmp.a.copy(points[0]).sub(this.pos); tmp.a.y = 0; const L = tmp.a.length()
        if (L > .01) { const want = Math.atan2(tmp.a.x, tmp.a.z), d = Math.atan2(Math.sin(want - this.face), Math.cos(want - this.face)); this.face += d * Math.min(1, dt * 11) }
        if (L <= step) { this.pos.x = points[0].x; this.pos.z = points[0].z; points.shift(); step -= L } else { this.pos.addScaledVector(tmp.a, step / L); step = 0 }
      }
      const p = turn(running(dist, v), this.face)
      if (!points.length) { const f = done; done = null; f && f() }
      return p
    })
  }
  // 몸은 그대로 두고 기준점만 옮긴다(투구 뒤 앞으로 나간 만큼)
  rebase(x, z) { this.pos.x += x; this.pos.z += z; for (const i of VECS) { this.now[i] -= x; this.now[i + 2] -= z } }
  handWorld(out, left) { return out.copy(this.arm[left ? 0 : 1].hand.position).add(this.pos) }
  update(dt) {
    if (!this.root.visible) return
    this.clock = (this.clock || 0) + dt
    const act = this.act, p = act(this.clock, dt)
    if (this.act === act) {
      if (this.blend < 1) { this.blend = Math.min(1, this.blend + dt / this.blendTime); this.now = mix(this.from, p, this.blend) } else this.now = p
    }
    this.apply(this.now)
  }
  apply(p) {
    const { a, b, c, d, e, q, r } = tmp
    const H = V(p[0], p[1], p[2]), up = V(p[5], 1, p[6]).normalize()
    q.setFromUnitVectors(UP, up); r.setFromAxisAngle(UP, p[4]); q.multiply(r)          // 가슴
    const hipQ = new T.Quaternion().setFromAxisAngle(UP, p[3]), fwd = V(0, 0, 1).applyQuaternion(q), hipF = V(0, 0, 1).applyQuaternion(hipQ)
    this.torso.position.copy(H); this.torso.quaternion.copy(q)
    this.belt.position.copy(H).addScaledVector(up, .012); this.belt.quaternion.copy(q)
    this.pelvis.position.copy(H).y -= .045; this.pelvis.quaternion.copy(hipQ)
    if (this.guard) { this.guard.position.copy(H).addScaledVector(up, .24); this.guard.quaternion.copy(q) }
    this.neck.position.copy(H).addScaledVector(up, .55).addScaledVector(fwd, .008); this.neck.quaternion.copy(q)
    this.head.position.copy(H).addScaledVector(up, .6).add(a.set(0, .09, 0)).addScaledVector(fwd, .02)
    this.head.rotation.set(-p[20], p[19], 0, 'YXZ')
    const bat = this.role === 'bat' && this.bat.visible
    if (bat) { d.set(p[24], p[25], p[26]).normalize(); this.bat.position.set(p[21], p[22], p[23]); this.bat.quaternion.setFromUnitVectors(UP, d) }
    for (let i = 0; i < 2; i++) {
      const side = i ? -1 : 1, arm = this.arm[i], leg = this.leg[i]
      const sh = a.set(side * .185, .43, 0).applyQuaternion(q).add(H)
      const k = i ? 10 : 7, hand = b.set(p[k], p[k + 1], p[k + 2])
      if (bat) hand.set(p[21], p[22], p[23]).addScaledVector(d, i ? .135 : .045)
      else if (i === 0 && this.reach) hand.copy(this.reach).sub(this.pos)
      const pole = c.set(side * .55, -1, -.35).applyQuaternion(q)
      limb(arm.up, arm.low, sh, hand, .29, .27, pole)
      arm.hand.position.copy(hand).addScaledVector(e, .035); arm.hand.quaternion.copy(arm.low.quaternion)
      const hip = a.set(side * .088, -.07, 0).applyQuaternion(hipQ).add(H), j = i ? 16 : 13
      const ankle = b.set(p[j], p[j + 1] + .09, p[j + 2])
      limb(leg.up, leg.low, hip, ankle, .43, .41, c.copy(hipF).addScaledVector(V(side, 0, 0).applyQuaternion(hipQ), this.role === 'catch' ? .8 : .18))
      leg.sock.position.copy(leg.low.position); leg.sock.quaternion.copy(leg.low.quaternion); leg.sock.scale.copy(leg.low.scale)
      leg.shoe.position.copy(ankle); const lift = clamp(p[j + 1] * 1.7, 0, 1.0); leg.shoe.rotation.set(lift, p[3], 0, 'YXZ')
    }
    if (this.glove) { this.glove.position.copy(this.arm[0].hand.position); this.glove.quaternion.setFromAxisAngle(UP, p[4]) }
  }
}
const STANDING = pose()
// 두 마디 팔다리 풀이. end 는 실제로 닿은 위치로 바뀐다
function limb(up, low, from, end, l1, l2, pole) {
  const dir = tmp.e.copy(end).sub(from), L = clamp(dir.length(), .08, l1 + l2 - .002); dir.normalize()
  const x = clamp((l1 * l1 + L * L - l2 * l2) / (2 * L), -l1, l1), h = Math.sqrt(Math.max(0, l1 * l1 - x * x))
  const bend = pole.addScaledVector(dir, -pole.dot(dir)).normalize()
  const joint = V().copy(from).addScaledVector(dir, x).addScaledVector(bend, h)
  end.copy(from).addScaledVector(dir, L)
  up.position.copy(from); up.quaternion.setFromUnitVectors(UP, dir.copy(joint).sub(from).normalize()); up.scale.set(1, l1, 1)
  low.position.copy(joint); low.quaternion.setFromUnitVectors(UP, dir.copy(end).sub(joint).normalize()); low.scale.set(1, l2, 1)
}
