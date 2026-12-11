import { useEffect, useRef, useState } from 'react'
import { Volume2, Square, AArrowUp, AArrowDown, Contrast } from 'lucide-react'
import { lecturePossible, lireTexte, texteDeLaPage, voixPretes } from './lecture.js'

/* Préférences d'affichage : gardées sur l'appareil (localStorage), jamais envoyées au serveur.
   Préférence demandée par la personne elle-même : pas de consentement requis (CNIL, lignes directrices cookies, art. 82 loi I&L). */
const CLE = 'pilotage-affichage'
const TAILLES = ['normal', 'grand', 'tres-grand', 'enorme']

export function lirePreferences() {
  try {
    return { taille: 'normal', contraste: false, vitesse: 1, ...JSON.parse(localStorage.getItem(CLE) || '{}') }
  } catch {
    return { taille: 'normal', contraste: false, vitesse: 1 }
  }
}
export function appliquerPreferences(p) {
  const h = document.documentElement
  h.dataset.taille = TAILLES.includes(p.taille) ? p.taille : 'normal'
  if (p.contraste) h.dataset.contraste = 'fort'
  else delete h.dataset.contraste
}

/** Bouton « Écouter » : lit un texte donné, un texte chargé à la demande, ou le contenu d'un élément. */
export function Ecouter({ texte, charger, cible, libelle = 'Écouter', petit = true, className = '' }) {
  const [etat, setEtat] = useState('pret') // pret | charge | lit
  const [msg, setMsg] = useState('')
  const arret = useRef(() => {})
  useEffect(() => () => arret.current(), [])
  if (!lecturePossible()) return null
  const basculer = async () => {
    if (etat === 'lit') {
      arret.current()
      return setEtat('pret')
    }
    setMsg('')
    setEtat('charge')
    try {
      await voixPretes()
      const t = texte ?? (charger ? await charger() : texteDeLaPage(cible?.current || document.getElementById('contenu')))
      setEtat('lit')
      arret.current = lireTexte(t, { vitesse: lirePreferences().vitesse, surFin: () => setEtat('pret'), surErreur: (e) => (setMsg(e), setEtat('pret')) })
    } catch (e) {
      setMsg(e.message || 'Lecture impossible.')
      setEtat('pret')
    }
  }
  return (
    <>
      <button type="button" className={`bouton secondaire ${petit ? 'petit' : ''} ${className}`} aria-pressed={etat === 'lit'} onClick={basculer} disabled={etat === 'charge'}>
        {etat === 'lit' ? <Square size={16} aria-hidden /> : <Volume2 size={16} aria-hidden />} {etat === 'lit' ? 'Arrêter la lecture' : libelle}
      </button>
      {msg && <span role="alert" className="etiquette orange" style={{ whiteSpace: 'normal' }}>{msg}</span>}
    </>
  )
}

/** Barre d'accessibilité affichée en haut de chaque écran du Pilotage. */
export function BarreAccessibilite() {
  const [p, setP] = useState(lirePreferences)
  useEffect(() => {
    appliquerPreferences(p)
    try {
      localStorage.setItem(CLE, JSON.stringify(p))
    } catch {
      /* navigation privée : préférence non mémorisée */
    }
  }, [p])
  const i = TAILLES.indexOf(p.taille)
  return (
    <div className="barre-acces" role="toolbar" aria-label="Affichage et lecture à voix haute">
      <button type="button" className="bouton discret petit" onClick={() => setP({ ...p, taille: TAILLES[Math.max(0, i - 1)] })} disabled={i <= 0} title="Réduire la taille du texte"><AArrowDown aria-hidden /> <span className="libelle-court" aria-hidden>A−</span><span className="visuellement-cache">Réduire la taille du texte</span></button>
      <span className="taille-actuelle" aria-live="polite">Texte : {['normal', 'grand', 'très grand', 'énorme'][i]}</span>
      <button type="button" className="bouton discret petit" onClick={() => setP({ ...p, taille: TAILLES[Math.min(TAILLES.length - 1, i + 1)] })} disabled={i >= TAILLES.length - 1} title="Agrandir le texte"><AArrowUp aria-hidden /> <span className="libelle-court" aria-hidden>A+</span><span className="visuellement-cache">Agrandir le texte</span></button>
      <button type="button" className="bouton discret petit" aria-pressed={p.contraste} onClick={() => setP({ ...p, contraste: !p.contraste })}><Contrast aria-hidden /> Contraste fort</button>
      <label className="vitesse">
        <span>Vitesse de lecture</span>
        <select value={p.vitesse} onChange={(e) => setP({ ...p, vitesse: Number(e.target.value) })}>
          <option value={0.8}>lente</option><option value={1}>normale</option><option value={1.2}>rapide</option>
        </select>
      </label>
      <Ecouter libelle="Écouter la page" />
    </div>
  )
}
