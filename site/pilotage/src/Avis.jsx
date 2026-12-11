import { useState } from 'react'
import { MessageSquareQuote, Plus, Trash2, Eye, EyeOff, ExternalLink } from 'lucide-react'
import { api, dateFr } from './api.js'
import { Chargement, Erreur, useAction, useCharger, Champ, Loi } from './ui.jsx'
import { SITE_URL } from './marque.js'

const SOURCES = { oral: 'À l’oral', courriel: 'Par courriel', google: 'Avis Google', courrier: 'Par courrier', questionnaire: 'Questionnaire', autre: 'Autre' }
const MODES = { ecrit: 'Accord écrit signé', courriel: 'Accord par courriel', formulaire: 'Case cochée dans un formulaire' }
const VIDE = { texte: '', auteur: '', formation: '', formationLibre: '', source: 'oral', note: '', accord: false, date: '', mode: 'courriel', preuve: '', publie: true }

// « Marie Payet » → « Marie P. » : exactement ce que le site affichera
const signature = (nom) => {
  const [p, ...r] = String(nom || '').trim().split(/\s+/)
  return p ? `${p}${r.length ? ' ' + r[r.length - 1][0].toUpperCase() + '.' : ''}` : ''
}

/** Avis ajoutés à la main → affichés sur le site (section « La parole à nos stagiaires ») au prochain « npm run publier ». */
export default function Avis() {
  const d = useCharger(() => api.avis())
  const [agir, occupe] = useAction()
  const [v, setV] = useState(VIDE)
  const [ouvert, setOuvert] = useState(false)
  if (d.charge && !d.donnees) return <Chargement />
  if (d.erreur) return <Erreur texte={d.erreur} />
  const { avis, formations } = d.donnees
  const nomFormation = (a) => formations.find((f) => f.id === a.formation)?.intitule || a.formationLibre || ''
  const maj = (k) => (e) => setV({ ...v, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })
  const envoyer = async (e) => {
    e.preventDefault()
    const corps = {
      texte: v.texte, auteur: v.auteur, formation: v.formation || null, formationLibre: v.formationLibre, source: v.source, note: v.note,
      consentement: v.accord ? { date: v.date, mode: v.mode, preuve: v.preuve } : null,
      publie: v.accord && v.publie,
    }
    if (await agir(() => api.ajouterAvis(corps), v.accord && v.publie ? 'Avis enregistré : il sera sur le site à la prochaine publication.' : 'Avis enregistré (non publié).')) {
      setV(VIDE)
      setOuvert(false)
      d.recharger()
    }
  }
  const publies = avis.filter((a) => a.publie).length
  return (
    <>
      <div className="entete">
        <div>
          <h1>Avis clients</h1>
          <div className="filet-or" />
          <p>Les avis reçus à l’oral, par courriel ou sur Google, ajoutés ici puis affichés sur votre site.</p>
        </div>
        <div className="boutons">
          <a className="bouton secondaire" href={SITE_URL + '/#avis'} target="_blank" rel="noopener noreferrer"><ExternalLink aria-hidden /> Voir sur le site</a>
          <button className="bouton" onClick={() => setOuvert(!ouvert)} aria-expanded={ouvert}><Plus aria-hidden /> Ajouter un avis</button>
        </div>
      </div>

      <p className="alerte vert" style={{ marginBottom: 16 }}>
        <strong>{publies}</strong>&nbsp;avis affiché{publies > 1 ? 's' : ''} sur le site sur {avis.length}. Les avis des questionnaires de fin de formation s’y ajoutent seuls. <Loi>RGPD art. 6.1.a et 7</Loi>
      </p>

      {ouvert && (
        <form className="carte" onSubmit={envoyer} style={{ marginBottom: 18 }}>
          <h2 style={{ marginTop: 0 }}>Nouvel avis</h2>
          <Champ id="av-texte" label="Ce que la personne a dit" aide="400 caractères au plus. Recopiez ses mots, sans les embellir.">
            <textarea id="av-texte" rows={4} maxLength={400} minLength={12} required value={v.texte} onChange={maj('texte')} />
          </Champ>
          <div className="grille" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))' }}>
            <Champ id="av-auteur" label="Prénom et nom" aide={v.auteur ? `Sur le site : « ${signature(v.auteur)} »` : 'Seuls le prénom et l’initiale du nom seront publiés.'}>
              <input id="av-auteur" required maxLength={60} value={v.auteur} onChange={maj('auteur')} autoComplete="off" />
            </Champ>
            <Champ id="av-formation" label="Formation suivie">
              <select id="av-formation" value={v.formation} onChange={maj('formation')}>
                <option value="">Autre (à préciser)</option>
                {formations.map((f) => <option key={f.id} value={f.id}>{f.intitule}</option>)}
              </select>
            </Champ>
            {!v.formation && (
              <Champ id="av-libre" label="Formation ou prestation">
                <input id="av-libre" maxLength={120} value={v.formationLibre} onChange={maj('formationLibre')} placeholder="Ex. : Audit RGPD" />
              </Champ>
            )}
            <Champ id="av-source" label="Reçu">
              <select id="av-source" value={v.source} onChange={maj('source')}>
                {Object.entries(SOURCES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
            </Champ>
            <Champ id="av-note" label="Note sur 5 (facultatif)">
              <select id="av-note" value={v.note} onChange={maj('note')}>
                <option value="">Aucune</option>
                {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} / 5</option>)}
              </select>
            </Champ>
          </div>

          <fieldset className="carte" style={{ marginTop: 14, background: 'var(--or-pale)' }}>
            <legend style={{ fontWeight: 700 }}>Accord de la personne pour publier</legend>
            <label className="case"><input type="checkbox" checked={v.accord} onChange={maj('accord')} /> J’ai son accord écrit pour afficher cet avis sur le site</label>
            {v.accord && (
              <div className="grille" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', marginTop: 10 }}>
                <Champ id="av-date" label="Date de l’accord"><input id="av-date" type="date" required value={v.date} onChange={maj('date')} /></Champ>
                <Champ id="av-mode" label="Forme de l’accord">
                  <select id="av-mode" value={v.mode} onChange={maj('mode')}>{Object.entries(MODES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
                </Champ>
                <Champ id="av-preuve" label="Où est la preuve ?" aide="Ex. : courriel du 10/12 classé dans « Avis ».">
                  <input id="av-preuve" maxLength={200} value={v.preuve} onChange={maj('preuve')} />
                </Champ>
              </div>
            )}
            {v.accord && <label className="case" style={{ marginTop: 10 }}><input type="checkbox" checked={v.publie} onChange={maj('publie')} /> Afficher sur le site dès maintenant</label>}
            {!v.accord && <p style={{ margin: '8px 0 0' }}>Sans accord écrit, l’avis est gardé ici mais n’apparaît jamais sur le site.</p>}
          </fieldset>
          <div className="boutons" style={{ marginTop: 14 }}>
            <button className="bouton" disabled={occupe}>Enregistrer l’avis</button>
            <button type="button" className="bouton secondaire" onClick={() => (setV(VIDE), setOuvert(false))}>Annuler</button>
          </div>
        </form>
      )}

      {avis.length === 0 ? (
        <p className="vide">Aucun avis ajouté pour l’instant. Le prochain compliment reçu au téléphone : ajoutez-le ici.</p>
      ) : (
        <div className="grille" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))' }}>
          {avis.map((a) => (
            <article key={a.id} className="carte">
              <div className="boutons" style={{ justifyContent: 'space-between' }}>
                <span className={'etiquette ' + (a.publie ? 'vert' : a.consentement ? '' : 'orange')}>{a.publie ? 'Sur le site' : a.consentement ? 'Masqué' : 'Sans accord : non publiable'}</span>
                <small>{SOURCES[a.source]} · {dateFr(a.cree)}{a.note ? ` · ${a.note}/5` : ''}</small>
              </div>
              <blockquote style={{ margin: '12px 0', fontSize: '1.05rem' }}>
                <MessageSquareQuote size={18} aria-hidden style={{ color: 'var(--or)', marginRight: 6 }} />« {a.texte} »
              </blockquote>
              <p style={{ margin: 0 }}><strong>{signature(a.auteur)}</strong>{nomFormation(a) && ` — ${nomFormation(a)}`}</p>
              {a.consentement && <small>Accord : {MODES[a.consentement.mode]?.toLowerCase()} du {dateFr(a.consentement.date)}{a.consentement.preuve && ` (${a.consentement.preuve})`}</small>}
              <div className="boutons" style={{ marginTop: 12 }}>
                {a.consentement && (
                  <button className="bouton secondaire petit" disabled={occupe} onClick={async () => (await agir(() => api.majAvis(a.id, { publie: !a.publie }), a.publie ? 'Avis retiré du site.' : 'Avis ajouté au site.')) && d.recharger()}>
                    {a.publie ? <><EyeOff aria-hidden /> Retirer du site</> : <><Eye aria-hidden /> Afficher sur le site</>}
                  </button>
                )}
                <button className="bouton secondaire petit" disabled={occupe} onClick={async () => confirm('Supprimer cet avis ? La suppression est tracée au journal.') && (await agir(() => api.supprimerAvis(a.id), 'Avis supprimé.')) && d.recharger()}>
                  <Trash2 aria-hidden /> Supprimer
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  )
}
