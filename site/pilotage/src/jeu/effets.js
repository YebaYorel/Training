// Effets du jeu : sons synthétisés (aucun fichier, aucun service externe) et confettis.
// Tout respecte « moins d'animations » (prefers-reduced-motion) et le bouton son coupé.

const CLE_MUET = 'jeu.muet'
export const estMuet = () => localStorage.getItem(CLE_MUET) === '1'
export const reglerMuet = (v) => localStorage.setItem(CLE_MUET, v ? '1' : '0')
export const animationsReduites = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

let contexte = null
function audio() {
  if (estMuet()) return null
  const C = window.AudioContext || window.webkitAudioContext
  if (!C) return null
  contexte ||= new C()
  if (contexte.state === 'suspended') contexte.resume()
  return contexte
}

/** Bip court (compte à rebours). */
export function bip(frequence = 660, duree = 0.14, volume = 0.18) {
  const a = audio()
  if (!a) return
  const o = a.createOscillator()
  const g = a.createGain()
  o.type = 'sine'
  o.frequency.value = frequence
  g.gain.setValueAtTime(0, a.currentTime)
  g.gain.linearRampToValueAtTime(volume, a.currentTime + 0.01)
  g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + duree)
  o.connect(g).connect(a.destination)
  o.start()
  o.stop(a.currentTime + duree + 0.02)
}

/** Applaudissements : une foule de claquements de bruit filtré, plus nourrie pour la 1re place. */
export function applaudir(duree = 2.8, intensite = 1) {
  const a = audio()
  if (!a) return
  const taille = Math.floor(a.sampleRate * 0.06)
  const tampon = a.createBuffer(1, taille, a.sampleRate)
  const d = tampon.getChannelData(0)
  for (let i = 0; i < taille; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / taille, 2)
  const sortie = a.createGain()
  sortie.gain.value = 0.9
  sortie.connect(a.destination)
  const debut = a.currentTime + 0.05
  const n = Math.round(70 * duree * intensite)
  for (let i = 0; i < n; i++) {
    // densité forte au début, qui retombe en fin d'ovation
    const t = debut + duree * Math.pow(Math.random(), 1.4)
    const s = a.createBufferSource()
    s.buffer = tampon
    s.playbackRate.value = 0.8 + Math.random() * 0.5
    const f = a.createBiquadFilter()
    f.type = 'bandpass'
    f.frequency.value = 900 + Math.random() * 1800
    f.Q.value = 0.9
    const g = a.createGain()
    g.gain.value = 0.12 + Math.random() * 0.22
    s.connect(f).connect(g).connect(sortie)
    s.start(t)
  }
}

/** Accord de victoire (projection, 1re place). */
export function fanfare() {
  const a = audio()
  if (!a) return
  ;[523.25, 659.25, 783.99, 1046.5].forEach((f, i) => setTimeout(() => bip(f, 0.35, 0.12), i * 140))
}

/** Pluie de confettis aux couleurs YEBA, sur toute la fenêtre, pendant `duree` ms. */
export function confettis(duree = 5000) {
  if (animationsReduites()) return
  const c = document.createElement('canvas')
  c.setAttribute('aria-hidden', 'true')
  Object.assign(c.style, { position: 'fixed', inset: '0', width: '100vw', height: '100vh', pointerEvents: 'none', zIndex: 9999 })
  document.body.appendChild(c)
  const x = c.getContext('2d')
  const ratio = window.devicePixelRatio || 1
  const W = (c.width = innerWidth * ratio)
  const H = (c.height = innerHeight * ratio)
  const couleurs = ['#C9AB4C', '#F2D98A', '#FFFFFF', '#2B5AA0', '#7FB2FF']
  const nb = Math.min(260, Math.round((innerWidth * innerHeight) / 5000))
  const pieces = Array.from({ length: nb }, () => ({
    x: Math.random() * W, y: -Math.random() * H * 0.6, l: (6 + Math.random() * 8) * ratio, h: (10 + Math.random() * 10) * ratio,
    vx: (Math.random() - 0.5) * 3 * ratio, vy: (2 + Math.random() * 4) * ratio, r: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.25,
    c: couleurs[Math.floor(Math.random() * couleurs.length)],
  }))
  const fin = performance.now() + duree
  const pas = (t) => {
    x.clearRect(0, 0, W, H)
    const reste = Math.max(0, (fin - t) / 800)
    x.globalAlpha = Math.min(1, reste)
    for (const p of pieces) {
      p.x += p.vx + Math.sin(p.y / (40 * ratio)) * 0.6
      p.y += p.vy
      p.r += p.vr
      if (p.y > H && t < fin - 1200) { p.y = -20; p.x = Math.random() * W }
      x.save()
      x.translate(p.x, p.y)
      x.rotate(p.r)
      x.fillStyle = p.c
      x.fillRect(-p.l / 2, -p.h / 2, p.l, p.h * Math.abs(Math.cos(p.r)))
      x.restore()
    }
    if (t < fin) requestAnimationFrame(pas)
    else c.remove()
  }
  requestAnimationFrame(pas)
}
