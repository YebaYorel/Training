import { useState } from 'react'
import { ArrowLeft, FileText, FileDown, Stamp, Send, Euro, Landmark, Plus, Trash2, AlertTriangle, CheckCircle2 } from 'lucide-react'
import { api, dateFr, euros, ouvrirDocument } from './api.js'
import { Chargement, Erreur, Champ, Modale, useAction, useCharger, Loi } from './ui.jsx'

const ETIQUETTES = { brouillon: ['orange', 'Brouillon'], emise: ['', 'Émise'], partielle: ['orange', 'Payée en partie'], payee: ['vert', 'Payée'] }

function Detail({ id, aller, services }) {
  const fa = useCharger(() => api.factures().then((l) => l.find((x) => x.id === id || x.formation === id) || null), [id])
  const [agir, occupe] = useAction()
  const [lignes, setLignes] = useState(null)
  const [envoi, setEnvoi] = useState(null)
  const [paiement, setPaiement] = useState(null)
  if (fa.charge && !fa.donnees) return <Chargement />
  if (fa.erreur) return <Erreur texte={fa.erreur} />
  const x = fa.donnees
  if (!x) return <><button className="bouton discret" onClick={() => aller('factures')}><ArrowLeft /> Factures</button><p className="vide">Aucune facture pour cette formation : ouvrez la formation, onglet Facture.</p></>
  const brouillon = x.statut === 'brouillon'
  const ls = lignes || x.lignes
  const total = ls.reduce((s, l) => s + (Number(l.quantite) || 0) * (Number(l.prixUnitaire) || 0), 0)
  const majLigne = (i, k, v) => setLignes(ls.map((l, n) => (n === i ? { ...l, [k]: v } : l)))
  const enregistrer = () => agir(() => api.majFacture(x.id, { lignes: ls.map((l) => ({ ...l, quantite: Number(l.quantite), prixUnitaire: Number(l.prixUnitaire) })) }), 'Brouillon enregistré.').then((r) => r && (setLignes(null), fa.recharger()))
  return (
    <>
      <button className="bouton discret" onClick={() => aller('factures')}><ArrowLeft /> Factures</button>
      <div className="entete">
        <div><h1>{x.numero || 'Facture brouillon'}</h1><div className="filet-or" /><p>{x.client?.nom} · {euros(x.ht)} HT{x.echeance ? ` · échéance ${dateFr(x.echeance)}` : ''}</p></div>
        <span className={'etiquette ' + ETIQUETTES[x.statut][0]}>{ETIQUETTES[x.statut][1]}</span>
      </div>
      {x.alertes?.map((a, i) => <div key={i} className="alerte orange"><AlertTriangle aria-hidden /> {a}</div>)}
      <section className="carte">
        <div className="carte-titre"><h2>Lignes</h2><Loi>TVA : art. 293 B du CGI</Loi></div>
        <div className="defilement" tabIndex={0} role="region" aria-label="Tableau (faire défiler horizontalement si besoin)"><table>
          <thead><tr><th>Désignation</th><th className="nombre">Quantité</th><th>Unité</th><th className="nombre">Prix unitaire HT</th><th className="nombre">Total</th>{brouillon && <th></th>}</tr></thead>
          <tbody>{ls.map((l, i) => (
            <tr key={i}>
              <td>{brouillon ? <textarea aria-label="Désignation" rows={2} value={l.designation} onChange={(e) => majLigne(i, 'designation', e.target.value)} /> : l.designation}</td>
              <td className="nombre">{brouillon ? <input aria-label="Quantité" type="number" step="0.25" min="0" value={l.quantite} onChange={(e) => majLigne(i, 'quantite', e.target.value)} style={{ width: 100 }} /> : l.quantite}</td>
              <td>{brouillon ? <input aria-label="Unité" type="text" value={l.unite} onChange={(e) => majLigne(i, 'unite', e.target.value)} style={{ width: 110 }} /> : l.unite}</td>
              <td className="nombre">{brouillon ? <input aria-label="Prix unitaire" type="number" step="0.01" min="0" value={l.prixUnitaire} onChange={(e) => majLigne(i, 'prixUnitaire', e.target.value)} style={{ width: 120 }} /> : euros(l.prixUnitaire)}</td>
              <td className="nombre">{euros((Number(l.quantite) || 0) * (Number(l.prixUnitaire) || 0))}</td>
              {brouillon && <td><button className="bouton discret petit" aria-label="Supprimer la ligne" onClick={() => setLignes(ls.filter((_, n) => n !== i))}><Trash2 size={18} /></button></td>}
            </tr>
          ))}</tbody>
          <tfoot><tr><td colSpan={4} className="nombre"><strong>Total HT (TVA non applicable)</strong></td><td className="nombre"><strong>{euros(total)}</strong></td></tr></tfoot>
        </table></div>
        {brouillon && (
          <div className="boutons" style={{ marginTop: 12 }}>
            <button className="bouton secondaire" onClick={() => setLignes([...ls, { designation: '', quantite: 1, unite: 'forfait', prixUnitaire: 0 }])}><Plus /> Ligne</button>
            {lignes && <button className="bouton secondaire" disabled={occupe} onClick={enregistrer}>Enregistrer le brouillon</button>}
          </div>
        )}
      </section>
      <section className="carte">
        <div className="boutons">
          <button className="bouton secondaire" onClick={() => ouvrirDocument(`/api/pilotage/factures/${x.id}/document`)}><FileText /> Aperçu</button>
          <button className="bouton secondaire" onClick={() => ouvrirDocument(`/api/pilotage/factures/${x.id}/document?format=pdf`)}><FileDown /> PDF</button>
          {brouillon && <button className="bouton or" disabled={occupe || !!lignes} onClick={async () => confirm('Émettre la facture ? Elle recevra son numéro définitif et ne pourra plus être modifiée (un avoir sera nécessaire).') && (await agir(() => api.emettre(x.id), (r) => `Facture ${r.numero} émise.`)) && fa.recharger()}><Stamp /> Émettre</button>}
          {!brouillon && <button className="bouton" onClick={() => setEnvoi({ email: x.client?.email || '', nom: x.client?.contact || '' })}><Send /> Préparer l’envoi</button>}
          {['emise', 'partielle'].includes(x.statut) && <button className="bouton secondaire" onClick={() => setPaiement({ montant: x.reste ?? x.ttc, date: new Date().toISOString().slice(0, 10) })}><Euro /> Paiement reçu</button>}
        </div>
        {x.paiements?.length > 0 && <p style={{ marginTop: 12 }}>Paiements : {x.paiements.map((p) => `${euros(p.montant)} le ${dateFr(p.date)} (${p.source})`).join(' · ')}</p>}
      </section>
      {envoi && (
        <Modale titre="À qui envoyer la facture ?" onFermer={() => setEnvoi(null)}>
          <form onSubmit={async (e) => { e.preventDefault(); (await agir(() => api.envoyerFacture(x.id, envoi), 'Envoi préparé : il attend ta validation dans « À valider ».')) && (setEnvoi(null), aller('validations')) }}>
            <Champ label="E-mail du destinataire *" id="fe-mail"><input id="fe-mail" type="email" required value={envoi.email} onChange={(e) => setEnvoi({ ...envoi, email: e.target.value })} /></Champ>
            <Champ label="Nom du contact" id="fe-nom" aide="Laissé vide : « Madame, Monsieur »"><input id="fe-nom" type="text" value={envoi.nom} onChange={(e) => setEnvoi({ ...envoi, nom: e.target.value })} /></Champ>
            <button className="bouton">Préparer</button>
          </form>
        </Modale>
      )}
      {paiement && (
        <Modale titre="Enregistrer un paiement" onFermer={() => setPaiement(null)}>
          <form onSubmit={async (e) => { e.preventDefault(); (await agir(() => api.paiement(x.id, { montant: Number(paiement.montant), date: paiement.date }), 'Paiement enregistré.')) && (setPaiement(null), fa.recharger()) }}>
            <div className="grille g2">
              <Champ label="Montant reçu (€)" id="pa-m"><input id="pa-m" type="number" step="0.01" min="0.01" required value={paiement.montant} onChange={(e) => setPaiement({ ...paiement, montant: e.target.value })} /></Champ>
              <Champ label="Date" id="pa-d"><input id="pa-d" type="date" required value={paiement.date} onChange={(e) => setPaiement({ ...paiement, date: e.target.value })} /></Champ>
            </div>
            <button className="bouton">Enregistrer</button>
          </form>
        </Modale>
      )}
    </>
  )
}

