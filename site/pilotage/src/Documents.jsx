import { useState } from 'react'
import { FileText, Eye, ZoomIn, Download, Mail, PenLine, Link2, XCircle, AlertTriangle, CheckCircle2, ClipboardCheck, Settings, Pencil, Stamp } from 'lucide-react'
import { api, dateFr, ouvrirDocument, texteDe, urlDocument, urlSignature } from './api.js'
import { Champ, Loi, Modale, useAction, useNotifier } from './ui.jsx'
import { Ecouter } from './Accessibilite.jsx'

const BASES = {
  convention: 'Art. L.6353-1 et D.6353-1 c. trav.',
  contrat: 'Art. L.6353-3 à L.6353-7 c. trav.',
  convocation: 'RNQ ind. 9 et 26',
  livret: 'Art. L.6352-3 c. trav. ; RNQ ind. 9 et 26',
  attestation: 'RNQ ind. 11 (usage, financeurs)',
  certificat: 'Modèle de la DGEFP (DREETS) ; R.6332-26 c. trav.',
}
const STATUT_SIG = { a_signer: ['À signer', 'orange'], signee: ['Signée', 'vert'], annulee: ['Annulée', ''], expiree: ['Lien expiré', 'rouge'] }
const RESULTATS = { '': 'Non évalué', acquis: 'Acquis', partiel: 'Partiellement acquis', non_acquis: 'Non acquis' }

/** Liste « à compléter » : chaque manque renvoie vers l'endroit où le corriger. */
function Manques({ liste, allerOnglet, aller }) {
  if (!liste.length) return <span className="etiquette vert"><CheckCircle2 size={14} aria-hidden /> complet</span>
  const reglages = liste.some((m) => m.includes('Réglages'))
  const fiche = liste.some((m) => !m.includes('Réglages') && !m.includes('terminée') && !m.includes('Résultat') && !m.includes('stagiaire'))
  return (
    <div className="manques" role="note">
      <strong><AlertTriangle size={16} aria-hidden /> À compléter avant envoi :</strong>
      <ul>{liste.map((m) => <li key={m}>{m}</li>)}</ul>
      <div className="boutons">
        {fiche && <button className="bouton secondaire petit" onClick={() => allerOnglet('infos')}><Pencil size={16} aria-hidden /> Compléter la fiche</button>}
        {reglages && <button className="bouton secondaire petit" onClick={() => aller('reglages')}><Settings size={16} aria-hidden /> Réglages de l’organisme</button>}
      </div>
    </div>
  )
}

/** Actions sur un document (pour la session ou pour un stagiaire). */
function Actions({ f, d, personne, manques, onSigner }) {
  const [agir, occupe] = useAction()
  const o = { personne: personne?.id }
  const nom = `${d.titre}${personne ? ' de ' + personne.nom : ''}`
  return (
    <div className="boutons">
      <button className="bouton secondaire petit" onClick={() => ouvrirDocument(urlDocument(f.id, d.type, o))} aria-label={`Voir : ${nom}`}><Eye size={16} aria-hidden /> Voir</button>
      <button className="bouton secondaire petit" onClick={() => ouvrirDocument(urlDocument(f.id, d.type, { ...o, gros: true }))} aria-label={`Grands caractères : ${nom}`}><ZoomIn size={16} aria-hidden /> Grands caractères</button>
      <Ecouter charger={() => texteDe(urlDocument(f.id, d.type, { ...o, format: 'texte' }))} libelle="Écouter" />
      <a className="bouton secondaire petit" href={urlDocument(f.id, d.type, { ...o, format: 'pdf' })} aria-label={`Télécharger en PDF : ${nom}`}><Download size={16} aria-hidden /> PDF</a>
      <button className="bouton petit" disabled={occupe || manques.length > 0} title={manques.length ? 'Document incomplet' : undefined} onClick={() => agir(() => api.envoyerDocument(f.id, d.type, personne?.id), 'Envoi préparé : il attend ton accord dans « À valider ».')}><Mail size={16} aria-hidden /> Préparer l’envoi</button>
      <button className="bouton secondaire petit" disabled={manques.length > 0} title={manques.length ? 'Document incomplet' : 'Votre signature et votre tampon, apposés sur ce document'} onClick={() => ouvrirDocument(urlDocument(f.id, d.type, o) + (o.personne ? '&' : '?') + 'paraphe=1')} aria-label={`Signer et tamponner : ${nom}`}><Stamp size={16} aria-hidden /> Signer et tamponner</button>
      {d.signable && <button className="bouton or petit" disabled={manques.length > 0} onClick={() => onSigner(d, personne)}><PenLine size={16} aria-hidden /> Faire signer</button>}
    </div>
  )
}

