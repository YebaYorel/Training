// Vitrine des formations (demande d'Aurélien du 2026-12-11) :
//  • chaque carte porte une AFFICHE dessinée (SVG, charte « Cyber-Garage Premium » : fond nuit, néons bleu et or,
//    réseau de points, motif 974) qui S'ANIME au survol ou au focus clavier ;
//  • au clic, l'affiche S'ÉTEND à toute la page (animation partagée Framer Motion) puis joue une
//    BANDE-ANNONCE de 13 secondes : titre → ce que vous saurez faire → le programme → en pratique → passer à l'action.
// Aucune image générée par IA, aucun fichier lourd : tout est vectoriel (rapide, net sur tous les écrans, bon pour le SEO).
// Accessibilité : pause/lecture, « Passer », Échap, focus piégé dans la bande-annonce, mouvement réduit → tout s'affiche
// d'un coup sans animation automatique (RGAA 13.8, WCAG 2.2.2).
import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { ArrowRight, Pause, Play, SkipForward, X } from 'lucide-react'
import { euros } from './data.js'

const EASE = [0.22, 1, 0.36, 1]
const DUREE = 13000 // ms

/* ---------- Thème de chaque affiche (par référence, sinon par module) ---------- */
const THEME_REF = {
  'FOR-0002': 'auto', 'FOR-0003': 'gouv', 'FOR-0004': 'vente', 'FOR-0006': 'copilot', 'FOR-0008': 'equipe',
  'FOR-0009': 'voix', 'FOR-0010': 'mail', 'FOR-0011': 'ia', 'FOR-0013': 'agents', 'FOR-0014': 'cible', 'FOR-0015': 'souverain',
}
const THEME_CAT = { ia: 'ia', auto: 'auto', vente: 'vente', gouv: 'gouv' }
export const themeDe = (f) => THEME_REF[f.ref] || THEME_CAT[f.cat] || 'ia'

// Réseau de points de fond (identique pour toutes : la signature visuelle YEBA)
const POINTS = [[22, 30], [70, 14], [118, 42], [170, 18], [226, 36], [280, 12], [330, 40], [378, 20], [40, 210], [96, 226], [150, 204], [250, 222], [304, 206], [360, 228], [14, 120], [388, 118]]
const LIAISONS = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [8, 9], [9, 10], [11, 12], [12, 13], [0, 14], [14, 8], [7, 15], [15, 13]]

