// 경기 진행: 글자를 고르면 투구·타격·수비가 이어진다
import { createStage, CANCEL } from './stage.js'
import { WORDS, LETTERS, makeQuiz, runnerMoves, shuffle, josa } from './words.js'
import { unlock, fx, say, hush, rest, setSound } from './audio.js'

const $ = id => document.getElementById(id), pick = a => a[Math.floor(Math.random() * a.length)]
const KID = { shirt: '#ffffff', ink: '#1b3f94', name: '이한', main: 0x1d4fb8, pants: 0xf5f5f1 }, BEAR = { shirt: '#c9343a', ink: '#fff4e4', name: '곰돌', main: 0x9d1f28, pants: 0xdfe1e6 }
const MAX_BATTERS = 5

/* ── 보호자 설정 ── */
const prefs = { level: 'auto', count: 3, innings: 2 }
try { Object.assign(prefs, JSON.parse(localStorage.getItem('ihanBaseball5')) || {}) } catch { /* 기본값 사용 */ }
document.querySelectorAll('[data-set]').forEach(row => {
  const k = row.dataset.set, paint = () => row.querySelectorAll('button').forEach(b => { const on = b.value === String(prefs[k]); b.classList.toggle('sel', on); b.setAttribute('aria-pressed', on) })
  row.onclick = e => { const b = e.target.closest('button'); if (!b) return; prefs[k] = b.value === 'auto' ? 'auto' : +b.value; paint(); try { localStorage.setItem('ihanBaseball5', JSON.stringify(prefs)) } catch { /* 저장 불가 */ } }
  paint()
})

let stage
try { stage = createStage($('scene')); stage.sound = fx } catch (e) { console.error(e); $('fail').hidden = false }

let g = null, quiz = null, chooseDone = null, tapDone = null, idle = [], sound = true, deck = []
const later = (s, f) => stage.wait(s).then(f, () => { })
const show = (id, v) => { $(id).hidden = !v }

/* ── 화면 표시 ── */
function hud() {
  $('kidScore').textContent = g.kid; $('bearScore').textContent = g.bear
  $('inning').textContent = g.inning + '회'; $('half').textContent = g.attack ? '공격' : '수비'
  document.body.dataset.half = g.attack ? 'attack' : 'defense'
  for (let i = 1; i < 4; i++) $('b' + i).classList.toggle('on', !!g.on[i])
  $('strikes').innerHTML = dots(2, g.strikes); $('outs').innerHTML = dots(2, g.outs)
  $('bug').setAttribute('aria-label', `${g.inning}회 ${g.attack ? '공격' : '수비'}, 이한이 ${g.kid}, 곰돌이 ${g.bear}, 스트라이크 ${g.strikes}, 아웃 ${g.outs}`)
}
const dots = (n, k) => Array.from({ length: n }, (_, i) => `<i class="${i < k ? 'on' : ''}"></i>`).join('')
function shout(text, big = '') { const t = $('shout'); t.textContent = text; t.className = ''; void t.offsetWidth; t.className = 'go ' + big }
function card(open) { // open: 정답 글자를 보여 줄지
  $('icon').textContent = quiz.icon
  $('word').innerHTML = quiz.ch.map((c, i) => i === quiz.pos ? `<b class="${open ? 'open' : quiz.level ? 'blank' : 'open'}">${open || !quiz.level ? c : ''}</b>` : `<span>${c}</span>`).join('')
  stage.board({ icon: quiz.icon, word: quiz.ch.map((c, i) => i === quiz.pos && quiz.level && !open ? '□' : c).join(''), on: quiz.pos, title: g.attack ? '이한이 공격!' : '이한이 수비!' })
}
function prompt() {
  const { name, answer, level } = quiz
  if (level === 0) say(`${name}.`, `${josa(answer, '을', '를')} 찾아 줘!`); else if (level === 1) say(`${name}!`, '첫 글자는 뭘까?'); else say(`${name}!`, '빈칸에 뭐가 들어갈까?')
}
function openQuiz(gone = []) {
  card(false)
  $('balls').replaceChildren(...quiz.choices.map(x => { const b = document.createElement('button'); b.className = 'ball'; b.innerHTML = `<span>${x}</span>`; b.setAttribute('aria-label', x); b.disabled = gone.includes(x); b.classList.toggle('hint', gone.length > 0 && x === quiz.answer); b.onclick = () => choose(x, b); return b }))
  $('quiz').className = 'open'
}
// 가만히 있으면 다시 들려주고, 더 기다리면 정답 공을 흔들어 준다
function nudge(id) { later(9, () => { if (idle === id && chooseDone) { prompt(); later(9, () => { if (idle === id && chooseDone) { [...$('balls').children].find(b => b.textContent === quiz.answer)?.classList.add('hint'); prompt() } }) } }) }
function waitChoice(gone) { openQuiz(gone); idle = {}; nudge(idle); return new Promise((ok, no) => { chooseDone = { ok, no } }) }
function choose(x, b) {
  if (!chooseDone || stage.paused) return
  const d = chooseDone; chooseDone = null; b.classList.add('picked', x === quiz.answer ? 'right' : 'wrong'); fx(x === quiz.answer ? 'good' : 'bad'); for (const o of $('balls').children) o.disabled = true; d.ok(x)
}
const closeQuiz = () => { $('quiz').className = '' }

