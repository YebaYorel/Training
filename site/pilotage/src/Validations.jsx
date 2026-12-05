import { useState } from 'react'
import { Send, X, Pencil, Paperclip, MailWarning, Inbox } from 'lucide-react'
import { api, telecharger } from './api.js'
import { Chargement, Erreur, Champ, Modale, useAction, useCharger, Loi } from './ui.jsx'

/**
 * Tout ce qui sort du Pilotage passe ici : rien ne part sans ton accord.
 * Adresse ou nom manquants : je les demande ; sans nom, la formule « Madame, Monsieur » est utilisée.
 */
function Envoi({ e, recharger, brevo }) {
  const [agir, occupe] = useAction()
  const [edition, setEdition] = useState(null)
  const valider = async () => {
    const r = await agir(() => api.validerEnvoi(e.id), brevo ? 'Envoyé via Brevo.' : 'Message prêt : ouvrez le fichier .eml avec votre messagerie.')
    if (r?.fichier) telecharger(r)
    if (r) recharger()
  }
  return (
    <article className="carte">
      <div className="carte-titre">
        <h3>{e.objet}</h3>
        <span className="etiquette">{e.type}</span>
      </div>
      <p style={{ margin: '0 0 6px' }}>
        À : {e.destinataire.nom || <span className="etiquette orange">nom inconnu → « Madame, Monsieur »</span>} {e.destinataire.email ? `<${e.destinataire.email}>` : <span className="etiquette rouge"><MailWarning size={14} /> adresse à saisir</span>}
      </p>
      <pre tabIndex={0} aria-label="Texte de l’e-mail" style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontFamily: 'inherit', background: '#f8f9fc', padding: 14, borderRadius: 10, margin: '8px 0', maxHeight: 260, overflow: 'auto' }}>{e.corps}</pre>
      {e.pieces?.length > 0 && <p><Paperclip size={16} style={{ verticalAlign: '-3px' }} /> {e.pieces.map((p) => p.nom).join(', ')}</p>}
      <div className="boutons">
        <button className="bouton" disabled={occupe || !e.destinataire.email} onClick={valider}><Send /> {brevo ? 'Valider et envoyer' : 'Valider (fichier .eml)'}</button>
        <button className="bouton secondaire" onClick={() => setEdition({ objet: e.objet, corps: e.corps, email: e.destinataire.email || '', nom: e.destinataire.nom || '', civilite: e.destinataire.civilite || '' })}><Pencil /> Modifier</button>
        <button className="bouton danger" disabled={occupe} onClick={async () => confirm('Ne pas envoyer ce message ?') && (await agir(() => api.refuserEnvoi(e.id))) && recharger()}><X /> Ne pas envoyer</button>
      </div>
      {edition && (
        <Modale titre="Modifier le message" onFermer={() => setEdition(null)}>
          <form onSubmit={async (ev) => { ev.preventDefault(); const { email, nom, civilite, ...reste } = edition; (await agir(() => api.corrigerEnvoi(e.id, { ...reste, destinataire: { email, nom, civilite } }), 'Message modifié.')) && (setEdition(null), recharger()) }}>
            <div className="grille g3">
              <Champ label="E-mail du destinataire *" id="ed-mail"><input id="ed-mail" type="email" required value={edition.email} onChange={(x) => setEdition({ ...edition, email: x.target.value })} /></Champ>
              <Champ label="Civilité" id="ed-civ"><select id="ed-civ" value={edition.civilite} onChange={(x) => setEdition({ ...edition, civilite: x.target.value })}><option value="">—</option><option>Madame</option><option>Monsieur</option></select></Champ>
              <Champ label="Nom du contact" id="ed-nom" aide="Vide : « Madame, Monsieur »"><input id="ed-nom" type="text" value={edition.nom} onChange={(x) => setEdition({ ...edition, nom: x.target.value })} /></Champ>
            </div>
            <Champ label="Objet" id="ed-obj"><input id="ed-obj" type="text" required value={edition.objet} onChange={(x) => setEdition({ ...edition, objet: x.target.value })} /></Champ>
            <Champ label="Message" id="ed-corps"><textarea id="ed-corps" rows={12} value={edition.corps} onChange={(x) => setEdition({ ...edition, corps: x.target.value })} /></Champ>
            <button className="bouton">Enregistrer</button>
          </form>
        </Modale>
      )}
    </article>
  )
}

export default function Validations({ services }) {
  const l = useCharger(() => api.envois())
  if (l.charge && !l.donnees) return <Chargement />
  const attente = (l.donnees || []).filter((e) => e.statut === 'a_valider')
  const faits = (l.donnees || []).filter((e) => e.statut !== 'a_valider').slice(0, 30)
  return (
    <>
      <div className="entete">
        <div><h1>À valider</h1><div className="filet-or" /><p>Factures, devis, évaluations à froid, convocations : rien ne part sans ton accord.</p></div>
        <div className="boutons"><Loi>RGPD : envoi via Brevo (France)</Loi></div>
      </div>
      <Erreur texte={l.erreur} />
      {!services?.brevo && <div className="alerte orange">Brevo n’est pas branché : chaque message validé est téléchargé en fichier .eml, à ouvrir et envoyer depuis votre messagerie (pièces jointes incluses).</div>}
      {attente.length ? attente.map((e) => <Envoi key={e.id} e={e} recharger={l.recharger} brevo={services?.brevo} />) : <div className="carte vide"><Inbox size={40} aria-hidden /><p>Rien en attente.</p></div>}
      {faits.length > 0 && (
        <section className="carte" style={{ marginTop: 22 }}>
          <h2>Historique</h2>
          <table><thead><tr><th>Objet</th><th>Destinataire</th><th>Statut</th><th>Date</th></tr></thead>
            <tbody>{faits.map((e) => <tr key={e.id}><td>{e.objet}</td><td>{e.destinataire.email}</td><td><span className={'etiquette ' + (e.statut === 'refuse' ? 'rouge' : 'vert')}>{e.statut}</span></td><td>{(e.valideLe || e.maj || '').slice(0, 10)}</td></tr>)}</tbody></table>
        </section>
      )}
    </>
  )
}
