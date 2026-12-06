import { useState } from 'react'
import { CalendarRange, Wand2, Save, CheckCircle2, Eye, Upload, Radar, Check, X, ExternalLink, AlertTriangle } from 'lucide-react'
import { api, dateFr, ouvrirDocument, urlRevue } from './api.js'
import { Chargement, Champ, Erreur, Loi, Modale, useAction, useCharger } from './ui.jsx'

const trimestreDe = (iso) => `${iso.slice(0, 4)}-T${Math.ceil(Number(iso.slice(5, 7)) / 3)}`
const precedent = (t) => {
  const [a, q] = [Number(t.slice(0, 4)), Number(t.slice(-1))]
  return q === 1 ? `${a - 1}-T4` : `${a}-T${q - 1}`
}
const COULEUR_C = (c) => (c >= 9 ? 'rouge' : c >= 6 ? 'orange' : 'vert')

/** Revue trimestrielle en un clic : lit le registre des risques (DOC-25), mesure, propose ; vous décidez. */
export function RevueTrimestrielle() {
  const r = useCharger(() => Promise.all([api.revues(), api.risques()]))
  const [agir, occupe] = useAction()
  const [ouverte, setOuverte] = useState(null)
  const actuel = trimestreDe(new Date().toISOString().slice(0, 10))
  const [cible, setCible] = useState(precedent(actuel))
  if (r.charge && !r.donnees) return <Chargement />
  if (r.erreur) return <Erreur texte={r.erreur} />
  const [revues, risques] = r.donnees
  const generer = async () => {
    const x = await agir(() => api.genererRevue(cible), 'Revue pré-remplie : complétez les décisions puis validez.')
    if (x) { setOuverte(x); r.recharger() }
  }
  return (
    <section className="carte">
      <div className="carte-titre"><h2><CalendarRange aria-hidden /> Revue trimestrielle</h2><Loi>RNQ ind. 32 · YEBA-DOC-25 §5</Loi></div>
      <p>Un clic : le registre des risques (DOC-25) est relu, chaque indicateur de surveillance est mesuré sur vos vraies données (émargements, évaluations, réclamations, abandons, veille, OPCO), les actions passées sont rappelées et des actions vous sont proposées. Vous retenez, recotez, commentez, validez : le compte rendu est figé et ses actions entrent au plan d’amélioration.</p>
      {!risques.length && (
        <div className="alerte orange"><AlertTriangle aria-hidden /> Registre des risques vide. Importez-le une fois depuis le fichier <code>livrables-prives/qualiopi/doc25-risques.json</code> (23 risques du DOC-25) :
          <label className="bouton secondaire petit" style={{ display: 'inline-flex', marginLeft: 8 }}><Upload size={16} /> Importer
            <input className="visuellement-cache" type="file" accept="application/json" onChange={async (e) => {
              const f = e.target.files[0]
              if (!f) return
              let liste
              try { liste = JSON.parse(await f.text()) } catch { return alert('Fichier JSON illisible.') }
              ;(await agir(() => api.importerRisques(Array.isArray(liste) ? liste : liste.risques), (x) => `${x.length} risque(s) au registre.`)) && r.recharger()
            }} />
          </label>
        </div>
      )}
      <div className="boutons" style={{ alignItems: 'flex-end' }}>
        <Champ label="Trimestre" id="rv-t"><select id="rv-t" value={cible} onChange={(e) => setCible(e.target.value)}>{[actuel, precedent(actuel), precedent(precedent(actuel))].map((t) => <option key={t}>{t}</option>)}</select></Champ>
        <button className="bouton" disabled={occupe || !risques.length} onClick={generer}><Wand2 /> Préparer la revue {cible}</button>
      </div>
      {revues.length > 0 && (
        <ul className="liste-registre">{revues.map((x) => (
          <li key={x.id}><div><strong>Revue {x.trimestre}</strong><div className="meta"><span className={'etiquette ' + (x.statut === 'validee' ? 'vert' : 'orange')}>{x.statut === 'validee' ? `validée le ${dateFr(x.valideeLe)}` : 'brouillon'}</span><span>{x.risques} risque(s)</span>{x.actionsCreees && <span>{x.actionsCreees.length} action(s) décidée(s)</span>}</div></div>
            <div className="boutons">
              <button className="bouton discret petit" onClick={() => ouvrirDocument(urlRevue(x.id))}><Eye size={16} /> Compte rendu</button>
              {x.statut !== 'validee' && <button className="bouton secondaire petit" onClick={async () => { const d = await agir(() => api.revue(x.id)); if (d) setOuverte(d) }}>Compléter</button>}
            </div></li>
        ))}</ul>
      )}
      {ouverte && <Modale titre={`Revue ${ouverte.trimestre}`} onFermer={() => setOuverte(null)}><EditionRevue revue={ouverte} onFini={() => { setOuverte(null); r.recharger() }} /></Modale>}
    </section>
  )
}