/* ── 한 타석 ── */
function nextWord() { if (!deck.length) deck = shuffle(WORDS).filter(w => w.name !== quiz?.name); return deck.shift() }
function level() { return prefs.level === 'auto' ? g.level : prefs.level }
function learn(ok) {
  if (ok) { g.good++; g.streak = Math.max(1, g.streak + 1); g.words.add(quiz) } else { g.streak = Math.min(-1, g.streak - 1); g.again.set(quiz.name, quiz); deck.splice(2, 0, { name: quiz.name, icon: quiz.icon }) }
  if (g.streak >= 4 && g.level < 2) { g.level++; g.streak = 0 } else if (g.streak <= -2) { g.level = Math.max(0, g.level - 1); g.streak = 0 }
}
function swingTap() { // 공이 가까울 때 화면을 톡 치면 더 멀리 간다. 안 쳐도 안타!
  const r = $('ring'); r.hidden = false; r.className = ''; let result = 0, open = true
  const place = () => { if (!open) return; const [x, y] = stage.project(), left = stage.timeToContact(); r.style.left = x + 'px'; r.style.top = y + 'px'; r.style.setProperty('--s', 1 + Math.max(0, left) * 4.2); r.classList.toggle('now', left < .3); requestAnimationFrame(place) }
  place(); tapDone = () => { if (!open || result) return; result = stage.timeToContact() < .3 ? 2 : 1; r.classList.add('hit'); fx('tap') }
  return () => { open = false; tapDone = null; r.hidden = true; return result }
}
async function attack() {
  g.strikes = 0; quiz = makeQuiz(nextWord(), level(), prefs.count); stage.newBatter(g.on, true); hud(); prompt()
  const gone = []
  for (;;) {
    const x = await waitChoice(gone); if (x === quiz.answer) break
    say(`이건 ${x}.`, `${josa(quiz.answer, '을', '를')} 찾아 봐!`); gone.push(x); await stage.wait(.45); closeQuiz()
    await stage.pitch({ letter: x, result: 'take' }); g.strikes = Math.min(2, g.strikes + 1); hud(); shout('스트라이크'); await stage.wait(1); stage.setShot('bat', false, 4)
  }
  learn(!gone.length); card(true); say(`${quiz.answer}!`, `${quiz.name}!`); await stage.wait(.75); closeQuiz()
  let stop; await stage.pitch({ letter: quiz.answer, result: 'hit', onNear() { stop = swingTap(); if (!g.taught) { g.taught = true; say('톡!') } } })
  const tap = stop ? stop() : 0
  const kind = gone.length > 1 ? 'ground' : gone.length ? (tap ? 2 : 1) : tap === 2 ? (Math.random() < .6 ? 4 : pick([2, 3])) : tap ? pick([1, 2, 2]) : 1
  await finish(kind)
}
async function defend() {
  const two = g.batters % 3 === 1; g.strikes = two ? 2 : 0
  quiz = makeQuiz(nextWord(), level(), prefs.count); stage.newBatter(g.on, false); hud(); if (two) shout('하나만 더!'); prompt()
  const x = await waitChoice([]), ok = x === quiz.answer; learn(ok); card(true)
  if (ok) say(`${quiz.answer}!`, `${quiz.name}!`); else { say(`이건 ${x}.`, `${quiz.name}의 ${josa(quiz.answer, '은', '는')} 이거야!`);[...$('balls').children].find(b => b.textContent === quiz.answer)?.classList.add('hint') }
  await stage.wait(ok ? .75 : 2.6); closeQuiz()
  if (ok && two) { await stage.pitch({ letter: x, result: 'miss' }); stage.strikeout(); return finish('k') }
  await stage.pitch({ letter: x, result: 'hit' }); await finish(ok ? pick(['fly', 'ground']) : 1)
}
async function finish(kind) {
  const hit = typeof kind === 'number', moves = kind === 'k' ? runnerMoves(g.on, 'fly') : runnerMoves(g.on, kind)
  if (kind !== 'k') {
    if (hit && g.attack) fx('cheer')
    if (kind === 4) later(1.1, () => { shout('홈런!', 'huge'); say('홈런!'); fx('cheer') })
    await stage.hit(kind)
  }
  const runs = hit ? moves.filter(m => m[1] === 4).length : 0
  if (!hit) g.outs++
  if (g.attack) { g.kid += runs; if (hit) g.hits++; if (kind === 4) g.homers++ } else g.bear += runs
  const lastOut = g.outs >= 3
  g.on = [0, 0, 0, 0]; if (!lastOut) for (const [, to] of moves) if (to > 0 && to < 4) g.on[to] = 1
  stage.settle(moves); g.batters++; hud()
  const name = { 1: '안타!', 2: '2루타!', 3: '3루타!', 4: '홈런!', ground: '아웃!', fly: '잡았다! 아웃!', k: '삼진 아웃!' }[kind], spoken = { 2: '이루타!', 3: '삼루타!' }[kind] || name
  const mine = g.attack === hit
  shout(name + (runs ? ` ${runs}점!` : ''), mine ? '' : 'calm'); if (mine) fx('cheer')
  say(spoken + (runs ? ` ${['', '한', '두', '세', '네'][runs]} 점!` : ''), ...(mine ? [] : ['괜찮아! 다시 해 보자!']))
  await stage.wait(1.7)
}

