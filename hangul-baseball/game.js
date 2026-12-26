// 경기 진행: 글자를 고르면 투구·타격·수비가 이어진다
import { createStage, CANCEL } from './stage.js?v=6'
import { WORDS, LETTERS, makeTask, chooseType, runnerMoves, shuffle, josa } from './words.js?v=6'
import { unlock, fx, say, hush, rest, setSound, canSpeak } from './audio.js?v=6'

const $ = id => document.getElementById(id), pick = a => a[Math.floor(Math.random() * a.length)]
const KID = { shirt: '#ffffff', ink: '#1b3f94', name: '이한', main: 0x1d4fb8, pants: 0xf5f5f1 }, BEAR = { shirt: '#c9343a', ink: '#fff4e4', name: '곰돌', main: 0x9d1f28, pants: 0xdfe1e6 }
const MAX_BATTERS = 4
// 야구 난이도별: 날아오는 시간 · 느린 화면 배율 · 맞히는 폭 · 투구 막대 한 번 왕복의 절반 · 초록 칸 절반 폭
const PLAY = [{ time: 1.5, slow: .45, window: 1.3, sweep: 1.7, green: .17 }, { time: 1.2, slow: .62, window: 1, sweep: 1.25, green: .13 }, { time: .95, slow: 1, window: .85, sweep: .9, green: .1 }]

/* ── 보호자 설정 ── */
const prefs = { level: 'auto', act: 'all', ball: 0, count: 3, innings: 2 }
try { Object.assign(prefs, JSON.parse(localStorage.getItem('ihanBaseball5')) || {}) } catch { /* 기본값 사용 */ }
document.querySelectorAll('[data-set]').forEach(row => {
  const k = row.dataset.set, paint = () => row.querySelectorAll('button').forEach(b => { const on = b.value === String(prefs[k]); b.classList.toggle('sel', on); b.setAttribute('aria-pressed', on) })
  row.onclick = e => { const b = e.target.closest('button'); if (!b) return; prefs[k] = isNaN(b.value) ? b.value : +b.value; paint(); try { localStorage.setItem('ihanBaseball5', JSON.stringify(prefs)) } catch { /* 저장 불가 */ } }
  paint()
})

let stage
try { stage = createStage($('scene')); stage.sound = fx } catch (e) { console.error(e); $('fail').hidden = false }

let g = null, quiz = null, waiting = null, tapDone = null, idle = null, remind = null, sound = true, deck = []
const later = (s, f) => stage.wait(s).then(f, () => { })
const show = (id, v) => { $(id).hidden = !v }

/* ── 화면 표시 ── */
function hud() {
  $('kidScore').textContent = g.kid; $('bearScore').textContent = g.bear
  $('inning').textContent = g.inning + '회'; $('half').textContent = g.attack ? '공격' : '수비'
  document.body.dataset.half = g.attack ? 'attack' : 'defense'
  for (let i = 1; i < 4; i++) $('b' + i).classList.toggle('on', !!g.on[i])
  $('balls3').innerHTML = dots(3, g.balls); $('strikes').innerHTML = dots(2, g.strikes); $('outs').innerHTML = dots(2, g.outs)
  $('bug').setAttribute('aria-label', `${g.inning}회 ${g.attack ? '공격' : '수비'}, 이한이 ${g.kid}, 곰돌이 ${g.bear}, 볼 ${g.balls}, 스트라이크 ${g.strikes}, 아웃 ${g.outs}`)
}
const dots = (n, k) => Array.from({ length: n }, (_, i) => `<i class="${i < k ? 'on' : ''}"></i>`).join('')
function shout(text, big = '') { const t = $('shout'); t.textContent = text; t.className = ''; void t.offsetWidth; t.className = 'go ' + big }
// 아이의 입력 하나를 기다린다. 가만히 있으면 안내를 다시 들려준다
function waitFor(again, hint) { remind = again; const id = idle = {}; const nudge = n => later(10, () => { if (idle === id && waiting) { again(); if (n) hint?.(); nudge(n + 1) } }); nudge(0); return new Promise((ok, no) => { waiting = { ok, no } }) }
function answer(v) { if (!waiting || stage.paused) return false; const w = waiting; waiting = null; idle = remind = null; w.ok(v); return true }

