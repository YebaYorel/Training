import { useState } from 'react'
import { Landmark, Download, AlertTriangle, Plus, Pencil, FileCode2, CheckCircle2, Building } from 'lucide-react'
import { api, dateFr, euros, telecharger } from './api.js'
import { Chargement, Champ, Erreur, Loi, Modale, useAction, useCharger } from './ui.jsx'
import { Ecouter } from './Accessibilite.jsx'

/* ---------- Bilan pédagogique et financier ---------- */
function Bpf() {
  const an = new Date().getFullYear() - 1
  const [periode, setPeriode] = useState({ debut: `${an}-01-01`, fin: `${an}-12-31` })
  const b = useCharger(() => api.bpf(periode.debut, periode.fin), [periode.debut, periode.fin])
  const [agir, occupe] = useAction()
  return (
    <section className="carte">
      <div className="carte-titre"><h2><Landmark aria-hidden /> Bilan pédagogique et financier (BPF)</h2><Loi>Art. L.6352-11, R.6352-22 et R.6352-23 c. trav.</Loi></div>
      <p className="aide-texte">À transmettre chaque année <strong>avant le 30 avril</strong> (art. R.6352-23) sur Mon Activité Formation, pour l’exercice précédent ; l’administration accorde parfois un report (31 mai en 2026) : vérifiez l’échéance de l’année. Sans BPF, ou avec un BPF sans activité, la déclaration d’activité devient caduque (art. L.6351-6). Ce tableau prépare la saisie à partir des factures émises et des sessions ; vérifiez chaque rubrique dans la notice du cerfa n° 10443.</p>
      <div className="grille g3" style={{ alignItems: 'end' }}>
        <Champ label="Début de l’exercice" id="bpf-d"><input id="bpf-d" type="date" value={periode.debut} onChange={(e) => setPeriode({ ...periode, debut: e.target.value })} /></Champ>
        <Champ label="Fin de l’exercice" id="bpf-f"><input id="bpf-f" type="date" value={periode.fin} onChange={(e) => setPeriode({ ...periode, fin: e.target.value })} /></Champ>
        <div className="champ"><button className="bouton secondaire" disabled={occupe} onClick={async () => { const r = await agir(() => api.bpfCsv(periode.debut, periode.fin)); if (r) telecharger(r) }}><Download aria-hidden /> Tableur (CSV)</button></div>
      </div>
      <Erreur texte={b.erreur} />
      {b.charge && !b.donnees ? <Chargement /> : b.donnees && (
        <>
          {b.donnees.alertes.map((a) => <div key={a} className="alerte orange"><AlertTriangle aria-hidden /> {a}</div>)}
          <div className="grille g2">
            <div className="defilement" tabIndex={0} role="region" aria-label="Tableau (faire défiler horizontalement si besoin)">
              <table className="cartes-mobile">
                <caption className="legende">Origine des produits ({euros(b.donnees.totalProduits)} HT)</caption>
                <thead><tr><th scope="col">Rubrique</th><th scope="col" className="nombre">Montant HT</th></tr></thead>
                <tbody>{Object.entries(b.donnees.produits).map(([k, v]) => <tr key={k}><th scope="row" data-libelle="Rubrique">{b.donnees.libellesProduits[k]}</th><td className="nombre" data-libelle="Montant HT">{euros(v)}</td></tr>)}</tbody>
              </table>
            </div>
            <div className="defilement" tabIndex={0} role="region" aria-label="Tableau (faire défiler horizontalement si besoin)">
              <table className="cartes-mobile">
                <caption className="legende">Stagiaires ({b.donnees.totalStagiaires}) et heures-stagiaires ({b.donnees.totalHeures})</caption>
                <thead><tr><th scope="col">Catégorie</th><th scope="col" className="nombre">Stagiaires</th><th scope="col" className="nombre">Heures</th></tr></thead>
                <tbody>
                  {Object.entries(b.donnees.stagiaires).map(([k, v]) => <tr key={k}><th scope="row" data-libelle="Catégorie">{b.donnees.libellesStagiaires[k]}</th><td className="nombre" data-libelle="Stagiaires">{v.personnes}</td><td className="nombre" data-libelle="Heures">{v.heures}</td></tr>)}
                  <tr><th scope="row" data-libelle="Catégorie">Sous-traitance reçue (à vérifier)</th><td className="nombre" data-libelle="Stagiaires">{b.donnees.sousTraitees.personnes}</td><td className="nombre" data-libelle="Heures">{b.donnees.sousTraitees.heures}</td></tr>
                </tbody>
              </table>
            </div>
          </div>
          <details style={{ marginTop: 12 }}>
            <summary>Détail des sessions comptées ({b.donnees.detailSessions.length})</summary>
            <ul>{b.donnees.detailSessions.map((s) => <li key={s.id}>{s.intitule} — {s.stagiaires} stagiaire(s), {s.heuresStagiaires} heures-stagiaires</li>)}</ul>
          </details>
        </>
      )}
    </section>
  )
}

