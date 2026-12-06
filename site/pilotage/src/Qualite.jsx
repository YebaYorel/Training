import { RevueTrimestrielle, VeilleAuto } from './RevueVeille.jsx'
import { useState } from 'react'
import { ShieldCheck, Plus, Pencil, Trash2, FileText, Lightbulb, ArrowRightCircle, AlertTriangle } from 'lucide-react'
import { api, dateFr, ouvrirDocument, urlRegistre } from './api.js'
import { Chargement, Champ, Erreur, Loi, Modale, useAction, useCharger } from './ui.jsx'
import { Ecouter } from './Accessibilite.jsx'

/* Champs de chaque registre, tels que le moteur les accepte (serveur/pilotage/qualite.mjs). */
const CHAMPS = {
  reclamation: [
    ['date', 'Date de réception', 'date'],
    ['origine', 'Origine', 'choix', { stagiaire: 'Stagiaire', entreprise: 'Entreprise', financeur: 'Financeur', formateur: 'Formateur', autre: 'Autre' }],
    ['formation', 'Formation concernée', 'formation'],
    ['objet', 'Objet *', 'texte'],
    ['description', 'Description (uniquement ce qui est utile pour répondre)', 'long'],
    ['reponse', 'Réponse apportée', 'long'],
    ['dateReponse', 'Date de la réponse', 'date'],
    ['statut', 'Statut', 'choix', { ouverte: 'Ouverte', en_cours: 'En cours', traitee: 'Traitée', close: 'Close' }],
  ],
  amelioration: [
    ['date', 'Date', 'date'],
    ['source', 'Source', 'choix', { reclamation: 'Réclamation', evaluation: 'Évaluation', audit: 'Audit', veille: 'Veille', formateur: 'Formateur', autre: 'Autre' }],
    ['constat', 'Constat *', 'long'],
    ['action', 'Action décidée *', 'long'],
    ['echeance', 'Échéance', 'date'],
    ['statut', 'Statut', 'choix', { prevue: 'Prévue', en_cours: 'En cours', realisee: 'Réalisée', abandonnee: 'Abandonnée' }],
    ['efficacite', 'Mesure de l’efficacité (une fois réalisée)', 'long'],
  ],
  veille: [
    ['date', 'Date', 'date'],
    ['categorie', 'Type de veille', 'choix', { legale: 'Légale et réglementaire (ind. 23)', metiers: 'Métiers et compétences (ind. 24)', pedagogique: 'Pédagogique (ind. 25)', technologique: 'Technologique (ind. 25)', handicap: 'Handicap et accessibilité (ind. 26)' }],
    ['titre', 'Titre *', 'texte'],
    ['source', 'Source (lien https ou référence)', 'texte'],
    ['resume', 'Résumé', 'long'],
    ['impact', 'Impact sur nos formations', 'long'],
    ['action', 'Action prévue', 'long'],
  ],
  handicap: [
    ['date', 'Date de la demande', 'date'],
    ['formation', 'Formation', 'formation'],
    ['reference', 'Référence de la personne * (initiales ou pseudonyme, jamais le nom)', 'texte'],
    ['besoin', 'Besoin d’aménagement exprimé * (jamais la nature du handicap)', 'long'],
    ['amenagement', 'Aménagement mis en place', 'long'],
    ['partenaire', 'Partenaire mobilisé (Agefiph, Cap emploi, Ressource handicap formation…)', 'texte'],
    ['statut', 'Statut', 'choix', { demande: 'Demandé', en_place: 'En place', non_realisable: 'Non réalisable', close: 'Clos' }],
    ['consentement', 'La personne a donné son accord pour que sa demande soit notée', 'case'],
  ],
  abandon: [
    ['date', 'Date', 'date'],
    ['formation', 'Formation *', 'formation'],
    ['type', 'Type', 'choix', { absence: 'Absence', retard: 'Retard', abandon: 'Abandon' }],
    ['motif', 'Catégorie de motif', 'choix', { personnel: 'Personnel', professionnel: 'Professionnel', financement: 'Financement', contenu: 'Contenu de la formation', organisation: 'Organisation', non_communique: 'Non communiqué' }],
    ['relance', 'Date de relance', 'date'],
    ['issue', 'Issue', 'choix', { en_attente: 'En attente', reprise: 'Reprise', report: 'Report', abandon_definitif: 'Abandon définitif' }],
    ['note', 'Note (sans information de santé)', 'long'],
  ],
}
const AIDES = {
  reclamation: 'Toute insatisfaction exprimée par écrit ou à l’oral. Une réclamation ne se supprime pas : elle se clôt. Transformez-la en action d’amélioration.',
  amelioration: 'Ce que vous changez à la suite des évaluations, réclamations, audits et de la veille, avec la preuve que cela a marché.',
  veille: 'Une ligne par information utile (texte de loi, évolution d’un métier, méthode pédagogique, outil) et ce que vous en faites.',
  handicap: 'RGPD, article 9 : la nature du handicap est une donnée de santé. On note seulement le besoin et l’aménagement, sous un pseudonyme, avec l’accord de la personne.',
  abandon: 'Absences, retards et abandons, avec la relance faite. Le motif est une catégorie : aucun détail de santé.',
}
const ONGLETS = ['reclamation', 'amelioration', 'veille', 'handicap', 'abandon']

