// Éléments partagés du jeu-quiz YEBA : avatars, compte à rebours, chrono, podium.
// Style « jeu pour adultes » : fonds sombres, néons bleu et or, typographie nette, aucun personnage enfantin.
import { useEffect, useRef, useState } from 'react'
import {
  Anchor, Atom, Bird, Brain, ChessKnight, Compass, Cpu, Crown, Feather, Fish, Flame, Gem, Globe, Infinity as Infini, Key, Lightbulb,
  Moon, Mountain, Orbit, Rocket, Sailboat, Shield, Star, Sun, Target, Telescope, TreePalm, Turtle, Waves, Zap, Volume2, VolumeX,
} from 'lucide-react'
import { applaudir, bip, confettis, estMuet, fanfare, reglerMuet, animationsReduites } from './effets.js'
import './jeu.css'

// 30 avatars : emblèmes sobres, dont plusieurs clins d'œil à La Réunion (piton, vague, paille-en-queue, palmier, tortue).
export const AVATARS = [
  ['Fusée', Rocket], ['Flamme', Flame], ['Éclair', Zap], ['Couronne', Crown], ['Ancre', Anchor], ['Boussole', Compass],
  ['Piton', Mountain], ['Vague', Waves], ['Soleil', Sun], ['Lune', Moon], ['Étoile', Star], ['Gemme', Gem],
  ['Bouclier', Shield], ['Cible', Target], ['Plume', Feather], ['Palmier', TreePalm], ['Poisson', Fish], ['Paille-en-queue', Bird],
  ['Voilier', Sailboat], ['Télescope', Telescope], ['Atome', Atom], ['Cerveau', Brain], ['Puce', Cpu], ['Globe', Globe],
  ['Clé', Key], ['Idée', Lightbulb], ['Tortue', Turtle], ['Infini', Infini], ['Orbite', Orbit], ['Cavalier', ChessKnight],
]
const TEINTES = ['t-or', 't-bleu', 't-neon', 't-blanc', 't-nuit']

export function Avatar({ n, taille = 56, titre = true }) {
  if (n === null || n === undefined) return <span className="avatar vide" style={{ width: taille, height: taille }} aria-label="Avatar pas encore choisi">?</span>
  const [nom, Icone] = AVATARS[n] || AVATARS[0]
  return (
    <span className={'avatar ' + TEINTES[n % TEINTES.length]} style={{ width: taille, height: taille }} role="img" aria-label={titre ? 'Avatar ' + nom : undefined} aria-hidden={titre ? undefined : true}>
      <Icone size={Math.round(taille * 0.55)} strokeWidth={1.8} aria-hidden />
    </span>
  )
}
export const nomAvatar = (n) => AVATARS[n]?.[0] || ''

/** Horloge synchronisée sur le serveur (décalage mesuré à chaque message). */
export function useHorloge(maintenantServeur, pas = 200) {
  const decalage = useRef(0)
  if (maintenantServeur) decalage.current = maintenantServeur - Date.now()
  const [t, setT] = useState(Date.now() + decalage.current)
  useEffect(() => {
    const i = setInterval(() => setT(Date.now() + decalage.current), pas)
    return () => clearInterval(i)
  }, [pas])
  return t
}

export const mmss = (ms) => {
  const s = Math.max(0, Math.ceil(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** 5, 4, 3, 2, 1, LET'S GO — calé sur l'heure de lancement donnée par le serveur. */
export function CompteARebours({ compteA, maintenant, sons = false }) {
  const t = useHorloge(maintenant, 100)
  const ecoule = t - compteA
  const n = 5 - Math.floor(ecoule / 1000)
  const texte = n >= 1 ? String(n) : 'LET’S GO'
  const dernier = useRef(null)
  useEffect(() => {
    if (!sons || dernier.current === texte) return
    dernier.current = texte
    if (n >= 1) bip(n === 1 ? 880 : 660)
    else bip(1175, 0.45, 0.2)
  }, [texte, n, sons])
  return (
    <div className="compte" role="timer" aria-live="assertive">
      <span key={texte} className={'compte-chiffre' + (n < 1 ? ' go' : '')}>{texte}</span>
    </div>
  )
}

/** Chrono d'une question : barre qui se vide et secondes restantes. */
export function Chrono({ ouverteA, duree, maintenant, grand = false }) {
  const t = useHorloge(maintenant, 100)
  const reste = Math.max(0, ouverteA + duree * 1000 - t)
  const part = reste / (duree * 1000)
  return (
    <div className={'chrono' + (grand ? ' grand' : '') + (reste < 5000 ? ' urgent' : '')} role="timer" aria-label={`${Math.ceil(reste / 1000)} secondes restantes`}>
      <div className="chrono-barre"><div style={{ transform: `scaleX(${part})` }} /></div>
      <strong>{Math.ceil(reste / 1000)}</strong>
    </div>
  )
}

export const MODES_JEU = [
  ['simple', 'Simple', 'De 500 à 1 000 points par bonne réponse, selon la rapidité.'],
  ['bonus', 'Bonus', 'Primes de série (+100 par bonne réponse d’affilée, jusqu’à +500) et +200 pour une réponse éclair.'],
  ['mortsubite', 'Mort subite', 'Points doublés, grosses primes de série. Une mauvaise réponse coûte 250 points.'],
]

export function BoutonSon() {
  const [muet, setMuet] = useState(estMuet())
  return (
    <button type="button" className="bouton secondaire petit" aria-pressed={!muet} onClick={() => { reglerMuet(!muet); setMuet(!muet) }}>
      {muet ? <VolumeX size={16} /> : <Volume2 size={16} />} {muet ? 'Son coupé' : 'Son activé'}
    </button>
  )
}

/** Podium projeté : 3e, puis 2e, puis 1er (applaudissements à chaque fois, confettis pour le 1er). */
export function Podium({ classement, onTermine }) {
  const top = classement.slice(0, 3)
  const [vus, setVus] = useState(0) // nombre de marches révélées, du 3e vers le 1er
  useEffect(() => {
    const ordre = top.length // révèle d'abord la dernière place du podium
    const pause = animationsReduites() ? 600 : 2600
    const minuteurs = []
    for (let k = 1; k <= ordre; k++) {
      minuteurs.push(setTimeout(() => {
        setVus(k)
        const rang = ordre - k + 1
        if (rang === 1) { applaudir(4, 1.6); fanfare(); confettis(7000) } else applaudir(2.6, 1)
        if (k === ordre) setTimeout(() => onTermine?.(), 2500)
      }, 900 + (k - 1) * pause))
    }
    return () => minuteurs.forEach(clearTimeout)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const marche = (c, place) => {
    const visible = c && vus >= top.length - c.rang + 1
    return (
      <div className={`marche m${place}` + (visible ? ' vue' : '')} aria-hidden={!visible}>
        {visible && (
          <>
            <Avatar n={c.avatar} taille={place === 1 ? 110 : 84} />
            <strong className="podium-nom">{c.pseudo}</strong>
            <span className="podium-score">{c.score.toLocaleString('fr-FR')} pts</span>
          </>
        )}
        <div className="socle"><span>{place}</span></div>
      </div>
    )
  }
  return (
    <div className="podium" aria-live="polite">
      <p className="sr-seul">{vus ? `${top[top.length - vus]?.rang}e place : ${top[top.length - vus]?.pseudo}` : ''}</p>
      {marche(top[1], 2)}
      {marche(top[0], 1)}
      {marche(top[2], 3)}
    </div>
  )
}
