// 3D 야구장과 경기 연출. 한글 문제나 점수 규칙은 모르고, 시키는 장면만 보여 준다.
import * as T from './vendor/three.module.min.js'
import { Player, makeKit, dress, pose, PITCH, RELEASE, STANCE, SWING, CONTACT, READY, CROUCH, LEAD, CHEER, THROW } from './player.js?v=6'

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
const rand = (a, b) => a + Math.random() * (b - a), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, u) => a + (b - a) * u
export const CANCEL = Symbol('cancel')
const BASE = [V(0, 0, 0), V(19.4, 0, -19.4), V(0, 0, -38.8), V(-19.4, 0, -19.4), V(0, 0, 0)]
const SPOT = { p: V(0, .25, -18.44), c: V(.06, 0, 1.25), b1: V(16.5, 0, -25), b2: V(9.5, 0, -40), ss: V(-9.5, 0, -40), b3: V(-17, 0, -25.5), lf: V(-37, 0, -72), cf: V(0, 0, -88), rf: V(37, 0, -72) }
const BOX = V(-.92, 0, .12), PLATE = V(.12, .95, -.42), BOWL = V(0, 0, -50), WALL = 70

export function createStage(canvas) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.12
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap
  let ratio = Math.min(devicePixelRatio || 1, 2)
  const scene = new T.Scene(); scene.fog = new T.Fog(0x1a2550, 120, 420)
  const camera = new T.PerspectiveCamera(40, 1, .1, 700)
  scene.add(new T.HemisphereLight(0xdfe9ff, 0x6a7a55, 1.7))
  const key = new T.DirectionalLight(0xfff4e0, 2.5), rim = new T.DirectionalLight(0xbfd4ff, .9)
  key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -.0004; key.shadow.normalBias = .03
  scene.add(key, key.target, rim); rim.position.set(-40, 40, -70)
  const shared = { time: { value: 0 }, joy: { value: .1 } }
  const board = buildPark(scene, shared)

  /* ── 선수들 ── */
  const fieldKit = makeKit(), batKit = makeKit(), men = {}
  const numbers = { p: 11, c: 27, b1: 52, b2: 4, ss: 7, b3: 10, lf: 51, cf: 25, rf: 34 }
  Object.keys(SPOT).forEach((k, i) => { men[k] = new Player(fieldKit, numbers[k], { role: k === 'c' ? 'catch' : 'field', skin: i }); scene.add(men[k].root) })
  const hitters = [3, 8, 15, 22, 35, 47].map((n, i) => { const p = new Player(batKit, n, { role: 'bat', skin: i }); scene.add(p.root); return p })
  const blobMat = new T.MeshBasicMaterial({ map: radial('rgba(0,0,0,.55)', 'rgba(0,0,0,0)'), transparent: true, depthWrite: false })
  for (const p of [...Object.values(men), ...hitters]) { const b = new T.Mesh(new T.PlaneGeometry(1.5, 1.5).rotateX(-Math.PI / 2), blobMat); b.position.y = .035; p.root.add(b) }

  /* ── 공 ── */
  const ballCanvas = document.createElement('canvas'); ballCanvas.width = 512; ballCanvas.height = 256
  const ballTex = new T.CanvasTexture(ballCanvas); ballTex.colorSpace = T.SRGBColorSpace; ballTex.anisotropy = 8
  const ball = new T.Mesh(new T.SphereGeometry(1, 28, 18).rotateY(-Math.PI / 2), new T.MeshStandardMaterial({ map: ballTex, roughness: .5, emissive: 0xffffff, emissiveMap: ballTex, emissiveIntensity: .35 }))
  ball.castShadow = true; scene.add(ball); let ballMode = null, ballSize = .05, ballFaces = true
  const ballShade = new T.Mesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), blobMat); scene.add(ballShade)
  const TRAIL = 26, trailPos = new Float32Array(TRAIL * 3), trailGeo = new T.BufferGeometry(), trailCol = new Float32Array(TRAIL * 4).fill(1)
  trailGeo.setAttribute('position', new T.BufferAttribute(trailPos, 3)); trailGeo.setAttribute('color', new T.BufferAttribute(trailCol, 4))
  const trail = new T.Points(trailGeo, new T.PointsMaterial({ size: .5, map: radial('#fff', 'rgba(255,255,255,0)'), vertexColors: true, transparent: true, depthWrite: false })); trail.frustumCulled = false; scene.add(trail)
  function paintBall(letter) {
    const c = ballCanvas.getContext('2d'); c.fillStyle = '#fbfaf5'; c.fillRect(0, 0, 512, 256)
    c.strokeStyle = '#d3292f'; c.lineWidth = 5
    for (const s of [-1, 1]) { c.beginPath(); for (let y = 0; y <= 256; y += 6) c.lineTo(256 + s * (62 + 20 * Math.cos((y - 128) / 41)), y); c.stroke(); for (let y = 6; y < 256; y += 13) { const x = 256 + s * (62 + 20 * Math.cos((y - 128) / 41)); c.beginPath(); c.moveTo(x - 8, y - 4); c.lineTo(x, y); c.lineTo(x + 8, y - 4); c.stroke() } }
    if (letter) { c.fillStyle = '#0d2350'; c.font = '900 92px "Apple SD Gothic Neo","Malgun Gothic",sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.save(); c.translate(256, 134); c.fillText(letter, 0, 0); c.restore() }
    ballTex.needsUpdate = true
  }

  /* ── 불꽃놀이 ── */
  const SPARK = 900, sp = { p: new Float32Array(SPARK * 3).fill(-999), v: new Float32Array(SPARK * 3), c: new Float32Array(SPARK * 3), base: new Float32Array(SPARK * 3), life: new Float32Array(SPARK) }, sparkGeo = new T.BufferGeometry()
  sparkGeo.setAttribute('position', new T.BufferAttribute(sp.p, 3)); sparkGeo.setAttribute('color', new T.BufferAttribute(sp.c, 3))
  const sparks = new T.Points(sparkGeo, new T.PointsMaterial({ size: 1.5, map: radial('#fff', 'rgba(255,255,255,0)'), vertexColors: true, transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false })); sparks.frustumCulled = false; scene.add(sparks)
  let nextSpark = 0
  function burst(at, n = 130, power = 17) {
    const col = new T.Color().setHSL(Math.random(), .95, .62)
    for (let i = 0; i < n; i++) { const k = nextSpark = (nextSpark + 1) % SPARK, d = V(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(power * rand(.75, 1)); at.toArray(sp.p, k * 3); d.toArray(sp.v, k * 3); col.toArray(sp.base, k * 3); sp.life[k] = rand(1.2, 2) }
    api.sound('boom')
  }
  function stepSparks(dt) {
    for (let k = 0; k < SPARK; k++) if (sp.life[k] > 0) {
      sp.life[k] -= dt; const j = k * 3, f = Math.max(0, sp.life[k]), drag = Math.exp(-dt * 1.4)
      sp.v[j] *= drag; sp.v[j + 1] = sp.v[j + 1] * drag - dt * 5; sp.v[j + 2] *= drag
      for (let a = 0; a < 3; a++) { sp.p[j + a] += sp.v[j + a] * dt; sp.c[j + a] = sp.base[j + a] * Math.min(1, f) * 1.3 }
      if (f <= 0) sp.p[j + 1] = -999
    }
    sparkGeo.attributes.position.needsUpdate = sparkGeo.attributes.color.needsUpdate = true
  }

  /* ── 카메라 ── pos/look 외에 hw(가로 시야), vh(최소 세로 시야), up(아래 UI만큼 화면을 올리는 비율) */
  const cam = { pos: V(0, 3, 8), look: V(0, 1, -10), hw: .27, vh: .3, up: .14 }, want = { pos: V(), look: V(), hw: .27, vh: .3, up: .14 }
  let shot = null, stiff = 5, shake = 0, W = 1, H = 1
  const wide = () => clamp(W / H, .45, 2)
  const SHOTS = {
    menu: t => { want.pos.set(1.75 + Math.sin(t * .25) * .35, 1.25, -3.7); want.look.set(W > H ? .35 : -.5, 1.22, .3); want.hw = .2; want.vh = .3; want.up = .02 },
    bat: () => { want.pos.set(-.12, 2.35, 6.3); want.look.set(-.2, 1.0, -12); want.hw = .245; want.vh = .36; want.up = W > H ? .22 : .135 },
    batPitch: () => { want.pos.set(-.12, 2.3, 5.8); want.look.set(-.2, 1.0, -12); want.hw = .245; want.vh = .34; want.up = .07 },
    mound: () => { want.pos.set(2.3, 3.7, -36); want.look.set(-.1, 1.25, -8); want.hw = .12; want.vh = .19; want.up = .15 },
    moundPitch: () => { want.pos.set(2.1, 3.4, -33); want.look.set(-.1, 1.15, -6); want.hw = .105; want.vh = .16; want.up = .06 },
    follow: () => { const b = ball.position, d = Math.hypot(b.x, b.z); want.pos.set(b.x * .3, clamp(6 + d * .07, 6, 13), 11 - d * .42); want.look.set(b.x, Math.max(1, b.y * .92), b.z); const far = want.pos.distanceTo(b); want.hw = clamp(8 / far, .13, .3); want.vh = clamp(10 / far, .2, .36); want.up = .02 },
    sky: () => { want.pos.set(landing.x * .3, 8, -28); want.look.set(landing.x * .8, 25, landing.z); want.hw = .27; want.vh = .42; want.up = 0 },
    first: () => { want.pos.set(5, 5, 7); want.look.set(16.2, .9, -16.4); want.hw = .19; want.vh = .24; want.up = 0 },
    runner: () => { const r = api.star; want.pos.set(r.pos.x * .55 + 1.5, 1.7, r.pos.z * .55 - 5.5); want.look.set(r.pos.x, 1.15, r.pos.z); want.hw = .17; want.vh = .26; want.up = 0 },
    plate: () => { want.pos.set(-5.5, 1.7, -7); want.look.set(-.6, 1.0, .6); want.hw = .17; want.vh = .25; want.up = .02 },
    win: t => { want.pos.set(Math.sin(t * .16) * 7, 2.1, -7.5); want.look.set(0, 2.4, -18.4); want.hw = .3; want.vh = .4; want.up = W > H ? .06 : .1 },
  }
  function setShot(name, cut = true, k = 5) { shot = SHOTS[name]; stiff = k; if (cut) { shotClock = 0; shot(0); copyCam(1) } }
  let shotClock = 0; const landing = V()
  function copyCam(u) { cam.pos.lerp(want.pos, u); cam.look.lerp(want.look, u); for (const k of ['hw', 'vh', 'up']) cam[k] = lerp(cam[k], want[k], u) }
  function stepCam(dt) {
    shotClock += dt; shot(shotClock); copyCam(1 - Math.exp(-dt * stiff))
    camera.position.copy(cam.pos); shake *= Math.exp(-dt * 8); camera.position.y += Math.sin(shotClock * 90) * shake; camera.lookAt(cam.look)
    camera.fov = 2 * Math.atan(Math.max(cam.vh, cam.hw / wide())) * 180 / Math.PI
    camera.setViewOffset(W, H, 0, H * cam.up, W, H)
    const f = V().copy(cam.look).sub(cam.pos).setY(0).normalize(), far = shot === SHOTS.follow, mound = shot === SHOTS.mound || shot === SHOTS.moundPitch
    const c = far ? V(ball.position.x, 0, ball.position.z) : mound ? V(0, 0, -9) : V(cam.pos.x, 0, cam.pos.z).addScaledVector(f, 7), s = far ? 22 : mound ? 13 : 9
    key.target.position.copy(c); key.position.copy(c).add(V(24, 46, 22)); const o = key.shadow.camera
    if (o.right !== s) { o.left = o.bottom = -s; o.right = o.top = s; o.near = 5; o.far = 110; o.updateProjectionMatrix() }
  }
  function resize() { W = canvas.clientWidth || 1; H = canvas.clientHeight || 1; renderer.setPixelRatio(ratio); renderer.setSize(W, H, false); camera.aspect = W / H }
  new ResizeObserver(resize).observe(canvas); resize()

  /* ── 시계 ── 일시정지하면 모든 연출이 함께 멈춘다 */
  let speed = 1, now = 0, timers = []
  const wait = s => new Promise((ok, no) => timers.push({ at: now + s, ok, no }))
  const after = (s, f) => timers.push({ at: now + s, ok: f, no() { } })
  function step(real) {
    const dt = real * speed; now += dt; shared.time.value += dt; shared.joy.value += (.12 - shared.joy.value) * Math.min(1, dt * .35)
    for (const t of timers.filter(t => t.at <= now).sort((a, b) => a.at - b.at)) { timers.splice(timers.indexOf(t), 1); t.ok() }
    if (ballMode) ballMode(dt)
    for (const k in men) men[k].update(dt)
    for (const h of hitters) h.update(dt)
    if (ballMode && ballMode.late) ballMode.late()
    ball.scale.setScalar(ballSize); if (ballFaces) ball.lookAt(camera.position); else ball.rotation.x += dt * 9
    ballShade.visible = ball.visible; ballShade.position.set(ball.position.x, .04, ball.position.z); ballShade.scale.setScalar(ballSize * 5)
    if (trail.visible) { trailPos.copyWithin(3, 0, (TRAIL - 1) * 3); ball.position.toArray(trailPos, 0); for (let i = 0; i < TRAIL; i++) { trailCol[i * 4 + 2] = .8; trailCol[i * 4 + 3] = (1 - i / TRAIL) ** 2 * .6 } trailGeo.attributes.position.needsUpdate = trailGeo.attributes.color.needsUpdate = true }
    stepSparks(dt); stepCam(real)
  }
  let last = 0, slow = 0
  function frame(t) {
    requestAnimationFrame(frame); const dt = Math.min(.05, (t - last) / 1000 || 0); last = t
    if (api.paused) return
    // 느린 기기에서는 해상도를 낮춰 움직임을 부드럽게 유지한다
    slow = dt > .03 ? slow + 1 : Math.max(0, slow - .5); if (slow > 45 && ratio > .8) { ratio = Math.max(.8, ratio * .8); slow = 0; resize() }
    step(dt); renderer.render(scene, camera)
  }

  /* ── 경기 장면 ── */
  let batter = null, bases = [null, null, null, null], contactAt = 0
  const spare = () => hitters.find(h => h !== batter && !bases.includes(h) && !h.busy) || hitters.find(h => h !== batter && !bases.includes(h))
  function carry(p) { ballMode = () => { }; ballMode.late = () => p.handWorld(ball.position, false); trail.visible = false; ballSize = .045; ball.visible = true }
  function fly(path, done) { // path: [{to, time, high}] 포물선을 차례로 잇는다
    let from = ball.position.clone(), t = 0, i = 0
    ballMode = dt => {
      t += dt; while (i < path.length && t >= path[i].time) { t -= path[i].time; from = path[i].to.clone(); if (path[i].then) path[i].then(); i++ }
      if (i >= path.length) { ball.position.copy(from); const f = done; done = null; if (f) { ballMode = null; f() } return }
      const s = path[i], u = t / s.time; ball.position.lerpVectors(from, s.to, u); ball.position.y += 4 * s.high * u * (1 - u)
    }
  }
  const flyTo = path => new Promise(ok => fly(path, ok))
  function setField() { for (const k in SPOT) { const m = men[k]; m.busy = false; m.reach = null; m.pos.copy(SPOT[k]); m.travel = 0; k === 'p' ? m.hold(PITCH[0][1], 0, 0) : k === 'c' ? m.hold(CROUCH, Math.PI, 0) : m.hold(READY, Math.atan2(-m.pos.x, -m.pos.z), 0) } }
  function standOn(h, b) { h.busy = false; h.reach = null; h.bat.visible = false; h.root.visible = true; const next = BASE[b + 1]; h.pos.copy(BASE[b]).lerp(next, .07); h.hold(LEAD, Math.atan2(-h.pos.x, -18 - h.pos.z), 0) }
  function advance(h, from, to, v, delay = 0) {
    const path = []; for (let i = from + 1; i <= to; i++) { path.push(BASE[i]) }
    h.busy = true; h.bat.visible = false
    h.run(path, v, () => { if (to === 4) { h.hold(CHEER, Math.PI, .2); h.busy = false } else standOnSoft(h, to) }, delay)
    return path.length
  }
  const standOnSoft = (h, b) => { h.busy = false; h.hold(LEAD, Math.atan2(-h.pos.x, -18 - h.pos.z), .25) }
  function toss(man, target, time) { // 던지는 동작 뒤 공이 날아간다
    man.reach = null; const face = Math.atan2(target.x - man.pos.x, target.z - man.pos.z)
    man.animate(THROW, face); carry(man)
    return wait(.27).then(() => { api.sound('throw'); trail.visible = true; return flyTo([{ to: target, time, high: time * time * 1.2 }]) }).then(() => { api.sound('mitt') })
  }
  function fieldTo(man, spot, speedRun, onReach) { man.busy = true; man.run([spot], speedRun, onReach) }
  const dirPoint = (deg, dist, y = 0) => { const a = deg * Math.PI / 180; return V(Math.sin(a) * dist, y, -Math.cos(a) * dist) }

  function stance() { const w = STANCE.slice(); batter.play(t => { w.set(STANCE); const s = Math.sin(t * 2.6); w[1] += s * .012; w[22] += s * .018; w[24] += s * .07; w[26] += Math.cos(t * 2.6) * .07; return w }, 0) }

  const api = {
    paused: false, star: null, sound() { }, cheer(x) { shared.joy.value = Math.max(shared.joy.value, x) }, wait, burst,
    step, render: () => renderer.render(scene, camera),
    cancel() { const t = timers; timers = []; speed = 1; ballMode = null; t.forEach(x => x.no(CANCEL)) },
    teams(bat, field) { dress(batKit, bat); dress(fieldKit, field) },
    board: s => board.draw(s),
    menu() { api.newBatter([0, 0, 0, 0], true); setShot('menu') },
    // on: 1·2·3루에 주자가 있는지
    newBatter(on, kidBats) {
      setField(); speed = 1; trail.visible = false; ball.visible = false; ballMode = null
      const old = bases; bases = [null, null, null, null]; hitters.forEach(h => { h.busy = false; if (!old.includes(h)) h.root.visible = false })
      for (let b = 1; b <= 3; b++) if (on[b]) bases[b] = old[b] || null
      hitters.forEach(h => { if (!bases.includes(h)) h.root.visible = false })
      const last = batter; batter = null
      for (let b = 1; b <= 3; b++) { if (on[b] && !bases[b]) bases[b] = spare(); if (bases[b]) standOn(bases[b], b) }
      batter = hitters.slice(hitters.indexOf(last) + 1).concat(hitters).find(h => !bases.includes(h)); batter.bat.visible = true; batter.root.visible = true; batter.reach = null; batter.pos.copy(BOX)
      stance()
      api.star = batter; api.kidBats = kidBats; setShot(kidBats ? 'bat' : 'mound'); hitters.forEach(h => h.update(0)); for (const k in men) men[k].update(0)
    },
    // 같은 타자에게 다음 공을 던질 준비
    ready() {
      speed = 1; ballMode = null; ball.visible = trail.visible = false; men.p.pos.copy(SPOT.p); men.p.hold(PITCH[0][1], 0, 0); men.c.reach = null; men.c.hold(CROUCH, Math.PI, 0); stance()
      setShot(api.kidBats ? 'bat' : 'mound'); men.p.update(0); men.c.update(0); batter.update(0)
    },
    /* 투구 하나. 결과(hit 맞힘 · foul 파울 · miss 헛스윙 · take 지켜봄)를 돌려준다.
       judge: 공이 홈에 왔을 때와 지나간 직후에 불러 결과를 묻는 함수(아이가 칠 때) / result: 정해진 결과(아이가 던질 때)
       style: 0 직구 · 1 커브 · 2 느린 공, time: 날아오는 시간, slow: 가까이 왔을 때의 느린 화면 배율, wild: 존을 벗어난 공 */
    async pitch({ letter, judge, result, style = 0, time, slow = 1, wild = false, onNear }) {
      const kid = api.kidBats, p = men.p; paintBall(letter); setShot(kid ? 'batPitch' : 'moundPitch', false, 3)
      p.animate(PITCH, 0, () => { p.rebase(.05, 1.36); p.pos.y = .16; p.hold(READY, 0, .3) }); carry(p); ballFaces = true; ballSize = .06
      await wait(RELEASE); api.sound('throw')
      const start = ball.position.clone(), off = wild ? (Math.random() < .5 ? -.62 : .68) : 0, home = PLATE.clone().add(V(off, wild ? -.2 : 0, 0)), mitt = V(.1 + off * 1.1, wild ? .62 : .82, .86)
      trail.visible = !kid; trailPos.fill(-99)
      const arc = [.3, .5, .85][style], bend = style === 1 ? .75 : 0
      let t = 0; ballMode = dt => {
        t += dt; const u = Math.min(1, t / time)
        if (t <= time) { ball.position.lerpVectors(start, home, u); ball.position.y += 4 * arc * u * (1 - u); ball.position.x += bend * 4 * u * u * (1 - u) } else ball.position.lerpVectors(home, mitt, Math.min(1, (t - time) / .09))
        ballSize = kid ? lerp(.17, .115, u) : lerp(.075, .1, u)
      }
      contactAt = now + time
      if (result && result !== 'take') after(time - CONTACT, () => batter.animate(SWING))
      if (onNear) after(time - .62, () => { onNear(); speed = slow })
      after(time - .22, () => { men.c.reach = mitt })
      await wait(time)
      const out = result || judge(false)
      if (out === 'hit' || out === 'foul') { speed = 1; men.c.reach = null; shake = .05; api.sound('bat'); return out }
      await wait(.09); speed = 1; api.sound('mitt'); ballMode = null; ball.position.copy(mitt); ballSize = .05; trail.visible = false
      await wait(.3); return result || judge(true)
    },
    // 아이가 방망이를 휘두른다. meet 이면 공과 만나는 순간에 맞춰 동작을 시작한다
    swing(meet) { batter.animate(SWING); batter.clock = meet ? CONTACT - (contactAt - now) : .1 },
    async foul() {
      const side = Math.random() < .5 ? -1 : 1; ballFaces = false; ballSize = .1; trail.visible = true; trailPos.fill(-99)
      fly([{ to: V(side * 24, 5, api.kidBats ? -14 : 6), time: 1.2, high: 9 }], () => { ball.visible = trail.visible = false }); await wait(.75)
    },
    // 볼넷: 타자가 1루로 걸어 나가고 밀리는 주자만 움직인다
    async walk() {
      let i = 0; while (i < 3 && (i === 0 || bases[i])) i++; if (i === 3 && bases[3]) i = 4
      for (let b = i - 1; b >= 1; b--) if (bases[b]) advance(bases[b], b, b + 1, 5)
      advance(batter, 0, 1, 5); setShot('first'); await wait(2.6)
    },
    time: () => now,
    joyful() { men.p.hold(CHEER, 0, .2); api.cheer(.8) },
    timeToContact: () => contactAt - now,
    project(v = PLATE) { const q = v.clone().project(camera); return [(q.x + 1) / 2 * W, (1 - q.y) / 2 * H] },

    /* 타구. kind: 1·2·3·4(안타~홈런) | ground(땅볼 아웃) | fly(뜬공 아웃). on 은 치기 전 주자 */
    async hit(kind, letter) {
      ballFaces = false; ballSize = .13; trail.visible = true; trailPos.fill(-99)
      const b = batter, side = Math.random() < .5 ? -1 : 1, runners = [3, 2, 1].filter(i => bases[i]), kid = api.kidBats
      after(.34, () => { if (b !== batter) return; if (kind === 'fly') advance(b, 0, 1, 7); else if (kind === 'ground') advance(b, 0, 1, 7.2); else advance(b, 0, kind, kind === 4 ? 7.5 : 9.6) })
      setShot('follow', false, 3.2)
      if (kind === 4) {
        api.cheer(1); const L = dirPoint(side * rand(4, 26), 127, 13); runners.forEach(i => advance(bases[i], i, 4, 7.5, .4))
        const cf = side < 0 ? men.lf : men.cf; fieldTo(cf, V(L.x, 0, L.z).lerp(V(0, 0, -50), .2), 8)
        landing.copy(L); const boom = () => burst(V(L.x * .8 + rand(-22, 22), rand(28, 44), L.z), 170, 19)
        await flyTo([{ to: L, time: 4, high: 25 }]); ball.visible = false; trail.visible = false; setShot('sky', false, 3)
        for (let i = 0; i < 5; i++) after(.05 + i * .38, boom)
        await wait(2.4)
        // 홈을 밟는 순간으로 화면을 바꾼다
        b.pos.copy(BASE[3]).lerp(BASE[4], .62); b.run([BASE[4]], 5.5, () => b.hold(CHEER, Math.PI * .8, .2)); setShot('plate'); await wait(2.6)
      } else if (kind === 'fly') {
        const [m, s] = pick([['lf', -24], ['cf', 3], ['rf', 24]]), L = dirPoint(s + rand(-4, 4), rand(76, 86)), man = men[m]
        fieldTo(man, L.clone().add(V(0, 0, -.25)), 7, () => { man.reach = null; man.hold(READY, Math.atan2(-L.x, -L.z), .2) })
        after(2.75, () => { man.hold(CHEER, Math.atan2(-L.x, -L.z), .3); man.reach = ball.position })
        await flyTo([{ to: L.clone().setY(1.95), time: 3.3, high: 17 }]); api.sound('mitt'); trail.visible = false; api.cheer(kid ? .3 : .9); await wait(.9); man.reach = null
      } else if (kind === 'ground') {
        const [m, s] = pick([['ss', -15], ['b2', 15], ['b3', -33]]), man = men[m], L = dirPoint(s, m === 'b3' ? 29 : 39)
        const near = L.clone().setY(.35), one = dirPoint(s, 9, .06), two = dirPoint(s, 20, .06), three = dirPoint(s, 30, .06)
        runners.forEach(i => { let forced = true; for (let j = 1; j < i; j++) if (!bases[j]) forced = false; if (forced) advance(bases[i], i, i + 1, 7.5, .3) })
        men.b1.run([BASE[1].clone().add(V(-.5, 0, -.6))], 6.5, () => men.b1.hold(READY, Math.atan2(L.x - 19, L.z + 19), .2))
        fieldTo(man, L, 7, () => { man.hold(READY, Math.atan2(-L.x, -L.z), .15); man.reach = ball.position })
        await flyTo([{ to: one, time: .3, high: .1 }, { to: two, time: .42, high: .75 }, ...(m === 'b3' ? [] : [{ to: three, time: .45, high: .5 }]), { to: near, time: .42, high: .3 }])
        api.sound('mitt'); await wait(.12); const target = BASE[1].clone().add(V(-.7, 1.35, -.5))
        after(.45, () => { men.b1.reach = target; setShot('first') })
        await toss(man, target, .85); api.cheer(kid ? .3 : .9); await wait(.9)
      } else {
        const n = kind, deg = n === 1 ? side * rand(7, 11) : n === 2 ? side * rand(15, 21) : 37, m = deg > 8 ? 'rf' : deg < -8 ? 'lf' : 'cf', man = men[m]
        const L = dirPoint(deg, n === 1 ? 47 : 80), stop = n === 1 ? dirPoint(deg, 74, .1) : dirPoint(deg, n === 3 ? 95 : 103, .1)
        runners.forEach(i => advance(bases[i], i, Math.min(4, i + n), 9.6, .25)); if (kid) api.cheer(n > 1 ? .95 : .75)
        fieldTo(man, stop.clone().setY(0), n === 1 ? 5.5 : 7, () => { man.hold(READY, Math.atan2(-stop.x, -stop.z), .15); man.reach = ball.position })
        const mid = L.clone().lerp(stop, .55).setY(.1)
        await flyTo([{ to: L.setY(.1), time: n === 1 ? 1.15 : 2.35, high: n === 1 ? 2.2 : 9.5 }, { to: mid, time: n === 1 ? .8 : .75, high: 1.1 }, { to: stop, time: n === 1 ? .9 : .8, high: .25 }])
        const goal = n === 3 ? BASE[3] : BASE[2]; trail.visible = false; await wait(.25)
        const catcher = n === 3 ? men.b3 : deg > 0 ? men.ss : men.b2; catcher.run([goal.clone().add(V(.5, 0, -.5))], 6, () => catcher.hold(READY, Math.atan2(stop.x - goal.x, stop.z - goal.z), .2))
        const aim = goal.clone().add(V(.6, 1.2, -.6)); after(.9, () => { catcher.reach = aim }); await toss(man, aim, n === 1 ? 1.05 : 1.5)
        if (kid && b.root.visible) { setShot('runner'); b.play(b.act, 0); if (!b.busy) b.hold(CHEER, Math.PI, .25) }
        await wait(kid ? 1.3 : .7)
      }
    },
    // 다음 타자가 나오기 전에 주자 위치를 규칙대로 옮겨 둔다
    settle(moves) { const old = bases, b = batter; bases = [null, null, null, null]; for (const [from, to] of moves) if (to > 0 && to < 4) bases[to] = from === 0 ? b : old[from] },
    strikeout() { batter.hold(LEAD, Math.PI * .6, .3) },
    finale(win) {
      setField(); hitters.forEach(h => h.root.visible = false); ball.visible = false; trail.visible = false; ballMode = null
      let i = 0; for (const k in men) { const m = men[k], a = -.95 + 1.9 * i / 8, t0 = rand(0, 1); m.pos.set(Math.sin(a) * 4.6, 0, -13.6 - Math.cos(a) * 3.2); i++; m.play(t => { const p = win ? CHEER.slice() : pose(), j = win ? Math.abs(Math.sin((t + t0) * 5)) * .28 : 0; for (const q of [1, 8, 11, 14, 17]) p[q] += j; return p }, 0) }
      setShot('win'); if (win) { api.cheer(1); for (let n = 0; n < 9; n++) after(.4 + n * .8, () => { api.cheer(1); burst(V(rand(-30, 30), rand(34, 50), rand(-135, -110)), 150, 20) }) }
    },
  }
  api.setShot = setShot
  requestAnimationFrame(frame)
  return api
}
const pick = a => a[Math.floor(Math.random() * a.length)]
function radial(a, b) { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, a); g.addColorStop(1, b); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new T.CanvasTexture(c) }