/* ── 한글 활동 ── */
function drawCard(done, all = false) { // done: 채운 칸 수
  const { slots, ch, jamo, icon, icons, type } = quiz, filled = i => all || (quiz.build && i < done)
  $('icon').textContent = icons || all ? icon : ''; $('icon').hidden = !(icons || all); $('task').textContent = quiz.title
  $('word').innerHTML = (jamo && !all ? `<em>${jamo[0]}</em><u>+</u><em>${jamo[1]}</em><u>=</u>` : '') + (slots || (all ? ch : [])).map((s, i) => {
    if (jamo && !all && i > 0) return ''   // 합치기는 첫 글자만 보여 준다
    if (filled(i)) return `<b class="open">${ch[i]}</b>`
    if (s === 'show') return `<span>${ch[i]}</span>`; if (s === 'mark') return `<b class="open">${ch[i]}</b>`
    return `<b class="${s}${quiz.build && i === done ? ' next' : ''}">${s === 'ghost' ? ch[i] : ''}</b>`
  }).join('')
  $('ear').classList.toggle('big', type === 'listen' && !all); $('word').hidden = !$('word').innerHTML
  const seen = i => filled(i) || (slots && ['show', 'mark'].includes(slots[i]))
  stage.board({ icon: icons || all ? icon : type === 'listen' ? '🔊' : '', word: all || slots ? ch.map((c, i) => seen(i) ? c : '□').join('') : '', on: all || !slots ? -1 : quiz.build ? done : slots.findIndex(s => s !== 'show'), title: g.attack ? '이한이 공격!' : '이한이 수비!' })
}
function ask() {
  const { name, need, type, jamo } = quiz, target = need[Math.min(quiz.step, need.length - 1)]
  ;({
    match: () => say(`${name}.`, `${josa(target, '을', '를')} 찾아 줘!`), copy: () => say(`${name}.`, quiz.step ? `다음은 ${target}!` : '낱말을 똑같이 만들어 줘!'), first: () => say(`${name}!`, '첫 글자는 뭘까?'),
    order: () => say(`${name}!`, '글자를 차례대로 눌러 줘!'), name: () => say('이 그림은 뭘까?', '낱말을 찾아 줘!'), listen: () => say(`${name}.`, `${name}!`, '어디 있을까?'), blank: () => say(`${name}!`, '빈칸에 뭐가 들어갈까?'),
    build: () => say(`${name}!`, '낱말을 모두 채워 줘!'), read: () => say('낱말을 읽고, 그림을 찾아 줘!'), jamo: () => say(`${name}의 첫 글자!`, '두 소리를 합치면 뭘까?'),
  })[type]()
}
const tile = v => [...$('balls').children].find(b => b.dataset.v === v && !b.classList.contains('used'))
async function solve() { // 활동 하나를 끝까지 푼다. 한 번도 안 틀리면 true
  const lv = prefs.level === 'auto' ? g.level : prefs.level; quiz = makeTask(nextWord(), chooseType(lv, g.lastType, { voice: canSpeak(), only: prefs.act }), prefs.count); quiz.step = 0; g.lastType = quiz.type
  drawCard(0)
  $('balls').className = quiz.kind === 'word' ? 'word' : ''; $('balls').dataset.n = quiz.tiles.length
  $('balls').replaceChildren(...quiz.tiles.map(v => { const b = document.createElement('button'); b.className = 'ball'; b.dataset.v = v; b.innerHTML = `<span>${v}</span>`; b.setAttribute('aria-label', quiz.kind === 'icon' ? WORDS.find(w => w.icon === v).name + ' 그림' : v); b.onclick = () => answer(b); return b }))
  $('quiz').className = 'open'; ask(); let misses = 0
  while (quiz.step < quiz.need.length) {
    const want = quiz.need[quiz.step], b = await waitFor(ask, () => tile(want)?.classList.add('hint'))
    if (b.dataset.v === want) {
      quiz.step++; fx('good'); for (const o of $('balls').children) o.classList.remove('hint')
      if (quiz.build) { b.classList.add('used'); b.disabled = true; drawCard(quiz.step); if (quiz.step < quiz.need.length) say(want) } else b.classList.add('right')
    } else {
      misses++; fx('bad'); b.classList.remove('no'); void b.offsetWidth; b.classList.add('no')
      const what = quiz.kind === 'icon' ? WORDS.find(w => w.icon === b.dataset.v).name : b.dataset.v
      if (!quiz.build) b.disabled = true
      tile(want)?.classList.add('hint'); say(`이건 ${what}.`, quiz.kind === 'icon' ? `${josa(quiz.name, '을', '를')} 찾아 봐!` : `${josa(want, '을', '를')} 찾아 봐!`)
    }
  }
  for (const o of $('balls').children) o.disabled = true
  learn(!misses); drawCard(quiz.need.length, true); say(...(quiz.build ? [`${quiz.name}!`] : [quiz.ch.join(', ') + '.', `${quiz.name}!`])); await stage.wait(1.5); closeQuiz()
  return !misses
}
const closeQuiz = () => { $('quiz').className = '' }
function nextWord() { if (!deck.length) deck = shuffle(WORDS).filter(w => w.name !== quiz?.name); return deck.shift() }
function learn(ok) {
  if (ok) { g.good++; g.streak = Math.max(1, g.streak + 1); g.words.add(quiz) } else { g.streak = Math.min(-1, g.streak - 1); g.again.set(quiz.name, quiz); deck.splice(2, 0, { name: quiz.name, icon: quiz.icon }) }
  if (g.streak >= 3 && g.level < 2) { g.level++; g.streak = 0 } else if (g.streak <= -2) { g.level = Math.max(0, g.level - 1); g.streak = 0 }
}
// 낱말을 한 번에 맞히면 이 타석 동안 방망이(투구)가 쉬워진다
function power(on) { document.body.classList.toggle('power', on); if (on) { shout('파워 업!', 'gold'); fx('charge') } }