/* ── 경기 ── */
const walkOff = () => !g.attack && g.inning === g.innings && g.bear > g.kid
async function half(attacking) {
  Object.assign(g, { attack: attacking, outs: 0, strikes: 0, batters: 0, on: [0, 0, 0, 0] }); closeQuiz()
  stage.teams(attacking ? KID : BEAR, attacking ? BEAR : KID); stage.board({ title: g.inning + '회' }); stage.newBatter(g.on, attacking); hud()
  $('changeArt').src = attacking ? 'bat.png' : 'mitt.png'; $('changeText').textContent = attacking ? '공격!' : '수비!'; $('changeSub').textContent = g.inning + '회'
  show('change', true); fx('charge'); say(attacking ? '이한이 공격! 글자 공을 골라 줘!' : '이한이 수비! 글자 공을 던져 줘!'); await stage.wait(2.9); show('change', false)
  while (g.outs < 3 && g.batters < MAX_BATTERS && !walkOff()) await (attacking ? attack() : defend())
}
async function play() {
  stop(); const me = g = { inning: 1, innings: prefs.innings, kid: 0, bear: 0, hits: 0, homers: 0, good: 0, streak: 0, level: 0, words: new Set(), again: new Map(), on: [0, 0, 0, 0], outs: 0, strikes: 0, attack: true, batters: 0 }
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
function stop() { chooseDone?.no(CANCEL); chooseDone = null; tapDone = null; idle = null; stage.cancel(); stage.paused = false; hush(); $('ring').hidden = true; $('shout').className = ''; closeQuiz(); for (const id of ['change', 'pause', 'setup', 'trace']) show(id, false) }
function home() { stop(); g = null; document.body.dataset.mode = 'home'; stage.teams(KID, BEAR); stage.board({}); stage.menu() }
function pause() { if (!g || stage.paused || document.body.dataset.mode !== 'play') return; stage.paused = true; rest(true); show('pause', true); $('resume').focus({ preventScroll: true }) }

if (stage) {
  $('play').onclick = $('replay').onclick = () => { unlock(); fx('tap'); play() }
  $('pauseBtn').onclick = pause
  $('resume').onclick = () => { stage.paused = false; rest(false); show('pause', false); if (chooseDone) prompt() }
  $('quit').onclick = $('endHome').onclick = () => { rest(false); home() }
  $('soundBtn').onclick = () => { sound = !sound; setSound(sound); $('soundBtn').textContent = sound ? '🔊' : '🔇'; $('soundBtn').setAttribute('aria-label', sound ? '소리 끄기' : '소리 켜기'); if (sound && chooseDone) prompt() }
  $('card').onclick = () => { if (chooseDone && !stage.paused) prompt() }
  $('gear').onclick = () => show('setup', true); $('setupDone').onclick = () => show('setup', false)
  $('scene').addEventListener('pointerdown', () => tapDone?.()); $('ring').addEventListener('pointerdown', () => tapDone?.())
  document.addEventListener('keydown', e => { if (e.code === 'Space' && tapDone) { e.preventDefault(); tapDone() } else if (e.key === 'Escape') pause() })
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
