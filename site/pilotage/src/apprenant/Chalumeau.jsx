import { useEffect, useRef } from 'react'
import logoUrl from '../../../public/media/logo-yeba.png'

// Intro « gravure au chalumeau » : le logo OFFICIEL (fichier fourni, jamais redessiné) est découvert le long de sa
// propre forme, comme creusé dans une plaque d'acier ; le sillon rougeoie puis refroidit, des étincelles jaillissent,
// enfin la plaque s'illumine et le logo apparaît dans ses vraies couleurs sous un halo or.
// Durée totale ≈ 6,2 s (le serveur ouvre la 1re question à 6,5 s). Mouvement réduit : logo fixe, sans animation.

const T_GRAVURE = 4100
const T_REFROIDI = 600
const T_ECLAT = 1300
const T_TOTAL = T_GRAVURE + T_REFROIDI + T_ECLAT + 200

const charger = (src) => new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = src })
const lisse = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x))
const toile = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c }

/** Points du logo, ordonnés au plus proche voisin : la torche « écrit » la forme au lieu de la balayer. */
function trajet(alpha, W, H, pas) {
  const pts = []
  for (let y = 0; y < H; y += pas) for (let x = 0; x < W; x += pas) if (alpha[(y * W + x) * 4 + 3] > 140) pts.push([x, y])
  if (!pts.length) return pts
  const n = pts.length
  const pris = new Uint8Array(n)
  let i = pts.reduce((m, p, k) => (p[1] < pts[m][1] ? k : m), 0)
  const ordre = [pts[i]]
  pris[i] = 1
  for (let c = 1; c < n; c++) {
    let best = -1
    let dmin = Infinity
    const [x0, y0] = pts[i]
    for (let k = 0; k < n; k++) {
      if (pris[k]) continue
      const dx = pts[k][0] - x0
      const dy = pts[k][1] - y0
      const d = dx * dx + dy * dy
      if (d < dmin) { dmin = d; best = k; if (d <= pas * pas) break }
    }
    pris[best] = 1
    i = best
    ordre.push(pts[best])
  }
  return ordre
}