/* ---------- Prises en charge OPCO ---------- */
const VIDE_PEC = { formation: '', opco: 'OPCO EP', numero: '', contact: '', dateDepot: '', dateAccord: '', prochaineRelance: '', montantDemande: '', montantAccorde: '', montantPaye: '', subrogation: true, statut: 'a_deposer', note: '' }
function Pec() {
  const d = useCharger(() => Promise.all([api.pec(), api.formations()]))
  const [agir, occupe] = useAction()
  const [edition, setEdition] = useState(null)
  if (d.charge && !d.donnees) return <Chargement />
  if (d.erreur) return <Erreur texte={d.erreur} />
  const [{ dossiers, opco, statuts }, formations] = d.donnees
  const enregistrer = async (e) => {
    e.preventDefault()
    const x = { ...edition }
    for (const k of ['montantDemande', 'montantAccorde', 'montantPaye']) x[k] = x[k] === '' || x[k] == null ? null : Number(x[k])
    const r = await agir(() => (x.id ? api.majPec(x.id, x) : api.creerPec(x)), 'Dossier enregistré.')
    if (r) { setEdition(null); d.recharger() }
  }
  const champ = (k, l, type = 'text', aide) => (
    <Champ label={l} id={'pec-' + k} aide={aide}><input id={'pec-' + k} type={type} step={type === 'number' ? '0.01' : undefined} min={type === 'number' ? 0 : undefined} value={edition[k] ?? ''} onChange={(e) => setEdition({ ...edition, [k]: e.target.value })} /></Champ>
  )
  return (
    <section className="carte">
      <div className="carte-titre">
        <h2><Building aria-hidden /> Demandes de prise en charge (OPCO)</h2>
        <button className="bouton petit" onClick={() => setEdition({ ...VIDE_PEC })}><Plus size={16} aria-hidden /> Nouveau dossier</button>
      </div>
      <p className="aide-texte">Un dossier par formation financée : dépôt (de préférence avant le début de la formation), accord, relances, paiement. Les relances et les dossiers à déposer à moins de 30 jours apparaissent dans « Aujourd’hui ». Les règles de dépôt varient selon l’OPCO et la branche : vérifiez-les sur le site de l’OPCO.</p>
      {dossiers.length ? (
        <div className="defilement" tabIndex={0} role="region" aria-label="Tableau (faire défiler horizontalement si besoin)">
          <table className="cartes-mobile">
            <thead><tr><th scope="col">Formation</th><th scope="col">OPCO</th><th scope="col">Statut</th><th scope="col" className="nombre">Demandé</th><th scope="col" className="nombre">Accordé</th><th scope="col">Relance</th><th scope="col"><span className="visuellement-cache">Actions</span></th></tr></thead>
            <tbody>
              {dossiers.map((p) => (
                <tr key={p.id}>
                  <th scope="row" data-libelle="Formation">{p.intitule}<small className="bloc">{p.client}{p.debut ? ` · début ${dateFr(p.debut)}` : ''}</small></th>
                  <td data-libelle="OPCO">{p.opco}{p.numero ? <small className="bloc">n° {p.numero}</small> : null}</td>
                  <td data-libelle="Statut"><span className={'etiquette ' + ({ accordee: 'vert', payee: 'vert', refusee: 'rouge', a_deposer: 'orange' }[p.statut] || '')}>{statuts[p.statut]}</span></td>
                  <td className="nombre" data-libelle="Demandé">{p.montantDemande != null ? euros(p.montantDemande) : '—'}</td>
                  <td className="nombre" data-libelle="Accordé">{p.montantAccorde != null ? euros(p.montantAccorde) : '—'}{p.resteACharge ? <small className="bloc">reste {euros(p.resteACharge)} au client</small> : null}</td>
                  <td data-libelle="Relance">{p.prochaineRelance ? dateFr(p.prochaineRelance) : '—'}</td>
                  <td data-libelle="Actions"><button className="bouton secondaire petit" onClick={() => setEdition({ ...VIDE_PEC, ...p })} aria-label={'Modifier le dossier ' + p.intitule}><Pencil size={16} aria-hidden /> Modifier</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <p className="vide">Aucun dossier de prise en charge.</p>}
      {edition && (
        <Modale titre={edition.id ? 'Modifier le dossier' : 'Nouveau dossier de prise en charge'} onFermer={() => setEdition(null)}>
          <form onSubmit={enregistrer}>
            <div className="grille g2">
              <Champ label="Formation *" id="pec-formation"><select id="pec-formation" required value={edition.formation} onChange={(e) => setEdition({ ...edition, formation: e.target.value })}><option value="">— choisir —</option>{formations.filter((f) => f.statut !== 'annulee').map((f) => <option key={f.id} value={f.id}>{f.intitule}</option>)}</select></Champ>
              <Champ label="OPCO" id="pec-opco"><select id="pec-opco" value={edition.opco} onChange={(e) => setEdition({ ...edition, opco: e.target.value })}>{opco.map((o) => <option key={o}>{o}</option>)}</select></Champ>
              <Champ label="Statut" id="pec-statut"><select id="pec-statut" value={edition.statut} onChange={(e) => setEdition({ ...edition, statut: e.target.value })}>{Object.entries(statuts).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Champ>
              {champ('numero', 'Numéro de dossier')}
              {champ('contact', 'Contact à l’OPCO (nom, e-mail)', 'text', 'Utilisé pour l’appréciation du financeur (ind. 30).')}
              {champ('dateDepot', 'Date de dépôt', 'date')}
              {champ('dateAccord', 'Date d’accord', 'date')}
              {champ('prochaineRelance', 'Prochaine relance', 'date')}
              {champ('montantDemande', 'Montant demandé (€ HT)', 'number')}
              {champ('montantAccorde', 'Montant accordé (€ HT)', 'number')}
              {champ('montantPaye', 'Montant payé (€)', 'number')}
            </div>
            <label className="case" style={{ marginBottom: 12 }}><input type="checkbox" checked={!!edition.subrogation} onChange={(e) => setEdition({ ...edition, subrogation: e.target.checked })} /> <span>Subrogation de paiement : l’OPCO paie directement l’organisme</span></label>
            <Champ label="Note" id="pec-note"><textarea id="pec-note" maxLength={1000} value={edition.note || ''} onChange={(e) => setEdition({ ...edition, note: e.target.value })} /></Champ>
            <button className="bouton" disabled={occupe}>Enregistrer</button>
          </form>
        </Modale>
      )}
    </section>
  )
}

/* ---------- Facturation électronique ---------- */
function FactureElectronique() {
  const fa = useCharger(() => api.factures())
  const [agir, occupe] = useAction()
  const [controles, setControles] = useState({})
  const controler = async (id) => {
    const r = await agir(() => api.controleCii(id))
    if (r) setControles({ ...controles, [id]: r.problemes })
  }
  const emises = (fa.donnees || []).filter((f) => f.numero)
  return (
    <section className="carte">
      <div className="carte-titre"><h2><FileCode2 aria-hidden /> Facturation électronique</h2><Loi>CGI art. 289 bis (CIBS L.216-36 au 1er janvier 2027) · EN 16931</Loi></div>
      <div className="alerte">
        <div>
          <strong>Calendrier (service-public.gouv.fr, fiche A18953)</strong>
          <ul style={{ margin: '6px 0 0' }}>
            <li>Depuis le <strong>1er septembre 2026</strong> : toutes les entreprises doivent pouvoir <strong>recevoir</strong> des factures électroniques via une plateforme agréée.</li>
            <li>Le <strong>1er septembre 2027</strong> : les TPE-PME devront <strong>émettre</strong> leurs factures entre entreprises sous forme électronique.</li>
            <li>Mairies et administrations : facture déposée sur <strong>Chorus Pro</strong> (cochez « client public » dans la fiche formation et renseignez le SIRET et, si exigé, le code service).</li>
          </ul>
        </div>
      </div>
      <p className="aide-texte">Le Pilotage produit le fichier XML structuré (CII, norme EN 16931) de chaque facture, à déposer sur votre plateforme agréée ou sur Chorus Pro. Formation professionnelle exonérée de TVA : catégorie « E » avec le motif d’exonération. Les codes des notes sont à confirmer avec la plateforme choisie.</p>
      <Erreur texte={fa.erreur} />
      {fa.charge && !fa.donnees ? <Chargement /> : emises.length ? (
        <div className="defilement" tabIndex={0} role="region" aria-label="Tableau (faire défiler horizontalement si besoin)">
          <table className="cartes-mobile">
            <thead><tr><th scope="col">Facture</th><th scope="col">Client</th><th scope="col" className="nombre">Montant</th><th scope="col">Contrôle</th><th scope="col"><span className="visuellement-cache">Actions</span></th></tr></thead>
            <tbody>
              {emises.map((f) => (
                <tr key={f.id}>
                  <th scope="row" data-libelle="Facture">{f.numero}<small className="bloc">{f.date ? dateFr(f.date) : ''}</small></th>
                  <td data-libelle="Client">{f.client?.nom}</td>
                  <td className="nombre" data-libelle="Montant">{euros(f.ttc ?? f.ht)}</td>
                  <td data-libelle="Contrôle">
                    {controles[f.id] === undefined ? '—' : controles[f.id].length ? <ul className="manques-liste">{controles[f.id].map((p) => <li key={p}>{p}</li>)}</ul> : <span className="etiquette vert"><CheckCircle2 size={14} aria-hidden /> prête</span>}
                  </td>
                  <td data-libelle="Actions">
                    <div className="boutons">
                      <button className="bouton secondaire petit" disabled={occupe} onClick={() => controler(f.id)}>Contrôler</button>
                      <button className="bouton petit" disabled={occupe} onClick={async () => { const r = await agir(() => api.cii(f.id)); if (r) telecharger(r) }}><Download size={16} aria-hidden /> XML</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <p className="vide">Aucune facture émise.</p>}
    </section>
  )
}

const ONGLETS = [['bpf', 'Bilan pédagogique et financier'], ['opco', 'Prises en charge OPCO'], ['facture', 'Facture électronique']]

export default function Administratif({ cible }) {
  const [onglet, setOnglet] = useState(ONGLETS.some(([k]) => k === cible) ? cible : 'bpf')
  return (
    <>
      <div className="entete">
        <div><h1>Administratif</h1><div className="filet-or" /><p>Déclarations annuelles, financements et factures électroniques.</p></div>
        <Ecouter libelle="Écouter la page" petit={false} />
      </div>
      <div className="onglets" role="tablist" aria-label="Administratif">
        {ONGLETS.map(([k, t]) => <button key={k} role="tab" aria-selected={onglet === k} onClick={() => setOnglet(k)}>{t}</button>)}
      </div>
      {onglet === 'bpf' && <Bpf />}
      {onglet === 'opco' && <Pec />}
      {onglet === 'facture' && <FactureElectronique />}
    </>
  )
}