/* ── 공격: 직접 친다 ── */
const IDEAL = .14   // 방망이가 나오는 시간만큼 조금 먼저 눌러야 딱 맞는다
function batting(width) { // 고리가 작아져 금색이 되면 [치기!]
  const r = $('ring'); r.hidden = false; r.className = ''; let open = true, tap = null
  const good = .16 * width, place = () => { if (!open) return; const [x, y] = stage.project(), left = stage.timeToContact() - IDEAL; r.style.left = x + 'px'; r.style.top = y + 'px'; r.style.setProperty('--s', 1 + Math.max(0, left) * 4.6); const now = Math.abs(left) < good; r.classList.toggle('now', now); $('swing').classList.toggle('now', now); requestAnimationFrame(place) }
  place()
  return {
    hit() { if (tap || !open) return; const d = stage.timeToContact() - IDEAL, a = Math.abs(d); tap = { d, grade: a < .075 * width ? 3 : a < good ? 2 : a < .27 * width ? 1 : 0 }; r.classList.add('hit'); $('swing').classList.add('down'); fx('tap'); stage.swing(tap.grade > 0) },
    close() { open = false; r.hidden = true; $('swing').classList.remove('now', 'down'); return tap }, get tap() { return tap },
  }
}
async function attack() {
  g.strikes = g.balls = 0; stage.newBatter(g.on, true); hud(); const boost = await solve(), rule = PLAY[prefs.ball]; power(boost)
  let easier = 0
  for (let n = 0; ; n++) {
    if (n) stage.ready(); show('swing', true); if (!g.taughtBat) { g.taughtBat = true; say('공이 동그라미에 오면,', '치기를 눌러!'); await stage.wait(2.6) } else await stage.wait(n ? .5 : .8)
    let bat = null; tapDone = () => bat?.hit()
    const style = prefs.ball === 0 ? 0 : pick(prefs.ball === 1 ? [0, 0, 2] : [0, 1, 2])
    const out = await stage.pitch({
      letter: quiz.ch[n % quiz.ch.length], style, time: rule.time * [1, 1.1, 1.25][style], slow: rule.slow,
      onNear() { bat = batting(rule.window * (boost ? 1.3 : 1) + easier) },
      judge(passed) { const t = bat?.tap; return !t ? 'take' : t.grade > 1 && !passed ? 'hit' : t.grade === 1 && !passed ? 'foul' : 'miss' },
    })
    const tap = bat.close(); tapDone = null; show('swing', false)
    if (out === 'hit') { power(false); return finish(tap.grade === 3 ? pick(boost ? [4, 4, 3, 2] : [4, 3, 2, 2]) : pick(boost ? [1, 1, 2] : [1, 1, 1, 2, 'fly', 'ground'])) }
    if (out === 'foul') await stage.foul()
    if (out !== 'foul' || g.strikes < 2) g.strikes++
    if (g.strikes === 3) { power(false); stage.strikeout(); return finish('k') }
    easier += .15; hud(); shout({ foul: '파울!', miss: '헛스윙!', take: '스트라이크!' }[out], 'calm')
    say(...(out === 'take' ? ['공이 오면 치기를 눌러!'] : tap.d > 0 ? ['조금 빨랐어!', '기다렸다가 쳐 봐!'] : ['조금 늦었어!', '더 빨리 쳐 봐!'])); await stage.wait(1.9)
  }
}