function Fond({ id }) {
  return (
    <>
      <defs>
        <radialGradient id={'halo-' + id} cx="50%" cy="55%" r="65%">
          <stop offset="0" stopColor="#1B3A6B" />
          <stop offset="1" stopColor="#0a1426" />
        </radialGradient>
        <linearGradient id={'neon-' + id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#7fa6ea" />
          <stop offset="1" stopColor="#C9AB4C" />
        </linearGradient>
        <filter id={'lueur-' + id} x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="2.4" result="f" />
          <feMerge>
            <feMergeNode in="f" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <rect width="400" height="240" fill={`url(#halo-${id})`} />
      <g className="af-reseau" stroke="#7fa6ea" strokeOpacity=".28" strokeWidth="1">
        {LIAISONS.map(([a, b], k) => (
          <line key={k} x1={POINTS[a][0]} y1={POINTS[a][1]} x2={POINTS[b][0]} y2={POINTS[b][1]} />
        ))}
      </g>
      <g fill="#C9AB4C" fillOpacity=".55">
        {POINTS.map(([x, y], k) => (
          <circle key={k} cx={x} cy={y} r="2.2" className="af-point" style={{ '--i': k }} />
        ))}
      </g>
      <text x="386" y="232" textAnchor="end" className="af-974">974</text>
    </>
  )
}

/* ---------- Les scènes : formes simples, chacune avec une ou deux animations ---------- */
function Scene({ theme, id }) {
  const neon = `url(#neon-${id})`
  const lueur = `url(#lueur-${id})`
  switch (theme) {
    case 'auto':
      return (
        <g filter={lueur}>
          <path d="M90 120 C150 60 250 180 310 120" className="af-flux" stroke={neon} strokeWidth="4" fill="none" />
          {[[90, 120, 'Déclencheur'], [200, 120, 'Condition'], [310, 120, 'Action']].map(([x, y], k) => (
            <g key={k} className="af-noeud" style={{ '--i': k }}>
              <circle cx={x} cy={y} r="26" fill="#0d1f3c" stroke={k === 1 ? '#C9AB4C' : '#7fa6ea'} strokeWidth="3" />
              <circle cx={x} cy={y} r="8" fill={k === 1 ? '#C9AB4C' : '#7fa6ea'} />
            </g>
          ))}
          <g className="af-tourne" style={{ transformOrigin: '200px 120px' }}>
            {Array.from({ length: 8 }, (_, k) => (
              <rect key={k} x="197" y="86" width="6" height="10" rx="2" fill="#C9AB4C" transform={`rotate(${k * 45} 200 120)`} />
            ))}
          </g>
        </g>
      )
    case 'agents':
      return (
        <g filter={lueur}>
          {[120, 200, 280].map((x, k) => (
            <g key={x} className="af-flotte" style={{ '--i': k }}>
              <rect x={x - 26} y="92" width="52" height="46" rx="12" fill="#0d1f3c" stroke="#7fa6ea" strokeWidth="3" />
              <circle cx={x - 10} cy="114" r="5" fill="#C9AB4C" className="af-cligne" />
              <circle cx={x + 10} cy="114" r="5" fill="#C9AB4C" className="af-cligne" />
              <line x1={x} y1="92" x2={x} y2="78" stroke="#7fa6ea" strokeWidth="3" />
              <circle cx={x} cy="74" r="5" fill="#7fa6ea" />
            </g>
          ))}
          <g className="af-pulse" style={{ transformOrigin: '200px 182px' }}>
            <rect x="168" y="166" width="64" height="32" rx="16" fill="#C9AB4C" />
            <rect x="192" y="174" width="16" height="16" rx="3" fill="#0a1426" />
          </g>
        </g>
      )
    case 'souverain':
      return (
        <g filter={lueur}>
          {[0, 1, 2].map((k) => (
            <g key={k}>
              <rect x="150" y={70 + k * 36} width="100" height="28" rx="6" fill="#0d1f3c" stroke="#7fa6ea" strokeWidth="3" />
              <circle cx="168" cy={84 + k * 36} r="4" fill="#C9AB4C" className="af-cligne" style={{ '--i': k }} />
              <line x1="184" y1={84 + k * 36} x2="236" y2={84 + k * 36} stroke="#7fa6ea" strokeOpacity=".5" strokeWidth="3" />
            </g>
          ))}
          <path d="M290 110 L330 110" stroke="#7fa6ea" strokeWidth="3" strokeDasharray="6 6" className="af-coupe" />
          <path d="M300 96 L320 124 M320 96 L300 124" stroke="#C9AB4C" strokeWidth="4" strokeLinecap="round" />
          <path d="M110 92 l18 -8 l18 8 v16 c0 14 -10 22 -18 26 c-8 -4 -18 -12 -18 -26 z" fill="none" stroke="#C9AB4C" strokeWidth="3" className="af-pulse" style={{ transformOrigin: '128px 110px' }} />
        </g>
      )
    case 'cible':
      return (
        <g filter={lueur}>
          {[60, 42, 24].map((r, k) => (
            <circle key={r} cx="200" cy="122" r={r} fill="none" stroke={k === 1 ? '#C9AB4C' : '#7fa6ea'} strokeWidth="4" />
          ))}
          <circle cx="200" cy="122" r="8" fill="#C9AB4C" />
          {[[-34, -70], [0, -80], [34, -70]].map(([dx, dy], k) => (
            <line key={k} x1={200 + dx * 3.4} y1={122 + dy * 1.4} x2={200 + dx * 0.25} y2={122 + dy * 0.12} stroke="#C9AB4C" strokeWidth="4" strokeLinecap="round" className="af-fleche" style={{ '--i': k }} />
          ))}
        </g>
      )
    case 'copilot':
      return (
        <g filter={lueur}>
          {[[96, 'W'], [176, 'X'], [256, '@']].map(([x, l], k) => (
            <g key={x} className="af-flotte" style={{ '--i': k }}>
              <rect x={x} y="80" width="64" height="80" rx="10" fill="#0d1f3c" stroke="#7fa6ea" strokeWidth="3" />
              <text x={x + 32} y="134" textAnchor="middle" className="af-lettre">{l}</text>
            </g>
          ))}
          <path d="M330 70 l6 16 l16 6 l-16 6 l-6 16 l-6 -16 l-16 -6 l16 -6 z" fill="#C9AB4C" className="af-pulse" style={{ transformOrigin: '330px 92px' }} />
        </g>
      )
    case 'voix':
      return (
        <g filter={lueur}>
          <rect x="74" y="78" width="36" height="62" rx="18" fill="#0d1f3c" stroke="#C9AB4C" strokeWidth="3" />
          <path d="M64 120 c0 26 56 26 56 0 M92 146 v18" stroke="#C9AB4C" strokeWidth="3" fill="none" />
          {Array.from({ length: 9 }, (_, k) => (
            <rect key={k} x={136 + k * 10} y="96" width="5" height="48" rx="2.5" fill="#7fa6ea" className="af-onde" style={{ '--i': k, transformOrigin: `${138 + k * 10}px 120px` }} />
          ))}
          <rect x="240" y="70" width="110" height="100" rx="10" fill="#0d1f3c" stroke="#7fa6ea" strokeWidth="3" />
          <rect x="240" y="70" width="110" height="16" rx="8" fill="#7fa6ea" fillOpacity=".35" />
          {[0, 1, 2].map((k) => (
            <rect key={k} x="254" y={98 + k * 22} width={k === 0 ? 82 : 60} height="12" rx="4" fill={k === 0 ? '#C9AB4C' : '#7fa6ea'} className="af-bloc" style={{ '--i': k }} />
          ))}
        </g>
      )
    case 'mail':
      return (
        <g filter={lueur}>
          <path d="M60 170 C140 40 260 40 340 110" stroke="#7fa6ea" strokeOpacity=".5" strokeWidth="2" strokeDasharray="5 7" fill="none" />
          {[0, 1, 2].map((k) => (
            <g key={k} className="af-envol" style={{ '--i': k }}>
              <rect x="0" y="0" width="54" height="36" rx="5" fill="#0d1f3c" stroke={k === 1 ? '#C9AB4C' : '#7fa6ea'} strokeWidth="3" />
              <path d="M2 3 L27 22 L52 3" stroke={k === 1 ? '#C9AB4C' : '#7fa6ea'} strokeWidth="3" fill="none" />
            </g>
          ))}
          {[30, 52, 74].map((h, k) => (
            <rect key={k} x={300 + k * 18} y={196 - h} width="12" height={h} rx="3" fill="#C9AB4C" className="af-barre" style={{ '--i': k, transformOrigin: `0 196px` }} />
          ))}
        </g>
      )
    case 'vente':
      return (
        <g filter={lueur}>
          {[40, 62, 84, 118].map((h, k) => (
            <rect key={k} x={110 + k * 34} y={190 - h} width="22" height={h} rx="4" fill={k === 3 ? '#C9AB4C' : '#7fa6ea'} className="af-barre" style={{ '--i': k, transformOrigin: `0 190px` }} />
          ))}
          <path d="M104 150 L160 124 L196 132 L262 74" stroke="#C9AB4C" strokeWidth="4" fill="none" strokeLinecap="round" className="af-trace" />
          <path d="M248 72 L264 72 L264 88" stroke="#C9AB4C" strokeWidth="4" fill="none" strokeLinecap="round" />
          <g className="af-flotte" style={{ '--i': 1 }}>
            <rect x="282" y="70" width="70" height="38" rx="12" fill="#0d1f3c" stroke="#7fa6ea" strokeWidth="3" />
            <path d="M298 108 l-6 12 l16 -12" fill="#0d1f3c" stroke="#7fa6ea" strokeWidth="3" />
            {[0, 1, 2].map((k) => <circle key={k} cx={304 + k * 13} cy="89" r="4" fill="#C9AB4C" className="af-cligne" style={{ '--i': k }} />)}
          </g>
        </g>
      )
    case 'equipe':
      return (
        <g filter={lueur}>
          {[[200, 74], [120, 140], [170, 168], [230, 168], [280, 140]].map(([x, y], k) =>
            k ? <line key={'l' + k} x1="200" y1="96" x2={x} y2={y - 18} stroke="#7fa6ea" strokeOpacity=".6" strokeWidth="2" className="af-flux" /> : null,
          )}
          {[[200, 74], [120, 140], [170, 168], [230, 168], [280, 140]].map(([x, y], k) => (
            <g key={k} className={k ? 'af-flotte' : 'af-pulse'} style={{ '--i': k, transformOrigin: `${x}px ${y}px` }}>
              <circle cx={x} cy={y - 8} r={k ? 9 : 12} fill={k ? '#7fa6ea' : '#C9AB4C'} />
              <path d={`M${x - (k ? 15 : 19)} ${y + (k ? 18 : 24)} q${k ? 15 : 19} ${k ? -26 : -32} ${k ? 30 : 38} 0`} fill={k ? '#7fa6ea' : '#C9AB4C'} />
            </g>
          ))}
        </g>
      )
    case 'gouv':
      return (
        <g filter={lueur}>
          <rect x="250" y="70" width="80" height="100" rx="8" fill="#0d1f3c" stroke="#7fa6ea" strokeWidth="3" />
          {[0, 1, 2, 3].map((k) => <rect key={k} x="264" y={90 + k * 18} width={k === 3 ? 30 : 52} height="6" rx="3" fill="#7fa6ea" fillOpacity=".7" className="af-bloc" style={{ '--i': k }} />)}
          <path d="M160 64 l40 -16 l40 16 v40 c0 34 -22 52 -40 60 c-18 -8 -40 -26 -40 -60 z" fill="#0d1f3c" stroke={neon} strokeWidth="4" className="af-pulse" style={{ transformOrigin: '200px 110px' }} />
          <rect x="186" y="104" width="28" height="22" rx="4" fill="#C9AB4C" />
          <path d="M192 104 v-8 a8 8 0 0 1 16 0 v8" stroke="#C9AB4C" strokeWidth="4" fill="none" />
          <circle cx="104" cy="120" r="30" fill="none" stroke="#7fa6ea" strokeWidth="3" />
          <line x1="104" y1="120" x2="104" y2="100" stroke="#C9AB4C" strokeWidth="3" strokeLinecap="round" className="af-tourne" style={{ transformOrigin: '104px 120px' }} />
          <text x="104" y="172" textAnchor="middle" className="af-legende">72 h</text>
        </g>
      )
    default: // ia
      return (
        <g filter={lueur}>
          {[[120, 80], [120, 160], [280, 80], [280, 160]].map(([x, y], k) => (
            <line key={k} x1="200" y1="120" x2={x} y2={y} stroke="#7fa6ea" strokeWidth="2" className="af-flux" />
          ))}
          {[[120, 80], [120, 160], [280, 80], [280, 160]].map(([x, y], k) => (
            <circle key={'n' + k} cx={x} cy={y} r="10" fill="#7fa6ea" className="af-pulse" style={{ '--i': k, transformOrigin: `${x}px ${y}px` }} />
          ))}
          <rect x="166" y="86" width="68" height="68" rx="14" fill="#0d1f3c" stroke="#C9AB4C" strokeWidth="4" />
          <text x="200" y="130" textAnchor="middle" className="af-lettre or">IA</text>
          {[0, 1].map((k) => (
            <g key={'b' + k} className="af-flotte" style={{ '--i': k }}>
              <rect x={k ? 300 : 40} y={k ? 168 : 48} width="62" height="26" rx="13" fill="#0d1f3c" stroke="#C9AB4C" strokeWidth="2" />
              {[0, 1, 2].map((p) => <circle key={p} cx={(k ? 316 : 56) + p * 15} cy={k ? 181 : 61} r="3.5" fill="#C9AB4C" />)}
            </g>
          ))}
        </g>
      )
  }
}

/** L'affiche d'une formation. `joue` force l'animation (bande-annonce) ; sinon elle joue au survol / focus de la carte. */
export function Affiche({ f, joue = false, className = '' }) {
  const id = f.ref.replace(/\W/g, '')
  return (
    <svg className={'affiche ' + (joue ? 'joue ' : '') + className} viewBox="0 0 400 240" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <Fond id={id} />
      <Scene theme={themeDe(f)} id={id} />
    </svg>
  )
}

/* ---------- Bande-annonce ---------- */
function lireSequences(texte) {
  const jours = []
  for (const brut of (texte || '').split('\n')) {
    const l = brut.trim()
    const j = l.match(/^═+\s*(.+?)\s*═+$/)
    const c = l.match(/^──\s*(.+?)\s*──$/)
    if (j) jours.push({ titre: j[1].replace(/^JOUR(NÉE)?\s*\d+\s*[—-]?\s*/i, ''), num: jours.length + 1, seq: [] })
    else if (c) {
      if (!jours.length) jours.push({ titre: '', num: 1, seq: [] })
      const titre = c[1].split(' · ').slice(-1)[0].split(' — ')[0]
      if (!/^(PAUSE|RÉVEIL|DÉJEUNER)/i.test(titre)) jours[jours.length - 1].seq.push(titre)
    }
  }
  return jours
}
const objectifsDe = (f) =>
  (Array.isArray(f.objectifs) ? f.objectifs : String(f.objectifs || '').split('\n').filter((l) => /^\d+\./.test(l.trim())).map((l) => l.replace(/^\s*\d+\.\s*/, '').replace(/\s*;$/, '')))
    .slice(0, 4)
const casse = (t) => (t === t.toUpperCase() ? t.charAt(0) + t.slice(1).toLowerCase() : t)

// Durée de chaque scène (ms). Une scène sans contenu est retirée et son temps redistribué : jamais d'écran vide.
const POIDS = { titre: 2600, objectifs: 3200, programme: 3200, pratique: 2400, action: 1600 }
function planifier(cles) {
  const total = cles.reduce((n, k) => n + POIDS[k], 0)
  let de = 0
  return cles.map((cle) => {
    const d = (POIDS[cle] / total) * DUREE
    const s = { cle, de, a: de + d }
    de += d
    return s
  })
}

export function BandeAnnonce({ f, onFermer, onProgramme }) {
  const reduit = useReducedMotion()
  const [t, setT] = useState(reduit ? DUREE : 0)
  const [pause, setPause] = useState(!!reduit)
  const boite = useRef(null)
  const jours = useMemo(() => lireSequences(f.programme), [f.programme])
  const objectifs = useMemo(() => objectifsDe(f), [f])
  const tf = f.tarifs
  const scenes = useMemo(
    () => planifier(['titre', objectifs.length && 'objectifs', jours.length && 'programme', 'pratique', 'action'].filter(Boolean)),
    [objectifs.length, jours.length],
  )

  // Horloge murale (indépendante de la cadence d'affichage) ; s'arrête en pause ou à la fin
  useEffect(() => {
    if (pause || t >= DUREE) return
    const depart = performance.now() - t
    let id = requestAnimationFrame(function pas() {
      const v = Math.min(DUREE, performance.now() - depart)
      setT(v)
      if (v < DUREE) id = requestAnimationFrame(pas)
    })
    return () => cancelAnimationFrame(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pause, t >= DUREE])

  // Clavier : Échap ferme, Espace met en pause ; focus piégé dans la boîte
  useEffect(() => {
    const avant = document.activeElement
    boite.current?.focus()
    document.body.style.overflow = 'hidden'
    window.__lenis?.stop()
    const touche = (e) => {
      if (e.key === 'Escape') onFermer()
      if (e.key === ' ' && e.target === boite.current) (e.preventDefault(), setPause((p) => !p))
      if (e.key === 'Tab') {
        const el = [...boite.current.querySelectorAll('button')]
        if (!el.length) return
        const [a, z] = [el[0], el[el.length - 1]]
        if (e.shiftKey && document.activeElement === a) (e.preventDefault(), z.focus())
        else if (!e.shiftKey && document.activeElement === z) (e.preventDefault(), a.focus())
      }
    }
    document.addEventListener('keydown', touche)
    return () => {
      document.removeEventListener('keydown', touche)
      document.body.style.overflow = ''
      window.__lenis?.start()
      avant?.focus?.()
    }
  }, [onFermer])

  const scene = reduit ? null : scenes.find((s) => t >= s.de && t < s.a)?.cle || 'action'
  const vu = (cle) => reduit || scene === cle
  const entree = { initial: { opacity: 0, y: 28 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0, y: -18 }, transition: { duration: 0.6, ease: EASE } }

  return (
    <motion.div className="ba-fond" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.div
        ref={boite}
        className={'ba' + (reduit ? ' ba-statique' : '')}
        role="dialog"
        aria-modal="true"
        aria-labelledby="ba-titre"
        aria-describedby="ba-aide"
        tabIndex={-1}
        layoutId={'affiche-' + f.ref}
        transition={{ duration: 0.75, ease: EASE }}
        data-lenis-prevent
      >
        <motion.div className="ba-image" initial={{ scale: 1 }} animate={{ scale: reduit ? 1 : 1.08 }} transition={{ duration: DUREE / 1000, ease: 'linear' }}>
          <Affiche f={f} joue={!pause} />
        </motion.div>
        <div className="ba-voile" aria-hidden="true" />
        <p id="ba-aide" className="sr-only">
          Présentation animée de la formation. Espace : pause ou lecture. Échap : fermer.
        </p>

        <div className="ba-scene" aria-live="polite">
          <AnimatePresence mode="wait">
            {vu('titre') && (
              <motion.header key="titre" className="ba-bloc ba-titre" {...entree}>
                <p className="ba-sur">{f.cat === 'gouv' ? 'Gouvernance' : f.cat === 'vente' ? 'Vente & management' : f.cat === 'auto' ? 'Automatisation' : 'Intelligence artificielle'}</p>
                <h2 id="ba-titre">{f.nom}</h2>
                {f.sousTitre && <p className="ba-sous">{f.sousTitre}</p>}
              </motion.header>
            )}
            {vu('objectifs') && objectifs.length > 0 && (
              <motion.section key="obj" className="ba-bloc" {...entree} aria-label="Ce que vous saurez faire">
                <h3>Vous saurez</h3>
                <ul className="ba-liste">
                  {objectifs.map((o, k) => (
                    <motion.li key={o} initial={{ opacity: 0, x: -24 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: reduit ? 0 : 0.25 + k * 0.45, duration: 0.5, ease: EASE }}>
                      {o}
                    </motion.li>
                  ))}
                </ul>
              </motion.section>
            )}
            {vu('programme') && jours.length > 0 && (
              <motion.section key="prog" className="ba-bloc" {...entree} aria-label="Le programme">
                <h3>Le programme</h3>
                {jours.length === 1 ? (
                  <ol className="ba-jours">
                    {jours[0].seq.slice(0, 4).map((q, k) => (
                      <motion.li key={q} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: reduit ? 0 : 0.2 + k * 0.4, duration: 0.5, ease: EASE }}>
                        <span className="ba-jour">Séquence {k + 1}</span>
                        <strong>{casse(q)}</strong>
                      </motion.li>
                    ))}
                  </ol>
                ) : (
                  <ol className="ba-jours">
                    {jours.slice(0, 3).map((j, k) => (
                      <motion.li key={j.num} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: reduit ? 0 : 0.2 + k * 0.5, duration: 0.5, ease: EASE }}>
                        <span className="ba-jour">Jour {j.num}</span>
                        <strong>{casse(j.titre || j.seq[0] || '')}</strong>
                        {j.seq.length > 0 && <small>{j.seq.slice(j.titre ? 0 : 1, 3).map(casse).join(' · ')}</small>}
                      </motion.li>
                    ))}
                  </ol>
                )}
              </motion.section>
            )}
            {vu('pratique') && (
              <motion.section key="prat" className="ba-bloc" {...entree} aria-label="En pratique">
                <h3>En pratique</h3>
                <dl className="ba-chiffres">
                  <div><dt>Durée</dt><dd>{f.jours} j · {f.heures} h</dd></div>
                  {f.effectif && <div><dt>Groupe</dt><dd>{f.effectif}</dd></div>}
                  {tf?.interJour && <div><dt>Inter</dt><dd>{euros(tf.interJour)} <small>/ jour / stagiaire</small></dd></div>}
                  <div><dt>Intra</dt><dd>{tf?.intraJour ? <>{euros(tf.intraJour)} <small>/ jour / groupe</small></> : 'Sur devis'}</dd></div>
                </dl>
              </motion.section>
            )}
            {vu('action') && (
              <motion.div key="act" className="ba-bloc ba-action" {...entree}>
                <button className="btn btn-or" onClick={onProgramme}>
                  Voir le programme détaillé <ArrowRight size={20} aria-hidden="true" />
                </button>
                <a className="btn btn-contour" href="#contact" onClick={onFermer}>Demander un devis</a>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <div className="ba-commandes">
          {!reduit && (
            <button className="ba-rond" onClick={() => (t >= DUREE ? (setT(0), setPause(false)) : setPause((p) => !p))} aria-label={t >= DUREE ? 'Revoir' : pause ? 'Lecture' : 'Pause'}>
              {pause || t >= DUREE ? <Play size={20} aria-hidden="true" /> : <Pause size={20} aria-hidden="true" />}
            </button>
          )}
          {!reduit && (
            <div className="ba-progres" role="progressbar" aria-label="Avancement de la présentation" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((t / DUREE) * 100)}>
              <span style={{ transform: `scaleX(${t / DUREE})` }} />
            </div>
          )}
          <button className="ba-rond" onClick={onProgramme} aria-label="Passer : voir le programme détaillé">
            <SkipForward size={20} aria-hidden="true" />
          </button>
          <button className="ba-rond" onClick={onFermer} aria-label="Fermer la présentation">
            <X size={20} aria-hidden="true" />
          </button>
        </div>
      </motion.div>
    </motion.div>
  )
}