function Formulaire({ nature, initiale = {}, formations, onEnregistrer, occupe }) {
  const [x, setX] = useState(initiale)
  return (
    <form onSubmit={(e) => { e.preventDefault(); onEnregistrer(x) }}>
      <div className="grille g2">
        {CHAMPS[nature].map(([k, l, t, opts]) => {
          const id = `reg-${nature}-${k}`
          if (t === 'case') return <label key={k} className="case" style={{ gridColumn: '1 / -1' }}><input type="checkbox" checked={x[k] === true} onChange={(e) => setX({ ...x, [k]: e.target.checked })} /> <span>{l}</span></label>
          const commun = { id, value: x[k] ?? '', onChange: (e) => setX({ ...x, [k]: e.target.value }) }
          return (
            <div key={k} style={t === 'long' ? { gridColumn: '1 / -1' } : undefined}>
              <Champ label={l} id={id}>
                {t === 'long' ? <textarea {...commun} maxLength={2000} /> : t === 'date' ? <input type="date" {...commun} /> : t === 'choix' ? (
                  <select {...commun}>{Object.entries(opts).map(([v, lib]) => <option key={v} value={v}>{lib}</option>)}</select>
                ) : t === 'formation' ? (
                  <select {...commun}><option value="">— aucune —</option>{formations.map((f) => <option key={f.id} value={f.id}>{f.intitule}{f.debut ? ` (${dateFr(f.debut, { day: 'numeric', month: 'short', year: 'numeric' })})` : ''}</option>)}</select>
                ) : <input type="text" maxLength={200} {...commun} />}
              </Champ>
            </div>
          )
        })}
      </div>
      <button className="bouton" disabled={occupe}>Enregistrer</button>
    </form>
  )
}

