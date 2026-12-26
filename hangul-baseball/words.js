// 낱말과 문제 만들기 (화면·야구와 무관)
export const WORDS = '사과🍎 나무🌳 모자🧢 야구⚾ 바나나🍌 포도🍇 고양이🐱 토끼🐰 오리🦆 기차🚂 자동차🚗 우유🥛 가방🎒 수박🍉 바다🌊 나비🦋 로봇🤖 여우🦊 하마🦛 구두👞 치즈🧀 사자🦁 딸기🍓 기린🦒 코끼리🐘 토마토🍅'.split(' ')
  .map(x => ({ name: x.match(/^[가-힣]+/)[0], icon: x.replace(/[가-힣]/g, '') }))
export const LETTERS = [...new Set(WORDS.flatMap(w => [...w.name]))]
const NAMES = new Set(WORDS.map(w => w.name))
export const shuffle = a => a.map(v => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map(x => x[1])
export const hasFinal = s => (s.charCodeAt(s.length - 1) - 0xac00) % 28 > 0
export const josa = (s, a, b) => s + (hasFinal(s) ? a : b)
const first = s => Math.floor((s.charCodeAt() - 0xac00) / 588)

// level 0 같은 글자 · 1 첫 글자 · 2 빈칸
export function makeQuiz(word, level, count) {
  const ch = [...word.name], pos = level === 2 ? 1 + Math.floor(Math.random() * (ch.length - 1)) : 0, answer = ch[pos]
  // 넣었을 때 다른 낱말이 되거나 낱말 안에 이미 보이는 글자는 보기에서 뺀다
  let pool = shuffle(LETTERS.filter(x => x !== answer && !ch.includes(x) && !NAMES.has(ch.map((c, i) => i === pos ? x : c).join(''))))
  // 쉬운 단계는 첫소리가 다른 글자, 어려운 단계는 비슷한 글자를 섞는다
  if (level < 2) pool = pool.filter(x => first(x) !== first(answer))
  else pool.sort((a, b) => (first(b) === first(answer)) - (first(a) === first(answer)))
  return { ...word, ch, pos, answer, level, choices: shuffle([answer, ...pool.slice(0, count - 1)]) }
}

// 안타·아웃에 따른 주자 이동. on[1..3] 은 주자 유무, 결과는 [출발, 도착] 목록
export function runnerMoves(on, kind) {
  const list = [3, 2, 1].filter(b => on[b])
  if (typeof kind === 'number') return [...list.map(b => [b, Math.min(4, b + kind)]), [0, kind]]
  if (kind === 'ground') return list.map(b => { let forced = true; for (let j = 1; j < b; j++) forced = forced && !!on[j]; return [b, forced ? b + 1 : b] })
  return list.map(b => [b, b])
}