function EditionRevue({ revue, onFini }) {
  const [agir, occupe] = useAction()
  const [d, setD] = useState({ participants: revue.participants, commentaires: revue.commentaires, propositions: revue.propositions.map(({ n, retenue, action, echeance }) => ({ n, retenue, action, echeance: echeance || '' })), recotations: { ...revue.recotations } })
  const m = revue.mesures
  const majP = (n, k, v) => setD((x) => ({ ...x, propositions: x.propositions.map((p) => (p.n === n ? { ...p, [k]: v } : p)) }))
  const enregistrer = () => agir(() => api.completerRevue(revue.id, d), 'Brouillon enregistré.')
  return (
    <>
      <h3>Indicateurs du trimestre (mesurés automatiquement)</h3>
      <div className="grille g3">
        <div className="carte chiffre"><small>Sessions · stagiaires</small><strong>{m.formations} · {m.stagiaires}</strong></div>
        <div className="carte chiffre"><small>Demi-journées sans émargement</small><strong>{m.demiSansEmargement}/{m.demiJournees}</strong></div>
        <div className="carte chiffre"><small>Réponse à chaud · satisfaction</small><strong>{m.tauxReponseChaud ?? '—'} % · {m.satisfaction ?? '—'} %</strong></div>
        <div className="carte chiffre"><small>Réclamations · délai moyen</small><strong>{m.reclamations} · {m.delaiMoyenReponse ?? '—'} j</strong></div>
        <div className="carte chiffre"><small>Abandons</small><strong>{m.tauxAbandon ?? '—'} %</strong></div>
        <div className="carte chiffre"><small>Fiches de veille</small><strong>{m.veille}</strong></div>
      </div>
      <h3>Registre des risques</h3>
      <div className="defilement" tabIndex={0} role="region" aria-label="Registre des risques"><table>
        <thead><tr><th>Risque</th><th>C = P × I</th><th>Mesure du trimestre</th><th>Recoter P / I</th></tr></thead>
        <tbody>{revue.risques.map((x) => {
          const rc = d.recotations[x.id]
          const maj = (k, v) => setD((y) => ({ ...y, recotations: { ...y.recotations, [x.id]: { p: rc?.p ?? x.p, i: rc?.i ?? x.i, motif: rc?.motif || '', [k]: v } } }))
          return (
            <tr key={x.id}>
              <td><strong>{x.risque}</strong><br /><small>{x.processus} — {x.indicateur}</small></td>
              <td><span className={'etiquette ' + COULEUR_C(x.c)}>{x.c}</span></td>
              <td>{x.mesureAuto.valeur ? <span className={x.mesureAuto.alerte ? 'icone-rouge' : ''}>{x.mesureAuto.valeur}</span> : <small>non mesurable automatiquement : à apprécier</small>}</td>
              <td style={{ whiteSpace: 'nowrap' }}>
                <select aria-label={`Probabilité : ${x.risque}`} value={rc?.p ?? x.p} onChange={(e) => maj('p', Number(e.target.value))}>{[1, 2, 3, 4].map((n) => <option key={n}>{n}</option>)}</select>{' '}
                <select aria-label={`Impact : ${x.risque}`} value={rc?.i ?? x.i} onChange={(e) => maj('i', Number(e.target.value))}>{[1, 2, 3, 4].map((n) => <option key={n}>{n}</option>)}</select>
                {rc && <input type="text" aria-label={`Motif de la recotation : ${x.risque}`} placeholder="motif" maxLength={300} value={rc.motif} onChange={(e) => maj('motif', e.target.value)} />}
              </td>
            </tr>
          )
        })}</tbody>
      </table></div>
      <h3>Actions proposées : retenez celles que vous décidez</h3>
      {!revue.propositions.length && <p className="vide">Aucune proposition : expliquez en commentaire pourquoi aucune action n’est nécessaire.</p>}
      <ul className="liste-registre">{revue.propositions.map((p) => {
        const e = d.propositions.find((x) => x.n === p.n)
        return (
          <li key={p.n} style={{ display: 'block' }}>
            <label className="case"><input type="checkbox" checked={e.retenue} onChange={(ev) => majP(p.n, 'retenue', ev.target.checked)} /> <span><strong>{p.constat}</strong></span></label>
            {e.retenue && (
              <div className="grille g2">
                <Champ label="Action décidée" id={'rv-a' + p.n}><input id={'rv-a' + p.n} type="text" maxLength={1500} value={e.action} onChange={(ev) => majP(p.n, 'action', ev.target.value)} /></Champ>
                <Champ label="Échéance" id={'rv-e' + p.n}><input id={'rv-e' + p.n} type="date" value={e.echeance} onChange={(ev) => majP(p.n, 'echeance', ev.target.value)} /></Champ>
              </div>
            )}
          </li>
        )
      })}</ul>
      <Champ label="Participants" id="rv-part"><input id="rv-part" type="text" maxLength={400} value={d.participants} onChange={(e) => setD({ ...d, participants: e.target.value })} /></Champ>
      <Champ label="Commentaires et analyse du dirigeant" id="rv-com" aide="Ce que l’auditeur lira en premier : ce qui a marché, ce qui n’a pas marché, pourquoi."><textarea id="rv-com" maxLength={4000} value={d.commentaires} onChange={(e) => setD({ ...d, commentaires: e.target.value })} /></Champ>
      <div className="boutons">
        <button className="bouton secondaire" disabled={occupe} onClick={enregistrer}><Save /> Enregistrer le brouillon</button>
        <button className="bouton secondaire" disabled={occupe} onClick={async () => (await enregistrer()) && ouvrirDocument(urlRevue(revue.id))}><Eye /> Aperçu du compte rendu</button>
        <button className="bouton" disabled={occupe} onClick={async () => {
          if (!confirm('Valider la revue ? Le compte rendu sera figé (empreinte au journal), les actions retenues entreront au plan d’amélioration et les cotations seront mises à jour.')) return
          if (!(await enregistrer())) return
          ;(await agir(() => api.validerRevue(revue.id), (x) => `Revue validée : ${x.actionsCreees.length} action(s) au plan d’amélioration.`)) && onFini()
        }}><CheckCircle2 /> Valider la revue</button>
      </div>
    </>
  )
}