function Rapprochement({ recharger }) {
  const [agir, occupe] = useAction()
  const [props, setProps] = useState(null)
  return (
    <section className="carte">
      <div className="carte-titre"><h2><Landmark aria-hidden /> Banque (Revolut Business)</h2><Loi>Lecture seule</Loi></div>
      <p style={{ color: 'var(--gris)' }}>Je lis les virements reçus des 45 derniers jours et te propose les correspondances. Rien n’est marqué payé sans ton clic.</p>
      <button className="bouton secondaire" disabled={occupe} onClick={async () => setProps(await agir(() => api.rapprochement()))}>Chercher les paiements</button>
      {props && (props.length ? (
        <table style={{ marginTop: 12 }}><thead><tr><th>Virement</th><th>Facture</th><th>Pourquoi</th><th></th></tr></thead>
          <tbody>{props.map((p, i) => (
            <tr key={i}><td>{euros(p.transaction.montant)} le {dateFr(p.transaction.date)}<br /><small>{p.transaction.libelle}</small></td><td>{p.facture.numero} — {p.facture.client}</td><td>{p.raison}</td>
              <td><button className="bouton petit" disabled={occupe} onClick={async () => (await agir(() => api.paiement(p.facture.id, { montant: p.transaction.montant, date: p.transaction.date, source: 'banque' }), 'Paiement confirmé.')) && (setProps(props.filter((_, n) => n !== i)), recharger())}><CheckCircle2 size={16} /> Confirmer</button></td></tr>
          ))}</tbody></table>
      ) : <p className="vide">Aucune correspondance trouvée.</p>)}
    </section>
  )
}