export default function Chalumeau({ onFin }) {
  const ref = useRef(null)
  const fin = useRef(onFin)
  fin.current = onFin

  useEffect(() => {
    let arret = false
    let raf = 0
    let minuteur = 0
    const reduit = matchMedia('(prefers-reduced-motion: reduce)').matches

    ;(async () => {
      const img = await charger(logoUrl)
      if (arret) return
      const canvas = ref.current
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      const W = Math.round(Math.min(window.innerWidth * 0.84, 460))
      const H = Math.round((W * img.height) / img.width)
      const M = Math.round(W * 0.08) // marge de plaque autour du logo
      const CW = W + 2 * M
      const CH = H + 2 * M
      canvas.width = CW * dpr
      canvas.height = CH * dpr
      canvas.style.width = CW + 'px'
      canvas.style.height = CH + 'px'
      const ctx = canvas.getContext('2d')
      ctx.scale(dpr, dpr)

      // Logo détouré : seuls les pixels quasi blancs du fond deviennent transparents
      const logo = toile(W, H)
      const lc = logo.getContext('2d', { willReadFrequently: true })
      lc.drawImage(img, 0, 0, W, H)
      const px = lc.getImageData(0, 0, W, H)
      for (let i = 0; i < px.data.length; i += 4) {
        const m = Math.min(px.data[i], px.data[i + 1], px.data[i + 2])
        px.data[i + 3] = Math.round(px.data[i + 3] * Math.max(0, Math.min(1, (246 - m) / 46)))
      }
      lc.putImageData(px, 0, 0)

      // Plaque d'acier brossé (précalculée)
      const plaque = toile(CW, CH)
      const pc = plaque.getContext('2d')
      const g = pc.createLinearGradient(0, 0, CW, CH)
      g.addColorStop(0, '#c9ced6')
      g.addColorStop(0.5, '#9aa1ab')
      g.addColorStop(1, '#bfc4cc')
      pc.fillStyle = g
      pc.beginPath()
      pc.roundRect(0, 0, CW, CH, 18)
      pc.fill()
      pc.save()
      pc.clip()
      for (let k = 0; k < CH * 2.5; k++) {
        pc.strokeStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.05)'
        pc.lineWidth = Math.random() * 1.2
        const y = Math.random() * CH
        pc.beginPath()
        pc.moveTo(0, y)
        pc.lineTo(CW, y + (Math.random() - 0.5) * 2)
        pc.stroke()
      }
      const v = pc.createRadialGradient(CW / 2, CH / 2, CW * 0.2, CW / 2, CH / 2, CW * 0.75)
      v.addColorStop(0, 'rgba(0,0,0,0)')
      v.addColorStop(1, 'rgba(0,0,0,0.28)')
      pc.fillStyle = v
      pc.fillRect(0, 0, CW, CH)
      pc.restore()

      // Image finale (aussi utilisée si le mouvement est réduit)
      const finale = () => {
        ctx.clearRect(0, 0, CW, CH)
        ctx.drawImage(plaque, 0, 0)
        ctx.fillStyle = 'rgba(255,255,255,0.93)'
        ctx.beginPath()
        ctx.roundRect(0, 0, CW, CH, 18)
        ctx.fill()
        ctx.save()
        ctx.shadowColor = 'rgba(201,171,76,0.75)'
        ctx.shadowBlur = 16
        ctx.drawImage(logo, M, M)
        ctx.restore()
      }
      if (reduit) {
        finale()
        minuteur = setTimeout(() => fin.current?.(), 1200)
        return
      }

      const pas = Math.max(3, Math.round(W / 105))
      const chemin = trajet(px.data, W, H, pas)
      const brule = toile(W, H) // zones déjà creusées
      const bc = brule.getContext('2d')
      const chaleur = toile(W, H) // incandescence, qui refroidit
      const hc = chaleur.getContext('2d')
      const tmp = toile(W, H)
      const tc = tmp.getContext('2d')
      const etincelles = []
      let fait = 0
      let avant = performance.now()
      const t0 = avant

      const silhouette = (couleur, alpha) => {
        tc.globalCompositeOperation = 'source-over'
        tc.clearRect(0, 0, W, H)
        tc.drawImage(brule, 0, 0)
        tc.globalCompositeOperation = 'source-in'
        tc.globalAlpha = alpha
        tc.fillStyle = couleur
        tc.fillRect(0, 0, W, H)
        tc.globalAlpha = 1
        return tmp
      }

      const image = (maintenant) => {
        if (arret) return
        const t = maintenant - t0
        const dt = Math.min(0.05, (maintenant - avant) / 1000)
        avant = maintenant

        // 1. La torche avance le long du logo
        const cible = Math.floor(lisse(Math.min(1, t / T_GRAVURE)) * chemin.length)
        const tete = chemin[Math.max(0, Math.min(chemin.length - 1, cible - 1))]
        for (; fait < cible; fait++) {
          const [x, y] = chemin[fait]
          bc.fillStyle = '#000'
          bc.beginPath()
          bc.arc(x, y, pas * 1.05, 0, Math.PI * 2)
          bc.fill()
          const h = hc.createRadialGradient(x, y, 0, x, y, pas * 2.6)
          h.addColorStop(0, 'rgba(255,250,220,0.9)')
          h.addColorStop(0.35, 'rgba(255,170,60,0.7)')
          h.addColorStop(1, 'rgba(255,60,0,0)')
          hc.globalCompositeOperation = 'lighter'
          hc.fillStyle = h
          hc.fillRect(x - pas * 3, y - pas * 3, pas * 6, pas * 6)
        }
        if (t < T_GRAVURE && tete) {
          for (let k = 0; k < 7; k++) {
            const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.6
            const vit = 120 + Math.random() * 260
            etincelles.push({ x: tete[0] + M, y: tete[1] + M, vx: Math.cos(a) * vit, vy: Math.sin(a) * vit, vie: 0, max: 0.35 + Math.random() * 0.55 })
          }
        }
        // Refroidissement du métal
        hc.globalCompositeOperation = 'destination-out'
        hc.fillStyle = `rgba(0,0,0,${t > T_GRAVURE ? 0.09 : 0.035})`
        hc.fillRect(0, 0, W, H)

        // 2. Composition
        ctx.clearRect(0, 0, CW, CH)
        ctx.drawImage(plaque, 0, 0)
        const eclat = lisse((t - T_GRAVURE - T_REFROIDI) / T_ECLAT)
        // Sillon creusé : ombre en haut à gauche, reflet en bas à droite, fond noirci
        ctx.drawImage(silhouette('#000', 0.55), M - 1.2, M - 1.2)
        ctx.drawImage(silhouette('#fff', 0.5), M + 1.2, M + 1.2)
        tc.globalCompositeOperation = 'source-over'
        tc.clearRect(0, 0, W, H)
        tc.drawImage(brule, 0, 0)
        tc.globalCompositeOperation = 'source-in'
        tc.drawImage(logo, 0, 0)
        tc.globalCompositeOperation = 'source-atop'
        tc.fillStyle = 'rgba(28,30,36,0.8)'
        tc.fillRect(0, 0, W, H)
        ctx.drawImage(tmp, M, M)
        // Incandescence, seulement dans le sillon
        tc.globalCompositeOperation = 'source-over'
        tc.clearRect(0, 0, W, H)
        tc.drawImage(chaleur, 0, 0)
        tc.globalCompositeOperation = 'destination-in'
        tc.drawImage(brule, 0, 0)
        ctx.save()
        ctx.globalCompositeOperation = 'lighter'
        ctx.drawImage(tmp, M, M)
        ctx.restore()

        // 3. Flamme du chalumeau (cône bleu, cœur blanc)
        if (t < T_GRAVURE && tete) {
          const x = tete[0] + M
          const y = tete[1] + M
          const r = 26 + Math.random() * 6
          const f = ctx.createRadialGradient(x, y, 0, x, y, r)
          f.addColorStop(0, 'rgba(255,255,255,1)')
          f.addColorStop(0.15, 'rgba(190,220,255,0.95)')
          f.addColorStop(0.45, 'rgba(90,140,255,0.45)')
          f.addColorStop(1, 'rgba(255,130,40,0)')
          ctx.save()
          ctx.globalCompositeOperation = 'lighter'
          ctx.fillStyle = f
          ctx.fillRect(x - r, y - r, r * 2, r * 2)
          ctx.restore()
        }

        // 4. Étincelles (gravité, refroidissement du blanc vers l'orange)
        ctx.save()
        ctx.globalCompositeOperation = 'lighter'
        ctx.lineCap = 'round'
        for (let k = etincelles.length - 1; k >= 0; k--) {
          const s = etincelles[k]
          s.vie += dt
          if (s.vie > s.max || s.y > CH + 10) { etincelles.splice(k, 1); continue }
          s.vy += 820 * dt
          s.x += s.vx * dt
          s.y += s.vy * dt
          const r = 1 - s.vie / s.max
          ctx.strokeStyle = `hsla(${28 + 30 * r}, 100%, ${55 + 40 * r}%, ${r})`
          ctx.lineWidth = 1.1 + r
          ctx.beginPath()
          ctx.moveTo(s.x, s.y)
          ctx.lineTo(s.x - s.vx * 0.018, s.y - s.vy * 0.018)
          ctx.stroke()
        }
        ctx.restore()

        // 5. Illumination : la plaque s'éclaire, le logo prend ses vraies couleurs, halo or et reflet
        if (eclat > 0) {
          ctx.save()
          ctx.globalAlpha = eclat * 0.93
          ctx.fillStyle = '#fff'
          ctx.beginPath()
          ctx.roundRect(0, 0, CW, CH, 18)
          ctx.fill()
          ctx.globalAlpha = eclat
          ctx.shadowColor = 'rgba(201,171,76,0.95)'
          ctx.shadowBlur = 16 + 26 * Math.sin(Math.PI * eclat)
          ctx.drawImage(logo, M, M)
          ctx.restore()
          const bx = -W * 0.4 + eclat * W * 1.8
          tc.globalCompositeOperation = 'source-over'
          tc.clearRect(0, 0, W, H)
          tc.drawImage(logo, 0, 0)
          tc.globalCompositeOperation = 'source-atop'
          const reflet = tc.createLinearGradient(bx - 60, 0, bx + 60, H)
          reflet.addColorStop(0, 'rgba(255,255,255,0)')
          reflet.addColorStop(0.5, 'rgba(255,255,255,0.55)')
          reflet.addColorStop(1, 'rgba(255,255,255,0)')
          tc.fillStyle = reflet
          tc.fillRect(0, 0, W, H)
          ctx.save()
          ctx.globalAlpha = Math.sin(Math.PI * eclat)
          ctx.drawImage(tmp, M, M)
          ctx.restore()
        }

        if (t < T_TOTAL) raf = requestAnimationFrame(image)
        else {
          finale()
          fin.current?.()
        }
      }
      raf = requestAnimationFrame(image)
    })().catch(() => fin.current?.())

    return () => {
      arret = true
      cancelAnimationFrame(raf)
      clearTimeout(minuteur)
    }
  }, [])

  return (
    <div className="chalumeau">
      <canvas ref={ref} role="img" aria-label="Logo YEBA FORMATIONS" />
      <p className="visuellement-cache" aria-live="polite">Le questionnaire va commencer.</p>
    </div>
  )
}