function Registre({ nature, infos, formations, rechargerSynthese }) {
  const liste = useCharger(() => api.registre(nature), [nature])
  const [agir, occupe] = useAction()
  const [edition, setEdition] = useState(null)
  const enregistrer = async (x) => {
    const r = await agir(() => (edition?.id ? api.majRegistre(edition.id, x) : api.ajouterRegistre(nature, x)), 'Registre mis à jour.')
    if (r) { setEdition(null); liste.recharger(); rechargerSynthese() }
  }
  const titreFormation = (id) => formations.find((f) => f.id === id)?.intitule || ''
  const libelle = (k, v) => CHAMPS[nature].find((c) => c[0] === k)?.[3]?.[v] || v
  return (
    <section className="carte" aria-labelledby={'titre-' + nature}>
      <div className="carte-titre">
        <h2 id={'titre-' + nature}>{infos.titre}</h2>
        <div className="boutons">
          <Loi>Qualiopi ind. {infos.indicateurs.join(', ')}</Loi>
          <button className="bouton secondaire petit" onClick={() => ouvrirDocument(urlRegistre(nature))}><FileText size={16} aria-hidden /> Registre imprimable</button>
          <button className="bouton petit" onClick={() => setEdition({})}><Plus size={16} aria-hidden /> Ajouter</button>
        </div>
      </div>
      <p className="aide-texte">{AIDES[nature]}</p>
      <Erreur texte={liste.erreur} />
      {liste.charge && !liste.donnees ? <Chargement /> : liste.donnees?.length ? (
        <ul className="liste-registre">
          {liste.donnees.map((r) => (
            <li key={r.id}>
              <div>
                <strong>{r.objet || r.titre || r.constat?.slice(0, 120) || r.besoin?.slice(0, 120) || libelle('type', r.type)}</strong>
                <div className="meta">
                  <span>{dateFr(r.date, { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                  {r.statut && <span className={'etiquette ' + (['close', 'traitee', 'realisee', 'en_place'].includes(r.statut) ? 'vert' : ['ouverte', 'demande', 'prevue'].includes(r.statut) ? 'orange' : '')}>{libelle('statut', r.statut)}</span>}
                  {r.categorie && <span className="etiquette">{libelle('categorie', r.categorie)}</span>}
                  {r.issue && <span className="etiquette">{libelle('issue', r.issue)}</span>}
                  {r.formation && <span>{titreFormation(r.formation)}</span>}
                  {r.echeance && <span>échéance {dateFr(r.echeance, { day: 'numeric', month: 'short' })}</span>}
                  {r.action && nature === 'reclamation' && <span className="etiquette vert">action liée</span>}
                </div>
              </div>
              <div className="boutons">
                {nature === 'reclamation' && !r.action && <button className="bouton secondaire petit" disabled={occupe} onClick={async () => (await agir(() => api.versAmelioration(r.id), 'Action d’amélioration créée : complétez-la dans le plan d’amélioration.')) && (liste.recharger(), rechargerSynthese())}><ArrowRightCircle size={16} aria-hidden /> Créer l’action</button>}
                <button className="bouton secondaire petit" onClick={() => setEdition(r)} aria-label={'Modifier ' + (r.objet || r.titre || 'l’entrée')}><Pencil size={16} aria-hidden /> Modifier</button>
                {infos.supprimable && <button className="bouton danger petit" disabled={occupe} aria-label="Supprimer l’entrée" onClick={async () => confirm('Supprimer cette entrée ?') && (await agir(() => api.supprimerRegistre(r.id), 'Entrée supprimée.')) && (liste.recharger(), rechargerSynthese())}><Trash2 size={16} aria-hidden /></button>}
              </div>
            </li>
          ))}
        </ul>
      ) : <p className="vide">Rien d’enregistré pour l’instant.</p>}
      {edition && (
        <Modale titre={`${edition.id ? 'Modifier' : 'Ajouter'} — ${infos.titre}`} onFermer={() => setEdition(null)}>
          {nature === 'handicap' && <div className="alerte orange"><AlertTriangle aria-hidden /> Jamais de diagnostic ni de nature du handicap : seulement le besoin (« supports en gros caractères », « pauses plus fréquentes »). <Loi>RGPD art. 9</Loi></div>}
          <Formulaire nature={nature} initiale={edition} formations={formations} occupe={occupe} onEnregistrer={enregistrer} />
        </Modale>
      )}
    </section>
  )
}

export default function Qualite() {
  const q = useCharger(() => Promise.all([api.qualite(), api.formations()]))
  const [onglet, setOnglet] = useState('reclamation')
  const [agir, occupe] = useAction()
  if (q.charge && !q.donnees) return <Chargement />
  if (q.erreur) return <Erreur texte={q.erreur} />
  const [{ synthese: s, natures, suggestions }, formations] = q.donnees
  const veilleMax = Object.values(s.veille).filter(Boolean).sort().pop()
  return (
    <>
      <div className="entete">
        <div><h1>Qualité</h1><div className="filet-or" /><p>Les registres que l’auditeur Qualiopi demande, tenus au fil de l’eau.</p></div>
        <Ecouter libelle="Écouter la page" petit={false} />
      </div>
      <div className="grille g4" style={{ marginBottom: 18 }}>
        <div className="carte chiffre"><small>Réclamations ouvertes</small><strong>{s.reclamationsOuvertes}</strong><span>ind. 31</span></div>
        <div className="carte chiffre"><small>Actions en retard</small><strong>{s.actionsEnRetard}</strong><span>ind. 32</span></div>
        <div className="carte chiffre"><small>Dernière veille</small><strong style={{ fontSize: '1.3rem' }}>{veilleMax ? dateFr(veilleMax, { day: 'numeric', month: 'short', year: 'numeric' }) : 'jamais'}</strong><span>ind. 23 à 25</span></div>
        <div className="carte chiffre"><small>Aménagements handicap</small><strong>{s.handicap}</strong><span>ind. 26</span></div>
      </div>
      {suggestions.length > 0 && (
        <section className="carte">
          <div className="carte-titre"><h2><Lightbulb aria-hidden /> Pistes d’amélioration repérées</h2><Loi>ind. 30 → 32</Loi></div>
          <p className="aide-texte">Tirées des évaluations (points sous 80 % de satisfaction) et des réclamations sans action. Rien n’est créé sans vous.</p>
          <ul className="liste-registre">
            {suggestions.map((x) => (
              <li key={x.sourceRef}>
                <div><strong>{x.constat}</strong><div className="meta"><span className="etiquette">{x.source === 'evaluation' ? 'évaluation' : 'réclamation'}</span></div></div>
                <button className="bouton secondaire petit" disabled={occupe} onClick={async () => {
                  const action = prompt('Action d’amélioration décidée :')
                  if (action?.trim()) (await agir(() => api.ajouterRegistre('amelioration', { ...x, action }), 'Action ajoutée au plan d’amélioration.')) && q.recharger()
                }}><Plus size={16} aria-hidden /> Décider une action</button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <RevueTrimestrielle />
      <VeilleAuto onMaj={q.recharger} />
      <div className="onglets" role="tablist" aria-label="Registres">
        {ONGLETS.map((k) => <button key={k} role="tab" aria-selected={onglet === k} onClick={() => setOnglet(k)}>{natures[k].titre}</button>)}
      </div>
      <Registre key={onglet} nature={onglet} infos={natures[onglet]} formations={formations} rechargerSynthese={q.recharger} />
      <p className="aide-texte"><ShieldCheck size={16} aria-hidden /> Chaque ajout et chaque modification est inscrit au journal de preuves chaîné. Durée de conservation conseillée : la durée du cycle de certification (3 ans) puis archivage. <Loi>RGPD art. 5.1.e</Loi></p>
    </>
  )
}