export default function Factures({ cible, aller, services }) {
  const l = useCharger(() => (cible ? Promise.resolve(null) : api.factures()), [cible])
  if (cible) return <Detail id={cible} aller={aller} services={services} />
  if (l.charge && !l.donnees) return <Chargement />
  const fs = l.donnees || []
  const aujourdhui = new Date().toISOString().slice(0, 10)
  return (
    <>
      <div className="entete">
        <div><h1>Factures</h1><div className="filet-or" /><p>Préparées le dernier jour de formation, envoyées dès ta validation : jamais d’attente de fin de mois.</p></div>
        <Loi>Numérotation continue · CGI ann. II art. 242 nonies A</Loi>
      </div>
      <div className="alerte"><AlertTriangle aria-hidden /> Facturation électronique : réception obligatoire depuis le 1er septembre 2026 ; émission obligatoire pour les TPE-PME au 1er septembre 2027, via une plateforme agréée. Le Pilotage prépare les données ; le choix de la plateforme reste à faire.</div>
      <Erreur texte={l.erreur} />
      <section className="carte defilement" tabIndex={0} aria-label="Tableau (faire défiler horizontalement si besoin)">
        {fs.length ? (
          <table><thead><tr><th>Numéro</th><th>Client</th><th className="nombre">HT</th><th>Échéance</th><th>Statut</th></tr></thead>
            <tbody>{fs.map((x) => (
              <tr key={x.id} onClick={() => aller('factures', x.id)} style={{ cursor: 'pointer' }}>
                <td><strong>{x.numero || '—'}</strong></td><td>{x.client?.nom}</td><td className="nombre">{euros(x.ht)}</td>
                <td>{x.echeance ? dateFr(x.echeance) : '—'} {x.echeance && x.echeance < aujourdhui && x.statut !== 'payee' && <span className="etiquette rouge">échue</span>}</td>
                <td><span className={'etiquette ' + ETIQUETTES[x.statut][0]}>{ETIQUETTES[x.statut][1]}</span></td>
              </tr>
            ))}</tbody></table>
        ) : <p className="vide">Aucune facture pour l’instant.</p>}
      </section>
      {services?.revolut && <Rapprochement recharger={l.recharger} />}
    </>
  )
}
