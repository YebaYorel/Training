// « La parole à nos stagiaires » : indicateurs de résultats choisis dans les Réglages du Pilotage
// (Qualiopi, indicateur 2) et avis consentis qui défilent à l'horizontale.
// Données : resultats.json, écrit au build par site/scripts/pilotage-sync.mjs. Aucune requête du visiteur.
// Rien n'est inventé : sans données réelles, la section ne s'affiche pas.
// Accessibilité (RGAA 13.8 / WCAG 2.2.2) : défilement en pause au survol, au focus et sur bouton ;
// mouvement réduit → liste fixe parcourable au clavier ; le doublon servant à la boucle est masqué aux lecteurs d'écran.
import { useState } from 'react'
import { Pause, Play, Quote } from 'lucide-react'
import { Reveal, TitreAnime } from './anim.jsx'
import RESULTATS from './resultats.json'

const LIBELLES = {
  satisfaction: ['Satisfaction', 'des stagiaires satisfaits en fin de formation', '%'],
  recommandation: ['Recommandation', 'recommanderaient la formation', '%'],
  objectifsAtteints: ['Objectifs', 'estiment avoir atteint les objectifs', '%'],
  reussite: ['Acquis', 'de bonnes réponses aux évaluations finales', '%'],
  miseEnPratique: ['Mise en pratique', 'appliquent ce qu’ils ont appris, 30 jours après', '%'],
  stagiaires: ['Stagiaires', 'formés et accompagnés', ''],
}

function Avis({ t }) {
  return (
    <figure className="avis-carte">
      <Quote className="avis-guillemet" size={28} aria-hidden="true" />
      <blockquote>{t.texte}</blockquote>
      <figcaption>
        <strong>{t.auteur}</strong>
        {t.formation && <span>{t.formation}</span>}
      </figcaption>
    </figure>
  )
}

export default function AvisStagiaires({ donnees = RESULTATS }) {
  const [pause, setPause] = useState(false)
  const indicateurs = Object.entries(donnees.indicateurs || {}).filter(([k]) => LIBELLES[k])
  const avis = donnees.temoignages || []
  if (!indicateurs.length && !avis.length) return null
  // Bande assez longue pour boucler sans trou, même avec 2 ou 3 avis
  const bande = avis.length ? Array.from({ length: Math.max(1, Math.ceil(6 / avis.length)) }, () => avis).flat() : []
  const duree = Math.max(30, bande.length * 7)
  return (
    <section id="avis" className="sombre avis" aria-labelledby="titre-avis">
      <div className="conteneur">
        <Reveal>
          <p className="surtitre">Ils en parlent mieux que nous</p>
        </Reveal>
        <TitreAnime id="titre-avis" texte="La parole à nos stagiaires." accent={[3]} />
        {indicateurs.length > 0 && (
          <Reveal delay={0.1}>
            <ul className="avis-chiffres">
              {indicateurs.map(([k, v]) => (
                <li key={k}>
                  <span className="avis-titre">{LIBELLES[k][0]}</span>
                  <strong>
                    {v.valeur.toLocaleString('fr-FR')}
                    {LIBELLES[k][2] && <small>{LIBELLES[k][2]}</small>}
                  </strong>
                  <span>{LIBELLES[k][1]}</span>
                  {v.repondants && <span className="avis-base">sur {v.repondants.toLocaleString('fr-FR')} réponse{v.repondants > 1 ? 's' : ''}</span>}
                </li>
              ))}
            </ul>
            {donnees.maj && (
              <p className="avis-note">
                Chiffres calculés sur les réponses réelles de nos stagiaires, mis à jour le {new Date(donnees.maj).toLocaleDateString('fr-FR')}.
              </p>
            )}
          </Reveal>
        )}
      </div>
      {avis.length > 0 && (
        <div className={'avis-defile' + (pause ? ' en-pause' : '')}>
          <div className="conteneur avis-commande">
            <button type="button" onClick={() => setPause(!pause)} aria-pressed={pause}>
              {pause ? <Play size={16} aria-hidden="true" /> : <Pause size={16} aria-hidden="true" />}
              {pause ? 'Reprendre le défilement' : 'Mettre en pause'}
            </button>
          </div>
          <div className="avis-piste" style={{ '--duree': `${duree}s` }}>
            <ul className="avis-bande" aria-label="Avis de stagiaires">
              {bande.map((t, i) => (
                <li key={t.id + '-' + i} aria-hidden={i >= avis.length || undefined}>
                  <Avis t={t} />
                </li>
              ))}
            </ul>
            <ul className="avis-bande" aria-hidden="true">
              {bande.map((t, i) => (
                <li key={'b-' + t.id + '-' + i}>
                  <Avis t={t} />
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </section>
  )
}