/** Suivi par stagiaire : absences et résultat, repris dans l'attestation et le certificat de réalisation. */
function Suivi({ f, recharger }) {
  const [agir] = useAction()
  const notifier = useNotifier()
  const [brouillon, setBrouillon] = useState({})
  const enregistrer = async (pid, m) => (await agir(() => api.suivi(f.id, pid, m))) && (notifier('Suivi enregistré.'), recharger())
  if (!f.personnes.length) return null
  return (
    <section className="carte">
      <div className="carte-titre"><h2><ClipboardCheck aria-hidden /> Assiduité et résultats</h2><Loi>Repris dans l’attestation et le certificat</Loi></div>
      <p className="aide-texte">Les heures suivies = heures prévues − heures d’absence. Le résultat de l’évaluation des acquis est obligatoire pour l’attestation de fin de formation.</p>
      <div className="defilement" tabIndex={0} role="region" aria-label="Tableau (faire défiler horizontalement si besoin)">
        <table className="cartes-mobile">
          <thead><tr><th scope="col">Stagiaire</th><th scope="col">Heures d’absence</th><th scope="col">Résultat</th><th scope="col">Commentaire (facultatif)</th></tr></thead>
          <tbody>
            {f.personnes.map((p) => {
              const s = { ...(f.suivi?.[p.id] || {}), ...(brouillon[p.id] || {}) }
              const maj = (k, v) => setBrouillon({ ...brouillon, [p.id]: { ...brouillon[p.id], [k]: v } })
              return (
                <tr key={p.id}>
                  <th scope="row" data-libelle="Stagiaire">{p.nom}</th>
                  <td data-libelle="Heures d’absence"><input type="number" min="0" step="0.5" aria-label={`Heures d’absence de ${p.nom}`} value={s.absenceHeures ?? ''} onChange={(e) => maj('absenceHeures', e.target.value)} onBlur={() => brouillon[p.id]?.absenceHeures !== undefined && enregistrer(p.id, { absenceHeures: Number(s.absenceHeures) || 0 })} /></td>
                  <td data-libelle="Résultat">
                    <select aria-label={`Résultat de ${p.nom}`} value={s.resultat || ''} onChange={(e) => enregistrer(p.id, { resultat: e.target.value || null })}>
                      {Object.entries(RESULTATS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </select>
                  </td>
                  <td data-libelle="Commentaire"><input type="text" maxLength={600} aria-label={`Commentaire pour ${p.nom}`} value={s.commentaire ?? ''} onChange={(e) => maj('commentaire', e.target.value)} onBlur={() => brouillon[p.id]?.commentaire !== undefined && enregistrer(p.id, { commentaire: s.commentaire })} /></td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </section>
  )
}

export default function OngletDocuments({ f, recharger, allerOnglet, aller }) {
  const [agir, occupe] = useAction()
  const notifier = useNotifier()
  const [signer, setSigner] = useState(null)
  const copierEspace = async (personne) => {
    const r = await agir(() => api.espace(f.id, personne?.id))
    if (r) navigator.clipboard.writeText(r.lien).then(() => notifier(`Lien de l’espace ${personne ? 'de ' + personne.nom : 'du client'} copié (valable 180 jours).`), () => notifier(r.lien))
  }
  const ouvrirSignature = (d, personne) =>
    setSigner({ d, personne, nom: personne ? personne.nom : f.client?.contact || '', email: personne ? personne.email || '' : f.client?.email || '' })
  const demander = async (e) => {
    e.preventDefault()
    const r = await agir(() => api.demanderSignature(f.id, { document: signer.d.type, personne: signer.personne?.id, signataire: { nom: signer.nom, email: signer.email }, paraphe: !!signer.paraphe }), 'Document figé et signé par l’organisme. L’e-mail de signature attend ton accord dans « À valider ».')
    if (r) { setSigner(null); recharger() }
  }
  const blanche = f.marqueBlanche || f.type === 'sous-traitance' || f.financement === 'donneur-ordre'
  return (
    <>
      <section className="carte">
        <div className="carte-titre">
          <h2><FileText aria-hidden /> Documents de la session</h2>
          <div className="boutons"><Loi>Code du travail, livre III, 6e partie</Loi>{blanche && <span className="etiquette sombre">marque blanche : sans YEBA</span>}</div>
        </div>
        <p className="aide-texte">
          Chaque document est rempli à partir de la fiche ; ce qui manque est signalé en rouge, jamais inventé (les horaires ne sont jamais supposés).
          « Grands caractères » et « Écouter » servent aux personnes malvoyantes ; le PDF et l’envoi passent toujours par ta validation.
          {blanche && ' En marque blanche, seuls la convocation et le livret neutres sont proposés : les documents contractuels relèvent du centre donneur d’ordre.'}
        </p>
        {f.documents.map((d) => (
          <article key={d.type} className="document">
            <div className="document-titre"><h3>{d.titre}</h3><Loi>{BASES[d.type]}</Loi></div>
            {!d.parPersonne ? (
              <>
                <Manques liste={d.manques} allerOnglet={allerOnglet} aller={aller} />
                <Actions f={f} d={d} manques={d.manques} onSigner={ouvrirSignature} />
              </>
            ) : d.personnes.length ? (
              d.personnes.map((p) => (
                <div key={p.id} className="document-personne">
                  <strong>{p.nom}</strong>
                  <Manques liste={p.manques} allerOnglet={allerOnglet} aller={aller} />
                  <Actions f={f} d={d} personne={f.personnes.find((x) => x.id === p.id) || p} manques={p.manques} onSigner={ouvrirSignature} />
                </div>
              ))
            ) : <Manques liste={d.manques} allerOnglet={() => allerOnglet('stagiaires')} aller={aller} />}
          </article>
        ))}
        {!f.documents.length && <p className="vide">Aucun document de session pour ce type de formation.</p>}
      </section>

      <Suivi f={f} recharger={recharger} />

      <section className="carte">
        <div className="carte-titre"><h2><PenLine aria-hidden /> Signatures électroniques</h2><Loi>eIDAS art. 25 · c. civ. 1366-1367</Loi></div>
        <p className="aide-texte">Signature électronique simple : le document est figé (empreinte SHA-256), tu signes en premier depuis ta session protégée, puis le signataire lit, coche, recopie son nom. La preuve entre dans le journal chaîné.</p>
        {f.signatures.length ? (
          <div className="defilement" tabIndex={0} role="region" aria-label="Tableau (faire défiler horizontalement si besoin)">
            <table className="cartes-mobile">
              <thead><tr><th scope="col">Document</th><th scope="col">Signataire</th><th scope="col">Statut</th><th scope="col"><span className="visuellement-cache">Actions</span></th></tr></thead>
              <tbody>
                {f.signatures.map((s) => {
                  const st = s.statut === 'a_signer' && s.expire < Date.now() ? 'expiree' : s.statut
                  return (
                    <tr key={s.id}>
                      <th scope="row" data-libelle="Document">{s.titre}</th>
                      <td data-libelle="Signataire">{s.signataire?.nom}</td>
                      <td data-libelle="Statut">
                        <span className={'etiquette ' + (STATUT_SIG[st]?.[1] || '')}>{STATUT_SIG[st]?.[0] || st}</span>
                        {s.signe && <small className="bloc">le {new Date(s.signe.date).toLocaleString('fr-FR', { timeZone: 'Indian/Reunion' })}</small>}
                        {s.retractationJusquau && <small className="bloc">rétractation possible jusqu’au {dateFr(s.retractationJusquau)}</small>}
                      </td>
                      <td data-libelle="Actions">
                        <div className="boutons">
                          <button className="bouton secondaire petit" onClick={() => ouvrirDocument(urlSignature(s.id))}><Eye size={16} aria-hidden /> Voir</button>
                          {st === 'a_signer' && <button className="bouton danger petit" disabled={occupe} onClick={async () => confirm('Annuler cette demande de signature ? Le lien envoyé ne fonctionnera plus.') && (await agir(() => api.annulerSignature(s.id), 'Demande annulée.')) && recharger()}><XCircle size={16} aria-hidden /> Annuler</button>}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        ) : <p className="vide">Aucune demande de signature.</p>}
      </section>

      <section className="carte">
        <div className="carte-titre"><h2><Link2 aria-hidden /> Espaces en ligne (client et stagiaires)</h2><Loi>RGPD : lien personnel, 180 jours</Loi></div>
        <p className="aide-texte">Chaque personne voit uniquement sa formation : dates, horaires, lieu, contacts, documents complets à télécharger, en grands caractères ou à écouter. Aucun compte, aucun mot de passe, aucun traceur.</p>
        <div className="boutons">
          {!blanche && f.client?.nom && <button className="bouton secondaire petit" disabled={occupe} onClick={() => copierEspace(null)}><Link2 size={16} aria-hidden /> Espace du client</button>}
          {f.personnes.map((p) => <button key={p.id} className="bouton secondaire petit" disabled={occupe} onClick={() => copierEspace(p)}><Link2 size={16} aria-hidden /> {p.nom}</button>)}
        </div>
        {!f.personnes.length && <p className="vide">Inscris d’abord les stagiaires.</p>}
      </section>

      {signer && (
        <Modale titre={`Faire signer : ${signer.d.titre}`} onFermer={() => setSigner(null)}>
          <form onSubmit={demander}>
            <p>En validant, <strong>tu signes au nom de l’organisme</strong> et le document est figé tel quel. Le signataire recevra un lien personnel valable 30 jours, <strong>après ton accord</strong> dans « À valider ».</p>
            {signer.d.type === 'contrat' && <div className="alerte orange">Contrat avec un particulier : 10 jours de rétractation après signature, aucun paiement avant leur expiration, puis 30 % maximum (art. L.6353-5 et L.6353-6).</div>}
            <Champ label="Nom du signataire *" id="sig-nom" aide="Il devra le recopier à l’identique pour signer."><input id="sig-nom" type="text" required minLength={3} value={signer.nom} onChange={(e) => setSigner({ ...signer, nom: e.target.value })} /></Champ>
            <Champ label="E-mail du signataire *" id="sig-mail"><input id="sig-mail" type="email" required value={signer.email} onChange={(e) => setSigner({ ...signer, email: e.target.value })} /></Champ>
            <label className="case" style={{ marginBottom: 12 }}><input type="checkbox" checked={!!signer.paraphe} onChange={(e) => setSigner({ ...signer, paraphe: e.target.checked })} /> <span>Apposer <strong>ma signature et mon tampon</strong> pour l’organisme (déposés dans « À signer »)</span></label>
            <button className="bouton or" disabled={occupe}><PenLine aria-hidden /> Signer et préparer l’envoi</button>
          </form>
        </Modale>
      )}
    </>
  )
}