/* ── 수비: 직접 던진다 ── */
async function aim(green, sweep) { // 막대가 초록 칸에 올 때 [던져!]
  const bar = $('meter'), pin = bar.firstElementChild, t0 = stage.time(); bar.style.setProperty('--g', green * 100 + '%'); let live = true
  const at = () => .5 - .5 * Math.cos((stage.time() - t0) * Math.PI / sweep), move = () => { if (!live) return; pin.style.left = at() * 100 + '%'; requestAnimationFrame(move) }
  show('types', false); show('throwBox', true); move(); tapDone = () => answer(true)
  try { await waitFor(() => say('초록색에서 던져!')) } finally { live = false; tapDone = null }
  const off = Math.abs(at() - .5); pin.style.left = at() * 100 + '%'; return off < green ? 2 : off < green + .17 ? 1 : 0
}
async function defend() {
  g.strikes = g.balls = 0; stage.newBatter(g.on, false); hud(); const boost = await solve(), rule = PLAY[prefs.ball]; power(boost); let last = -1
  for (let n = 0; ; n++) {
    if (n) stage.ready(); show('types', true); const tell = () => say('어떤 공을 던질까?'); if (!n || g.strikes < 2) tell(); else say('하나만 더!')
    const style = await waitFor(tell); fx('tap'); if (!g.taughtPitch) { g.taughtPitch = true; say('초록색에서 던져!') }
    const aimed = await aim(rule.green * (boost ? 1.4 : 1), rule.sweep * (boost ? 1.15 : 1)); shout(['앗!', '좋아!', '완벽해!'][aimed], aimed === 2 ? 'gold' : 'calm'); await stage.wait(.25); show('throwBox', false)
    // 같은 공만 던지면 타자가 익숙해진다
    const luck = Math.random(), same = style === last && prefs.ball > 0; last = style
    const out = aimed === 2 ? (luck < (same ? .5 : .75) ? pick(['miss', 'take']) : luck < .85 ? 'foul' : 'out') : aimed === 1 ? (luck < .3 ? 'miss' : luck < .5 ? 'foul' : luck < .78 ? 'out' : 'hit') : luck < .65 ? 'ball' : 'hit'
    await stage.pitch({ letter: quiz.ch[n % quiz.ch.length], style, time: [.72, .9, 1.15][style], wild: out === 'ball', result: { ball: 'take', out: 'hit' }[out] || out })
    if (out === 'out' || out === 'hit') { power(false); return finish(out === 'out' ? pick(['fly', 'ground']) : aimed ? 1 : pick([1, 1, 2])) }
    if (out === 'foul') await stage.foul()
    if (out === 'ball') g.balls++; else if (out !== 'foul' || g.strikes < 2) g.strikes++
    if (g.strikes === 3) { power(false); stage.joyful(); return finish('k') }
    if (g.balls === 4) { power(false); await stage.walk(); return finish('walk') }
    hud(); const word = { ball: '볼', foul: '파울!', miss: '헛스윙!', take: '스트라이크!' }[out]; shout(word, out === 'ball' ? 'calm' : ''); say(word); if (out === 'miss' || out === 'take') fx('cheer'); await stage.wait(1.3)
  }
}
async function finish(kind) {
  const hit = typeof kind === 'number' || kind === 'walk', moves = kind === 'k' ? runnerMoves(g.on, 'fly') : runnerMoves(g.on, kind)
  if (typeof kind === 'number' || kind === 'fly' || kind === 'ground') {
    if (hit && g.attack) fx('cheer')
    if (kind === 4) later(1.1, () => { shout('홈런!', 'huge'); say('홈런!'); fx('cheer') })
    await stage.hit(kind)
  }
  const runs = hit ? moves.filter(m => m[1] === 4).length : 0
  if (!hit) g.outs++
  if (g.attack) { g.kid += runs; if (hit && kind !== 'walk') g.hits++; if (kind === 4) g.homers++ } else g.bear += runs
  const lastOut = g.outs >= 3; g.balls = g.strikes = 0
  g.on = [0, 0, 0, 0]; if (!lastOut) for (const [, to] of moves) if (to > 0 && to < 4) g.on[to] = 1
  stage.settle(moves); g.batters++; hud()
  const name = { 1: '안타!', 2: '2루타!', 3: '3루타!', 4: '홈런!', ground: '아웃!', fly: g.attack ? '잡혔다! 아웃!' : '잡았다! 아웃!', k: '삼진 아웃!', walk: '볼넷' }[kind], spoken = { 2: '이루타!', 3: '삼루타!' }[kind] || name
  const mine = g.attack === hit
  shout(name + (runs ? ` ${runs}점!` : ''), mine ? '' : 'calm'); if (mine) fx('cheer')
  say(spoken + (runs ? ` ${['', '한', '두', '세', '네'][runs]} 점!` : ''), ...(mine ? [] : ['괜찮아! 다시 해 보자!']))
  await stage.wait(1.7)
}

