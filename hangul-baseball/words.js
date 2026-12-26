// 낱말과 문제 만들기 (화면·야구와 무관)
export const WORDS = '사과🍎 나무🌳 모자🧢 야구⚾ 바나나🍌 포도🍇 고양이🐱 토끼🐰 오리🦆 기차🚂 자동차🚗 우유🥛 가방🎒 수박🍉 바다🌊 나비🦋 로봇🤖 여우🦊 하마🦛 구두👞 치즈🧀 사자🦁 딸기🍓 기린🦒 코끼리🐘 토마토🍅'.split(' ')
  .map(x => ({ name: x.match(/^[가-힣]+/)[0], icon: x.replace(/[가-힣]/g, '') }))
export const LETTERS = [...new Set(WORDS.flatMap(w => [...w.name]))]
const NAMES = new Set(WORDS.map(w => w.name))
export const shuffle = a => a.map(v => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map(x => x[1])
export const hasFinal = s => (s.charCodeAt(s.length - 1) - 0xac00) % 28 > 0
export const josa = (s, a, b) => s + (hasFinal(s) ? a : b)
const first = s => Math.floor((s.charCodeAt() - 0xac00) / 588)

const JAMO = { on: [...'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'], mid: [...'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ'] }
export const split = s => { const n = s.charCodeAt() - 0xac00; return [JAMO.on[Math.floor(n / 588)], JAMO.mid[Math.floor(n % 588 / 28)]] }
const other = (word, n, keep = () => true) => shuffle(WORDS.filter(w => w.name !== word.name && keep(w))).slice(0, n)

/* 활동. kind 는 공에 적는 것(글자 ball · 낱말 word · 그림 icon), need 는 순서대로 골라야 할 답,
   slots 는 낱말 칸의 상태(show 보임 · ghost 흐리게 · blank 빈칸) */
export const TASKS = {
  match: { title: '같은 글자를 찾아 줘!', level: 0 },
  copy: { title: '낱말을 똑같이 만들어 줘!', level: 0, build: true },
  first: { title: '첫 글자를 채워 줘!', level: 1 },
  order: { title: '글자를 차례대로 놓아 줘!', level: 1, build: true },
  name: { title: '그림에 맞는 낱말은?', level: 1 },
  listen: { title: '잘 듣고 낱말을 찾아 줘!', level: 1, voice: true },
  blank: { title: '빈칸을 채워 줘!', level: 2 },
  build: { title: '낱말을 모두 채워 줘!', level: 2, build: true },
  read: { title: '낱말을 읽고 그림을 찾아 줘!', level: 2 },
  jamo: { title: '두 소리를 합치면?', level: 2 },
}
export function chooseType(level, last, { voice = true, only = 'all' } = {}) {
  const list = Object.keys(TASKS).filter(k => TASKS[k].level === level && (voice || !TASKS[k].voice) && (only !== 'build' || TASKS[k].build))
  const fresh = list.filter(k => k !== last), pool = fresh.length ? fresh : list
  // 낱말 전체 만들기가 조금 더 자주 나온다
  const bag = pool.flatMap(k => TASKS[k].build ? [k, k] : [k]); return bag[Math.floor(Math.random() * bag.length)]
}
export function makeTask(word, type, count) {
  // 자모 합치기는 받침 없는 첫 글자만 쓴다
  if (type === 'jamo' && hasFinal(word.name[0])) word = shuffle(WORDS.filter(w => !hasFinal(w.name[0])))[0]
  const ch = [...word.name], base = { ...word, ch, type, title: TASKS[type].title, kind: 'ball', icons: true, build: !!TASKS[type].build }, fill = (state, pos) => ch.map((_, i) => pos === undefined || i === pos ? state : 'show')
  if (base.build) {
    const extra = type === 'build' ? shuffle(LETTERS.filter(x => !ch.includes(x))).slice(0, Math.max(1, 5 - ch.length - (count < 4 ? 1 : 0))) : []
    let tiles = shuffle([...ch, ...extra]); for (let i = 0; i < 9 && tiles.join('').startsWith(word.name); i++) tiles = shuffle(tiles)
    return { ...base, slots: fill(type === 'copy' ? 'ghost' : 'blank'), need: ch, tiles }
  }
  if (type === 'name' || type === 'listen') return { ...base, kind: 'word', icons: type === 'name', slots: null, need: [word.name], tiles: shuffle([word, ...other(word, Math.min(3, count) - 1, w => w.name[0] !== word.name[0])]).map(w => w.name) }
  if (type === 'read') return { ...base, kind: 'icon', icons: false, slots: fill('show'), need: [word.icon], tiles: shuffle([word, ...other(word, count - 1)]).map(w => w.icon) }
  const pos = type === 'blank' ? 1 + Math.floor(Math.random() * (ch.length - 1)) : 0, answer = ch[pos]
  // 넣었을 때 다른 낱말이 되거나 낱말 안에 이미 보이는 글자는 보기에서 뺀다
  let pool = shuffle(LETTERS.filter(x => x !== answer && !ch.includes(x) && !NAMES.has(ch.map((c, i) => i === pos ? x : c).join(''))))
  if (type === 'jamo') pool = pool.filter(x => !hasFinal(x))
  // 쉬운 활동은 첫소리가 다른 글자, 어려운 활동은 비슷한 글자를 섞는다
  if (type === 'match' || type === 'first') pool = pool.filter(x => first(x) !== first(answer))
  else pool.sort((a, b) => (first(b) === first(answer)) - (first(a) === first(answer)))
  return { ...base, slots: fill(type === 'match' ? 'mark' : 'blank', pos), need: [answer], tiles: shuffle([answer, ...pool.slice(0, count - 1)]), jamo: type === 'jamo' ? split(answer) : null }
}

// 안타·아웃에 따른 주자 이동. on[1..3] 은 주자 유무, 결과는 [출발, 도착] 목록
export function runnerMoves(on, kind) {
  const list = [3, 2, 1].filter(b => on[b])
  if (typeof kind === 'number') return [...list.map(b => [b, Math.min(4, b + kind)]), [0, kind]]
  if (kind === 'walk') return [...list.map(b => { let forced = true; for (let j = 1; j < b; j++) forced = forced && !!on[j]; return [b, forced ? b + 1 : b] }), [0, 1]]
  if (kind === 'ground') return list.map(b => { let forced = true; for (let j = 1; j < b; j++) forced = forced && !!on[j]; return [b, forced ? b + 1 : b] })
  return list.map(b => [b, b])
}