/* ── 구장 ── */
function buildPark(scene, shared) {
  const add = (g, m, x = 0, y = 0, z = 0) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); scene.add(o); return o }
  // 하늘
  const sky = add(new T.SphereGeometry(500, 32, 16), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, vertexShader: 'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'varying vec3 d;void main(){float y=max(d.y,0.);vec3 c=mix(vec3(.16,.15,.33),vec3(.035,.06,.21),smoothstep(0.,.32,y));c=mix(c,vec3(.008,.014,.07),smoothstep(.25,.9,y));gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n}',
  })); sky.renderOrder = -100
  // 잔디와 흙: 월드 좌표로 결을 그려 가까이서도 뭉개지지 않는다
  const ground = (color, code) => { const m = new T.MeshStandardMaterial({ color, roughness: .95, depthWrite: false }); m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+1.),f.x),f.y);}')
      .replace('#include <color_fragment>', '#include <color_fragment>\nvec2 w=vW.xz;float near=exp(-length(vViewPosition)*.05);' + code)
  }; m.customProgramCacheKey = () => code; return m }
  const grass = ground(0x2a6623, 'float s=smoothstep(-.06,.06,sin((w.x+w.y)*.52)),q=smoothstep(-.06,.06,sin((w.x-w.y)*.52));diffuseColor.rgb*=.8+.17*s+.17*q+.12*(ns(w*1.3)-.5)+near*.55*(ns(w*vec2(38.,24.))-.5);')
  const dirt = ground(0x935a34, 'diffuseColor.rgb*=.96+.14*(ns(w*.9)-.5)+near*.32*(ns(w*30.)-.5)+near*.18*(ns(w*9.)-.5);')
  const chalk = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 1, depthWrite: false })
  let order = -30
  const flat = (g, m, x = 0, z = 0) => { const o = add(g.rotateX(-Math.PI / 2), m, x, 0, z); o.receiveShadow = true; o.renderOrder = order++; return o }
  const poly = pts => { const s = new T.Shape(); pts.forEach(([x, z], i) => i ? s.lineTo(x, -z) : s.moveTo(x, -z)); return new T.ShapeGeometry(s) }
  flat(new T.CircleGeometry(WALL + 3, 64), dirt, BOWL.x, BOWL.z); flat(new T.CircleGeometry(WALL - 4.5, 64), grass, BOWL.x, BOWL.z)
  const arc = [[0, 3.2]]; for (let a = -75; a <= 75; a += 3) { const x = Math.sin(a * Math.PI / 180) * 29, z = -18.4 - Math.cos(a * Math.PI / 180) * 29; if (Math.abs(x) <= -z + 1.8) arc.push([x, z]) } arc.splice(1, 0, [-21.6, -19.8]); arc.push([21.6, -19.8])
  flat(poly(arc), dirt)
  const inner = []; for (const [x, z] of [[0, -3], [16.6, -19.4], [0, -35.9], [-16.6, -19.4]]) { const cx = 0, cz = -19.4, dx = x - cx, dz = z - cz, L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L; for (const k of [-1.5, 0, 1.5]) inner.push([x - ux * Math.abs(k) + uz * k, z - uz * Math.abs(k) - ux * k]) }
  flat(poly(inner), grass); flat(new T.CircleGeometry(4.1, 48), dirt, 0, 0)
  const line = (x1, z1, x2, z2, w = .11) => { const L = Math.hypot(x2 - x1, z2 - z1), o = flat(new T.PlaneGeometry(w, L), chalk, (x1 + x2) / 2, (z1 + z2) / 2); o.rotation.y = Math.atan2(x2 - x1, z2 - z1) }
  for (const s of [-1, 1]) {
    line(s * 1.1, -1.1, s * 67.6, -67.6)
    line(s * .42, -1, s * .42, .95, .08); line(s * 1.55, -1, s * 1.55, .95, .08); line(s * .42, -1, s * 1.55, -1, .08); line(s * .42, .95, s * 1.55, .95, .08)
  }
  flat(poly([[-.22, -.22], [.22, -.22], [.22, 0], [0, .22], [-.22, 0]]), chalk)
  const white = new T.MeshStandardMaterial({ color: 0xffffff, roughness: .6 })
  for (let i = 1; i <= 3; i++) { const o = add(new T.BoxGeometry(.46, .1, .46), white, BASE[i].x, .05, BASE[i].z); o.rotation.y = Math.PI / 4; o.castShadow = o.receiveShadow = true }
  const moundMat = dirt.clone(); moundMat.onBeforeCompile = dirt.onBeforeCompile; moundMat.customProgramCacheKey = dirt.customProgramCacheKey; moundMat.depthWrite = true
  add(new T.LatheGeometry([[2.8, 0], [2.3, .06], [1.4, .18], [.8, .245], [0, .25]].map(p => new T.Vector2(...p)), 40), moundMat, 0, 0, -18.1).receiveShadow = true
  add(new T.BoxGeometry(.61, .03, .15), white, 0, .255, -18.44)

  // 관중석
  const seat = new T.MeshStandardMaterial({ color: 0x24427a, roughness: .9, flatShading: true, side: T.DoubleSide }), wallMat = new T.MeshStandardMaterial({ color: 0x182547, roughness: .8, side: T.DoubleSide })
  const tier = (r0, y0, n, dr, dy, start = 0, len = Math.PI * 2) => { const p = []; for (let i = 0; i < n; i++) { p.push(new T.Vector2(r0 + i * dr, y0 + i * dy), new T.Vector2(r0 + (i + 1) * dr, y0 + i * dy)) } p.push(new T.Vector2(r0 + n * dr, y0 + n * dy)); return add(new T.LatheGeometry(p, 96, start, len), seat, BOWL.x, 0, BOWL.z) }
  const open = 1.0, S0 = Math.PI + open, S1 = Math.PI * 2 - 2 * open
  tier(72, 3, 14, 1.25, .74); tier(90, 17, 10, 1.25, .95, S0, S1)
  add(new T.CylinderGeometry(89.8, 89.8, 3.6, 96, 1, true, S0, S1), wallMat, 0, 15.2, -50)
  const roof = add(new T.LatheGeometry([[88, 35], [106, 32], [106, 33], [88, 36], [88, 35]].map(p => new T.Vector2(...p)), 96, S0, S1), new T.MeshStandardMaterial({ color: 0xaeb9cc, roughness: .5, side: T.DoubleSide }), 0, 0, -50); roof.receiveShadow = false
  const glow = new T.MeshBasicMaterial({ color: 0xe8f3ff, side: T.DoubleSide, fog: false }); add(new T.LatheGeometry([[88.3, 34.8], [89, 34.7]].map(p => new T.Vector2(...p)), 96, S0, S1), glow, 0, 0, -50)
  // 담장 광고판과 띠 전광판
  const strip = (w, bg, paint) => { const c = document.createElement('canvas'); c.width = w; c.height = 128; const x = c.getContext('2d'); x.fillStyle = bg; x.fillRect(0, 0, w, 128); x.textAlign = 'center'; x.textBaseline = 'middle'; paint(x); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = T.RepeatWrapping; t.anisotropy = 8; return t }
  const fenceTex = strip(4096, '#0e3b2c', x => { [['이한이 파이팅!', '#ffd84a'], ['가 나 다 라', '#fff'], ['한글 야구장', '#8fe3ff'], ['홈런!  홈런!', '#ff9d7a'], ['마 바 사 아', '#fff'], ['안타 치자!', '#b8ff9a']].forEach(([s, c], i) => { x.fillStyle = c; x.font = '900 74px "Apple SD Gothic Neo","Malgun Gothic",sans-serif'; x.fillText(s, 341 + i * 683, 70) }); x.fillStyle = '#f7d238'; x.fillRect(0, 0, 4096, 9) })
  fenceTex.repeat.set(-4, 1); add(new T.CylinderGeometry(70.5, 70.5, 3.2, 128, 1, true), new T.MeshStandardMaterial({ map: fenceTex, roughness: .8, side: T.BackSide }), 0, 1.6, -50)
  const led = strip(2048, '#07102a', x => { x.font = '900 82px "Apple SD Gothic Neo","Malgun Gothic",sans-serif'; ['⚾ 이한이', '한글 리그', '★ 홈런 ★'].forEach((s, i) => { x.fillStyle = ['#ffdc5e', '#7fe0ff', '#ff8f8f'][i]; x.fillText(s, 341 + i * 683, 68) }) })
  led.repeat.set(-9, 1); const ribbon = add(new T.CylinderGeometry(89.5, 89.5, 1.7, 96, 1, true, S0, S1), new T.MeshBasicMaterial({ map: led, side: T.BackSide }), 0, 15.7, -50); ribbon.onBeforeRender = () => { led.offset.x = shared.time.value * .02 }
  const pole = new T.MeshStandardMaterial({ color: 0xffd62e, emissive: 0x6b5200 }); for (const s of [-1, 1]) add(new T.CylinderGeometry(.13, .13, 14, 8), pole, s * 67.8, 7, -67.8)

  // 관중: 응원 정도(joy)에 따라 들썩인다
  const spots = [], stand = (r0, y0, n, dr, dy, a0, len) => { for (let i = 0; i < n; i++) { const r = r0 + (i + .55) * dr, count = Math.floor(len * r / .88); for (let j = 0; j < count; j++) if (Math.random() < .8) { const a = a0 + len * j / count; spots.push([Math.sin(a) * r, y0 + i * dy, -50 + Math.cos(a) * r, a]) } } }
  stand(72, 3, 14, 1.25, .74, 0, Math.PI * 2); stand(90, 17, 10, 1.25, .95, S0, S1)
  const crowdMat = () => { const m = new T.MeshLambertMaterial(); m.onBeforeCompile = s => { s.uniforms.uT = shared.time; s.uniforms.uJ = shared.joy; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT,uJ;').replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat sd=fract(instanceMatrix[3].x*3.17+instanceMatrix[3].z*5.31);transformed.y+=uJ*.55*abs(sin(uT*(5.+3.*sd)+sd*6.28));') }; m.customProgramCacheKey = () => 'crowd'; return m }
  const bodies = new T.InstancedMesh(new T.CylinderGeometry(.15, .27, .62, 6, 1, true).scale(1, 1, .7).translate(0, .48, 0), crowdMat(), spots.length), heads = new T.InstancedMesh(new T.IcosahedronGeometry(.145, 0).scale(1, 1.15, 1).translate(0, .93, 0), crowdMat(), spots.length)
  const mt = new T.Matrix4(), qt = new T.Quaternion(), one = V(1.35, 1.3, 1.35), cl = new T.Color(), cloth = [0x2b66d9, 0x2b66d9, 0x4b8bff, 0xffffff, 0xf1f1f1, 0xe2483d, 0xffcc33, 0x2a2f45, 0x59a86b], skin = [0xf0c4a0, 0xe0ab83, 0x2a2020, 0x2b66d9, 0xe8b795]
  spots.forEach(([x, y, z, a], i) => { mt.compose(V(x, y, z), qt.setFromAxisAngle(V(0, 1, 0), a), one); bodies.setMatrixAt(i, mt); heads.setMatrixAt(i, mt); bodies.setColorAt(i, cl.set(pick(cloth)).multiplyScalar(rand(.35, .72))); heads.setColorAt(i, cl.set(pick(skin))) })
  bodies.frustumCulled = heads.frustumCulled = false; scene.add(bodies, heads)

  // 조명탑
  const steel = new T.MeshStandardMaterial({ color: 0x55627c, roughness: .6 }), lampTex = (() => { const c = document.createElement('canvas'); c.width = 128; c.height = 80; const x = c.getContext('2d'); x.fillStyle = '#26304a'; x.fillRect(0, 0, 128, 80); for (let i = 0; i < 8; i++) for (let j = 0; j < 5; j++) { x.fillStyle = '#fff'; x.beginPath(); x.arc(8 + i * 16, 8 + j * 16, 6.2, 0, 7); x.fill() } const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t })()
  const flare = new T.SpriteMaterial({ map: radial('rgba(225,238,255,.85)', 'rgba(150,185,255,0)'), blending: T.AdditiveBlending, depthWrite: false, fog: false, transparent: true, opacity: .75 })
  for (const a of [Math.PI - .52, Math.PI + .52, Math.PI - 1.12, Math.PI + 1.12, .9, -.9]) {
    const x = Math.sin(a) * 100, z = -50 + Math.cos(a) * 100; add(new T.CylinderGeometry(.6, 1, 46, 8), steel, x, 23, z)
    const lamp = add(new T.PlaneGeometry(15, 9.4), new T.MeshBasicMaterial({ map: lampTex, fog: false, side: T.DoubleSide }), x, 49, z); lamp.lookAt(0, 0, -30)
    const f = new T.Sprite(flare); f.position.set(x * .985, 49, -50 + (z + 50) * .985); f.scale.setScalar(36); scene.add(f)
  }
  // 외야 대형 전광판
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 4
  add(new T.BoxGeometry(41, 21, 2), wallMat, 0, 23.6, -143.2); add(new T.PlaneGeometry(39, 19.5), new T.MeshBasicMaterial({ map: tex, fog: false }), 0, 23.6, -142.1)
  for (const x of [-13, 13]) add(new T.CylinderGeometry(.8, .8, 18, 8), steel, x, 9, -144)
  return {
    draw({ icon = '⚾', word = '', on = -1, title = '한글 야구장' }) {
      const x = c.getContext('2d'), font = s => x.font = `900 ${s}px "Apple SD Gothic Neo","Malgun Gothic",sans-serif`; x.fillStyle = '#071534'; x.fillRect(0, 0, 1024, 512); x.textAlign = 'center'; x.textBaseline = 'middle'
      x.fillStyle = '#143a86'; x.fillRect(0, 0, 1024, 92); x.fillStyle = '#ffdd55'; font(58); x.fillText(title, 512, 50)
      const ch = [...word], w = ch.length > 3 ? 160 : 190, total = 210 + ch.length * w, left = 512 - total / 2
      if (!word) { font(210); x.fillText(icon, 512, 310) } else { x.fillStyle = '#fff'; font(170); x.fillText(icon, left + 95, 312); ch.forEach((s, i) => { x.fillStyle = i === on ? '#ffdd55' : '#fff'; font(w * .88); x.fillText(s, left + 210 + w * (i + .5), 312) }) }
      tex.needsUpdate = true
    },
  }
}