/** Veille réglementaire automatique : propositions à accepter ou écarter, jamais appliquées seules. */
export function VeilleAuto({ onMaj }) {
  const v = useCharger(() => api.veille())
  const [agir, occupe] = useAction()
  const [accepte, setAccepte] = useState(null)
  if (v.charge && !v.donnees) return <Chargement />
  if (v.erreur) return <Erreur texte={v.erreur} />
  const { propositions, derniere, sources } = v.donnees
  return (
    <section className="carte">
      <div className="carte-titre"><h2><Radar aria-hidden /> Veille réglementaire automatique</h2><Loi>RNQ ind. 23 (légale) · 24 (métiers) · 25 (pédagogie, techno) · 26 (handicap)</Loi></div>
      <p>Chaque jour, les sources officielles sont lues ({sources.map((s) => s.nom).join(', ')}{' '}+ Légifrance si les accès PISTE sont configurés). Ce qui concerne la formation professionnelle vous est <strong>proposé</strong> : vous acceptez (fiche au registre de veille, avec l’impact et l’action) ou vous écartez (motif). Les deux sont tracés. Rien n’est jamais modifié sans vous.</p>
      <div className="boutons">
        <button className="bouton secondaire" disabled={occupe} onClick={async () => (await agir(() => api.collecterVeille(), (b) => `${b.lues} article(s) lu(s), ${b.nouvelles} nouvelle(s) proposition(s).${b.erreurs.length ? ' Sources en erreur : ' + b.erreurs.length : ''}`)) && v.recharger()}><Radar size={18} /> Lancer la veille maintenant</button>
        {derniere && <span className="aide-texte">Dernière veille : {new Date(derniere.date).toLocaleString('fr-FR', { timeZone: 'Indian/Reunion', dateStyle: 'short', timeStyle: 'short' })} — {derniere.lues} lu(s), {derniere.nouvelles} retenu(s)</span>}
      </div>
      {derniere?.erreurs?.length > 0 && <div className="alerte orange">{derniere.erreurs.map((e) => <div key={e}>{e}</div>)}</div>}
      {derniere?.note && <p className="aide-texte">{derniere.note}</p>}
      {!propositions.length ? <p className="vide">Aucune proposition à examiner.</p> : (
        <ul className="liste-registre">{propositions.map((p) => (
          <li key={p.id}>
            <div><strong>{p.titre}</strong>
              <div className="meta"><span className="etiquette">ind. {p.indicateur}</span><span>{p.source}{p.date ? ` — ${dateFr(p.date)}` : ''}</span>{p.documents?.length > 0 && <span>Documents à revoir : {p.documents.join(', ')}</span>}{p.lien && <a href={p.lien} target="_blank" rel="noopener noreferrer"><ExternalLink size={14} /> Lire la source</a>}</div>
              {p.resume && <small>{p.resume.slice(0, 300)}</small>}
            </div>
            <div className="boutons">
              <button className="bouton petit" disabled={occupe} onClick={() => setAccepte({ p, impact: '', action: p.documents?.length ? `Vérifier : ${p.documents.join(', ')}` : '', amelioration: false, echeance: '' })}><Check size={16} /> Accepter</button>
              <button className="bouton discret petit" disabled={occupe} onClick={async () => { const motif = prompt('Pourquoi l’écarter ? (ex. « ne concerne pas les OF de La Réunion »)'); if (motif?.trim()) (await agir(() => api.ecarterVeille(p.id, motif), 'Proposition écartée (tracée).')) && v.recharger() }}><X size={16} /> Écarter</button>
            </div>
          </li>
        ))}</ul>
      )}
      {accepte && (
        <Modale titre="Accepter : fiche de veille" onFermer={() => setAccepte(null)}>
          <form onSubmit={async (e) => {
            e.preventDefault()
            ;(await agir(() => api.accepterVeille(accepte.p.id, { impact: accepte.impact, action: accepte.action, amelioration: accepte.amelioration, echeance: accepte.echeance || undefined }), 'Fiche ajoutée au registre de veille.')) && (setAccepte(null), v.recharger(), onMaj?.())
          }}>
            <p><strong>{accepte.p.titre}</strong></p>
            <Champ label="Impact pour YEBA FORMATIONS *" id="va-imp"><textarea id="va-imp" required maxLength={1000} value={accepte.impact} onChange={(e) => setAccepte({ ...accepte, impact: e.target.value })} /></Champ>
            <Champ label="Action" id="va-act"><input id="va-act" type="text" maxLength={1000} value={accepte.action} onChange={(e) => setAccepte({ ...accepte, action: e.target.value })} /></Champ>
            <label className="case"><input type="checkbox" checked={accepte.amelioration} onChange={(e) => setAccepte({ ...accepte, amelioration: e.target.checked })} /> <span>Créer aussi une action d’amélioration (ind. 32)</span></label>
            {accepte.amelioration && <Champ label="Échéance" id="va-ech"><input id="va-ech" type="date" value={accepte.echeance} onChange={(e) => setAccepte({ ...accepte, echeance: e.target.value })} /></Champ>}
            <button className="bouton">Enregistrer</button>
          </form>
        </Modale>
      )}
    </section>
  )
}
