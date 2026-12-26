// 음성 안내와 합성 효과음
let ac, out, crowd, on = true
export function unlock() {
  try {
    if (!ac) {
      ac = new (window.AudioContext || window.webkitAudioContext)(); out = ac.createGain(); out.gain.value = on ? 1 : 0; out.connect(ac.destination)
      // 관중 소리: 걸러 낸 잡음을 계속 깔아 둔다
      const src = ac.createBufferSource(); src.buffer = noise(3); src.loop = true; const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 720; f.Q.value = .5
      crowd = ac.createGain(); crowd.gain.value = .022; src.connect(f).connect(crowd).connect(out); src.start()
    }
    ac.resume()
  } catch { /* 소리 없이도 놀이는 된다 */ }
}
function noise(sec) { const b = ac.createBuffer(1, ac.sampleRate * sec, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b }
function tone(f, d = .15, to = f, delay = 0, vol = .16, type = 'triangle') { const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + delay; o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + d); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + d); o.connect(g).connect(out); o.start(t); o.stop(t + d) }
function hiss(freq, d, vol, q = 1) { const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), t = ac.currentTime; s.buffer = noise(d); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + d); s.connect(f).connect(g).connect(out); s.start() }
const FX = {
  bat() { hiss(1900, .07, 1.1, .8); tone(1250, .09, 620, 0, .4); tone(320, .12, 140, 0, .3) },
  mitt() { hiss(420, .1, .9); tone(190, .1, 70, 0, .4, 'sine') },
  throw() { hiss(1300, .16, .16) },
  boom() { hiss(150, .7, .5, .7) },
  good() { [659, 784, 1047].forEach((f, i) => tone(f, .22, f, i * .08)) },
  bad() { tone(300, .22, 210, 0, .12) },
  tap() { tone(880, .08, 1320) },
  charge() { [392, 523, 659, 784, 659, 784].forEach((f, i) => tone(f, i === 5 ? .5 : .16, f, [0, .13, .26, .39, .6, .73][i], .13, 'square')) },
  cheer() { const t = ac.currentTime, g = crowd.gain; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(.24, t + .35); g.setTargetAtTime(.022, t + 1.8, 1) },
}
export const fx = name => { if (ac && FX[name]) try { FX[name]() } catch { /* 무시 */ } }
export function setSound(v) { on = v; if (out) out.gain.value = v ? 1 : 0; if (!v) hush() }
export const hush = () => window.speechSynthesis?.cancel()
export const rest = v => { if (ac) v ? ac.suspend() : ac.resume(); if (v) hush() }
let voice; const findVoice = () => { voice = window.speechSynthesis?.getVoices().find(v => v.lang.replace('_', '-').toLowerCase().startsWith('ko')) }
if (window.speechSynthesis) { findVoice(); speechSynthesis.addEventListener?.('voiceschanged', findVoice) }
export function say(...lines) {
  if (!on || !window.speechSynthesis) return; hush()
  for (const s of lines) { const u = new SpeechSynthesisUtterance(s); u.lang = 'ko-KR'; if (voice) u.voice = voice; u.rate = .85; u.pitch = 1.1; speechSynthesis.speak(u) }
}
// 한국어 목소리가 있어야 '듣고 찾기'를 낸다
export const canSpeak = () => on && !!voice
