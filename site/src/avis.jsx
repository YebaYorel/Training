// Avis de stagiaires et de clients — honnêtes, vérifiés, jamais inventés.
// Tant qu'aucun avis n'est publié, la section l'annonce clairement au lieu d'afficher de fausses étoiles.
// Obligations : Code de la consommation, art. L111-7-2 (informer sur le contrôle des avis, dater, motiver un rejet,
// permettre un signalement) et L121-4, 27° et 28° (faux avis ou avis non vérifiés = pratique commerciale trompeuse).
// RGPD : prénom + initiale publiés seulement avec l'accord écrit de la personne (art. 6.1.a).
// Pas de note agrégée dans les données structurées : Google ignore les avis auto-publiés sur son propre site.
import { MessageSquareQuote, ShieldCheck, Star, PenLine } from 'lucide-react'
import { ENTREPRISE } from './data.js'
import { Reveal, TitreAnime } from './anim.jsx'
import DONNEES from './avis.json'

const AVIS = (DONNEES.avis ?? []).filter((a) => a && a.texte && a.prenom && a.formation && a.dateAvis)
const date = (iso) => new Date(iso + 'T12:00:00').toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })

const lienAvis =
  `mailto:${ENTREPRISE.email}?subject=${encodeURIComponent('Mon avis sur ma formation')}` +
  `&body=${encodeURIComponent(
    'Formation suivie :\nDate (mois et année) :\nVotre avis (ce qui vous a servi, ce qui manquait) :\nNote sur 5 (facultatif) :\n\n' +
      'J’accepte que mon avis soit publié sur le site avec mon prénom et l’initiale de mon nom : OUI / NON\n' +
      'Nom de mon entreprise affiché : OUI / NON',
  )}`

function Etoiles({ note }) {
  if (!note) return null
  return (
    <p className="avis-note" aria-label={`Note : ${note} sur 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} size={20} aria-hidden="true" fill={i <= note ? 'currentColor' : 'none'} />
      ))}
    </p>
  )
}

export default function Avis() {
  return (
    <section id="avis" className="bloc clair" aria-labelledby="titre-avis" style={{ paddingTop: 40 }}>
      <div className="conteneur">
        <Reveal>
          <p className="surtitre">Avis</p>
        </Reveal>
        <TitreAnime id="titre-avis" texte={AVIS.length ? 'Ce qu’en disent les personnes formées.' : 'Les premiers avis arrivent.'} />

        {AVIS.length === 0 ? (
          <div className="avis-grille">
            <Reveal className="avis-carte avis-attente">
              <MessageSquareQuote size={40} aria-hidden="true" />
              <h3>Aucun avis publié pour l’instant</h3>
              <p>
                Nous préférons une page vide à de faux avis. Les retours des stagiaires et des entreprises de nos prochaines
                sessions seront publiés ici, tels quels, y compris les critiques.
              </p>
              <a className="btn btn-bleu" href={lienAvis}>
                <PenLine size={18} aria-hidden="true" /> Vous avez été formé par nous ? Donnez votre avis
              </a>
            </Reveal>
            <ControleAvis />
          </div>
        ) : (
          <>
            <p className="avis-compte">
              {AVIS.length} avis vérifié{AVIS.length > 1 ? 's' : ''}, du plus récent au plus ancien.
            </p>
            <ul className="avis-liste" role="list">
              {[...AVIS]
                .sort((a, b) => b.dateAvis.localeCompare(a.dateAvis))
                .map((a, k) => (
                  <Reveal as="li" key={a.prenom + a.dateAvis + k} delay={Math.min(k, 4) * 0.08} className="avis-carte">
                    <Etoiles note={a.note} />
                    <blockquote>
                      <p>« {a.texte} »</p>
                    </blockquote>
                    <p className="avis-auteur">
                      <strong>
                        {a.prenom} {a.initiale ? a.initiale + '.' : ''}
                      </strong>
                      {a.entreprise ? `, ${a.entreprise}` : ''}
                    </p>
                    <p className="avis-meta">
                      {a.formation}
                      {a.dateFormation ? ` · formé(e) en ${date(a.dateFormation)}` : ''} · avis du {new Date(a.dateAvis + 'T12:00:00').toLocaleDateString('fr-FR')}
                    </p>
                    {a.reponse && (
                      <p className="avis-reponse">
                        <strong>Réponse de YEBA FORMATIONS :</strong> {a.reponse}
                      </p>
                    )}
                  </Reveal>
                ))}
            </ul>
            <div className="avis-grille" style={{ marginTop: 24 }}>
              <Reveal className="avis-carte avis-attente">
                <h3>Vous avez suivi une formation avec nous ?</h3>
                <a className="btn btn-bleu" href={lienAvis}>
                  <PenLine size={18} aria-hidden="true" /> Donner mon avis
                </a>
              </Reveal>
              <ControleAvis />
            </div>
          </>
        )}
      </div>
    </section>
  )
}

/** Information loyale sur le contrôle des avis (Code de la consommation, art. L111-7-2). */
function ControleAvis() {
  return (
    <Reveal className="avis-carte" delay={0.1}>
      <ShieldCheck size={40} aria-hidden="true" />
      <h3>Comment nos avis sont contrôlés</h3>
      <ul className="avis-regles">
        <li>Seules les personnes inscrites sur une feuille d’émargement peuvent déposer un avis.</li>
        <li>Chaque avis est daté ; il n’est jamais modifié, payé ou trié selon sa note.</li>
        <li>Publication avec le prénom et l’initiale du nom, seulement avec votre accord écrit.</li>
        <li>Un avis refusé (injure, données d’autrui, hors sujet) l’est avec le motif, communiqué à son auteur.</li>
        <li>
          Un doute sur un avis ? Signalez-le gratuitement à <a href={`mailto:${ENTREPRISE.email}`}>{ENTREPRISE.email}</a>.
        </li>
      </ul>
    </Reveal>
  )
}