/* ── 경기 ── */
const walkOff = () => !g.attack && g.inning === g.innings && g.bear > g.kid
async function half(attacking) {
  Object.assign(g, { attack: attacking, outs: 0, strikes: 0, balls: 0, batters: 0, on: [0, 0, 0, 0] }); closeQuiz()
  stage.teams(attacking ? KID : BEAR, attacking ? BEAR : KID); stage.board({ title: g.inning + '회' }); stage.newBatter(g.on, attacking); hud()
  $('changeArt').src = attacking ? 'bat.png' : 'mitt.png'; $('changeText').textContent = attacking ? '공격!' : '수비!'; $('changeSub').textContent = g.inning + '회'
  show('change', true); fx('charge'); say(attacking ? '이한이 공격! 낱말을 풀고, 공을 쳐 보자!' : '이한이 수비! 낱말을 풀고, 공을 던져 보자!'); await stage.wait(2.9); show('change', false)
  while (g.outs < 3 && g.batters < MAX_BATTERS && !walkOff()) await (attacking ? attack() : defend())
}
async function play() {
  stop(); const me = g = { inning: 1, innings: prefs.innings, kid: 0, bear: 0, hits: 0, homers: 0, good: 0, streak: 0, level: 0, words: new Set(), again: new Map(), on: [0, 0, 0, 0], outs: 0, strikes: 0, balls: 0, attack: true, batters: 0 }
  deck = shuffle(WORDS); document.body.dataset.mode = 'play'
  try {
    for (; g.inning <= g.innings; g.inning++) { await half(true); if (g.inning === g.innings && g.bear > g.kid) break; await half(false) }
    g.inning = Math.min(g.inning, g.innings); await over()
  } catch (e) { if (e !== CANCEL) throw e; if (g === me) g = null }
}
async function over() {
  const win = g.kid > g.bear, tie = g.kid === g.bear; closeQuiz(); $('shout').className = ''; stage.teams(BEAR, KID); stage.board({ icon: win ? '🏆' : '⚾', title: win ? '이한이 승리!' : '한글 야구장' })
  document.body.dataset.mode = 'over'; stage.finale(win || tie); if (win || tie) { fx('charge'); fx('cheer') }
  $('endTitle').textContent = win ? '이한이가 이겼다!' : tie ? '비겼다! 잘했어!' : '멋진 경기였어!'; $('endScore').innerHTML = `이한이 <b>${g.kid}</b> : <b>${g.bear}</b> 곰돌이`
  const seen = new Map([...g.words].map(w => [w.name, w])); for (const k of g.again.keys()) seen.delete(k)
  const chips = (list, box) => { $(box).replaceChildren(...list.map(w => { const b = document.createElement('button'); b.innerHTML = `<i>${w.icon}</i>${w.name}`; b.onclick = () => say(w.name); return b })); $(box).parentElement.hidden = !list.length }
  chips([...seen.values()], 'learned'); chips([...g.again.values()], 'again'); say($('endTitle').textContent, '배운 낱말을 눌러 봐!')
}
function stop() { waiting?.no(CANCEL); waiting = remind = null; document.body.classList.remove('power'); tapDone = null; idle = null; stage.cancel(); stage.paused = false; hush(); $('ring').hidden = true; $('shout').className = ''; closeQuiz(); for (const id of ['change', 'pause', 'setup', 'trace', 'swing', 'types', 'throwBox']) show(id, false) }
function home() { stop(); g = null; document.body.dataset.mode = 'home'; stage.teams(KID, BEAR); stage.board({}); stage.menu() }
function pause() { if (!g || stage.paused || document.body.dataset.mode !== 'play') return; stage.paused = true; rest(true); show('pause', true); $('resume').focus({ preventScroll: true }) }

if (stage) {
  $('play').onclick = $('replay').onclick = () => { unlock(); fx('tap'); play() }
  $('pauseBtn').onclick = pause
  $('resume').onclick = () => { stage.paused = false; rest(false); show('pause', false); remind?.() }
  $('quit').onclick = $('endHome').onclick = () => { rest(false); home() }
  $('soundBtn').onclick = () => { sound = !sound; setSound(sound); $('soundBtn').textContent = sound ? '🔊' : '🔇'; $('soundBtn').setAttribute('aria-label', sound ? '소리 끄기' : '소리 켜기'); if (sound) remind?.() }
  $('card').onclick = () => { if (waiting && !stage.paused) ask() }
  $('gear').onclick = () => show('setup', true); $('setupDone').onclick = () => show('setup', false)
  const tap = () => { if (!stage.paused) tapDone?.() }
  for (const id of ['scene', 'ring', 'swing', 'throwBox']) $(id).addEventListener('pointerdown', tap)
  $('types').onclick = e => { const b = e.target.closest('button'); if (b) answer(+b.value) }
  document.addEventListener('keydown', e => { if ((e.code === 'Space' || e.code === 'Enter') && tapDone && !stage.paused && !e.repeat) { e.preventDefault(); tapDone() } else if (e.key === 'Escape') pause() })
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause() })
  home()
  if (location.hash === '#debug') window.baseball = { stage, get g() { return g }, get quiz() { return quiz } }
}

/* ── 글자 쓰기 ── */
let tracing = 0, letters = LETTERS, drawing = false; const pad = $('pad'), ink = pad.getContext('2d')
function traceNow() { $('guide').textContent = letters[tracing]; ink.clearRect(0, 0, 600, 600); rest(false); say(letters[tracing]) }
const openTrace = () => { letters = quiz ? [...new Set([...quiz.ch, ...LETTERS])] : LETTERS; tracing = 0; show('trace', true); traceNow() }
$('write').onclick = $('endWrite').onclick = openTrace
$('padClear').onclick = () => ink.clearRect(0, 0, 600, 600); $('padNext').onclick = () => { tracing = (tracing + 1) % letters.length; traceNow() }
$('traceClose').onclick = () => { show('trace', false); if (stage.paused) rest(true) }
const at = e => { const r = pad.getBoundingClientRect(); return [(e.clientX - r.left) * 600 / r.width, (e.clientY - r.top) * 600 / r.height] }
pad.onpointerdown = e => { e.preventDefault(); drawing = true; pad.setPointerCapture(e.pointerId); ink.lineWidth = 34; ink.strokeStyle = '#ffb21f'; ink.lineCap = ink.lineJoin = 'round'; ink.beginPath(); ink.moveTo(...at(e)); ink.lineTo(...at(e)); ink.stroke() }
pad.onpointermove = e => { if (drawing) { ink.lineTo(...at(e)); ink.stroke() } }
pad.onpointerup = pad.onpointercancel = () => { drawing = false }
