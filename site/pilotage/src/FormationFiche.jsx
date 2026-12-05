import { useState } from 'react'
import { Copy } from 'lucide-react'
import { plusJours } from './api.js'
import { Champ } from './ui.jsx'

/** Journées ouvrées entre deux dates, horaires VIDES : ils ne sont jamais supposés. */
export function journees(debut, fin, existantes = []) {
  if (!debut) return []
  const parDate = Object.fromEntries(existantes.map((j) => [j.date, j]))
  const out = []
  for (let d = debut; d <= (fin || debut) && out.length < 120; d = plusJours(d, 1)) {
    const js = new Date(d + 'T12:00:00Z').getUTCDay()
    if (js !== 0 && js !== 6) out.push(parDate[d] || { date: d, debut: '', fin: '', pauses: '' })
  }
  return out
}

const VIDE = { intitule: '', type: 'continue', financement: 'entreprise', modalite: 'presentiel', debut: '', fin: '', lieu: '', lienVisio: '', heures: '', tarif: { unite: 'heure', montant: '' }, client: { nom: '', contact: '', email: '', adresse: '', siret: '', public: false, chorus: { siret: '', codeService: '', engagement: '' } }, contenu: '', moyens: '', prerequis: '', materiel: '', modalitesEvaluation: '', tauxDistanciel: '', effectif: '', inscription: { ouverte: false, places: '' }, centre: null, marqueBlanche: false, contrat: { reference: '', paye: null }, jours: [], objectifs: [] }

/** Formulaire de création / modification d'une session de formation. */
export default function FormationFiche({ initiale, referentiels, onEnregistrer, occupe }) {
  const [f, setF] = useState(() => ({ ...VIDE, ...initiale, tarif: { ...VIDE.tarif, ...initiale?.tarif }, client: { ...VIDE.client, ...initiale?.client, chorus: { ...VIDE.client.chorus, ...initiale?.client?.chorus } }, inscription: { ...VIDE.inscription, ...initiale?.inscription }, contrat: { ...VIDE.contrat, ...initiale?.contrat } }))
  const maj = (k, v) => setF((x) => ({ ...x, [k]: v }))
  const sousTraitance = f.type === 'sous-traitance' || f.financement === 'donneur-ordre'
  const jours = journees(f.debut, f.fin, f.jours)
  const majJour = (i, k, v) => maj('jours', jours.map((j, n) => (n === i ? { ...j, [k]: v } : j)))
  const copierPartout = () => maj('jours', jours.map((j) => ({ ...j, debut: jours[0].debut, fin: jours[0].fin, pauses: jours[0].pauses })))
  const incomplets = jours.filter((j) => !j.absente && (!j.debut || !j.fin)).length

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        onEnregistrer({ ...f, jours, heures: f.heures === '' ? undefined : Number(f.heures), tauxDistanciel: f.modalite === 'mixte' ? (f.tauxDistanciel === '' || f.tauxDistanciel == null ? null : Number(f.tauxDistanciel)) : f.modalite === 'distanciel' ? 100 : 0, effectif: f.effectif === '' || f.effectif == null ? undefined : Number(f.effectif), inscription: { ouverte: !!f.inscription.ouverte, places: Number(f.inscription.places) || 0 }, tarif: { unite: f.tarif.unite, montant: Number(f.tarif.montant) || 0 }, objectifs: typeof f.objectifs === 'string' ? f.objectifs.split('\n') : f.objectifs })
      }}
    >
      <div className="grille g2">
        <Champ label="Intitulé de la formation *" id="ff-int"><input id="ff-int" type="text" required value={f.intitule} onChange={(e) => maj('intitule', e.target.value)} /></Champ>
        <Champ label="Type de formation" id="ff-type" aide={referentiels.types?.[f.type]?.aide}>
          <select id="ff-type" value={f.type} onChange={(e) => maj('type', e.target.value)}>
            {Object.entries(referentiels.types || {}).map(([k, v]) => <option key={k} value={k}>{typeof v === 'string' ? v : v.libelle}</option>)}
          </select>
        </Champ>
        <Champ label="Financement" id="ff-fin">
          <select id="ff-fin" value={f.financement} onChange={(e) => maj('financement', e.target.value)}>
            {Object.entries(referentiels.financements || {}).map(([k, v]) => <option key={k} value={k}>{typeof v === 'string' ? v : v.libelle}</option>)}
          </select>
        </Champ>
        <Champ label="Modalité" id="ff-mod">
          <select id="ff-mod" value={f.modalite} onChange={(e) => maj('modalite', e.target.value)}>
            {Object.entries(referentiels.modalites || {}).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </Champ>
        <Champ label="Premier jour" id="ff-deb"><input id="ff-deb" type="date" value={f.debut || ''} onChange={(e) => setF((x) => ({ ...x, debut: e.target.value, fin: x.fin && x.fin >= e.target.value ? x.fin : e.target.value }))} /></Champ>
        <Champ label="Dernier jour" id="ff-fin2"><input id="ff-fin2" type="date" min={f.debut} value={f.fin || ''} onChange={(e) => maj('fin', e.target.value)} /></Champ>
        <Champ label="Lieu" id="ff-lieu" aide="Hôtel, salle, adresse de l’entreprise…"><input id="ff-lieu" type="text" value={f.lieu} onChange={(e) => maj('lieu', e.target.value)} /></Champ>
        {f.modalite !== 'presentiel' && (
          <Champ label="Lien Google Meet" id="ff-meet" aide="Format https://meet.google.com/abc-defg-hij"><input id="ff-meet" type="text" inputMode="url" value={f.lienVisio} onChange={(e) => maj('lienVisio', e.target.value)} pattern="https://meet\.google\.com/[a-z\-]+" /></Champ>
        )}
      </div>

      {jours.length > 0 && (
        <fieldset className="carte" style={{ margin: '6px 0 18px' }}>
          <legend style={{ fontWeight: 700, color: 'var(--bleu)' }}>Horaires et pauses de chaque journée</legend>
          {incomplets > 0 && <div className="alerte orange" role="note">{incomplets} journée(s) sans horaires : ils ne sont jamais devinés. Saisis-les (ou coche « pas de cours »).</div>}
          <div className="defilement" tabIndex={0} role="region" aria-label="Tableau (faire défiler horizontalement si besoin)">
            <table>
              <thead><tr><th>Jour</th><th>Début</th><th>Fin</th><th>Pauses (ex. 10:15-10:30,12:00-13:00)</th><th>Pas de cours</th></tr></thead>
              <tbody>
                {jours.map((j, i) => (
                  <tr key={j.date}>
                    <td style={{ whiteSpace: 'nowrap' }}>{new Date(j.date + 'T12:00:00Z').toLocaleDateString('fr-FR', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' })}</td>
                    <td><input aria-label={`Début le ${j.date}`} type="time" value={j.debut} onChange={(e) => majJour(i, 'debut', e.target.value)} /></td>
                    <td><input aria-label={`Fin le ${j.date}`} type="time" value={j.fin} onChange={(e) => majJour(i, 'fin', e.target.value)} /></td>
                    <td><input aria-label={`Pauses le ${j.date}`} type="text" value={j.pauses} placeholder="12:00-13:00" onChange={(e) => majJour(i, 'pauses', e.target.value)} /></td>
                    <td><input aria-label={`Pas de cours le ${j.date}`} type="checkbox" className="case" checked={!!j.absente} onChange={(e) => majJour(i, 'absente', e.target.checked)} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {jours.length > 1 && <button type="button" className="bouton secondaire petit" style={{ marginTop: 10 }} onClick={copierPartout}><Copy size={16} /> Copier les horaires du 1er jour sur tous les jours</button>}
        </fieldset>
      )}

      <div className="grille g3">
        <Champ label="Tarif" id="ff-tu">
          <select id="ff-tu" value={f.tarif.unite} onChange={(e) => maj('tarif', { ...f.tarif, unite: e.target.value })}>
            <option value="heure">par heure</option><option value="jour">par jour</option><option value="forfait">forfait</option><option value="stagiaire">par stagiaire</option>
          </select>
        </Champ>
        <Champ label="Montant (€ HT)" id="ff-tm" aide="Taux du centre ou du client, repris sur la facture"><input id="ff-tm" type="number" min="0" step="0.01" value={f.tarif.montant} onChange={(e) => maj('tarif', { ...f.tarif, montant: e.target.value })} /></Champ>
        <Champ label="Durée prévue (heures)" id="ff-h" aide="Facultatif si les horaires sont saisis"><input id="ff-h" type="number" min="0" step="0.5" value={f.heures ?? ''} onChange={(e) => maj('heures', e.target.value)} /></Champ>
      </div>

      <fieldset className="carte" style={{ margin: '6px 0 18px' }}>
        <legend style={{ fontWeight: 700, color: 'var(--bleu)' }}>Programme : repris dans la convention, le contrat et le livret</legend>
        <p className="aide-texte">Mentions obligatoires de la convention (art. D.6353-1) et du contrat avec un particulier (art. L.6353-4). Ce qui reste vide apparaît « à compléter » sur le document, jamais inventé.</p>
        <Champ label="Contenu / programme de l’action" id="ff-contenu" aide="Une partie par ligne (ex. « Module 1 — Écoute active »)."><textarea id="ff-contenu" maxLength={4000} value={f.contenu} onChange={(e) => maj('contenu', e.target.value)} /></Champ>
        <div className="grille g2">
          <Champ label="Moyens pédagogiques et techniques" id="ff-moyens" aide="Salle, vidéoprojecteur, supports remis, plateforme…"><textarea id="ff-moyens" maxLength={4000} value={f.moyens} onChange={(e) => maj('moyens', e.target.value)} /></Champ>
          <Champ label="Prérequis (niveau de connaissances préalables)" id="ff-prer" aide="« Aucun » est une réponse valable : écris-la."><textarea id="ff-prer" maxLength={4000} value={f.prerequis} onChange={(e) => maj('prerequis', e.target.value)} /></Champ>
          <Champ label="Modalités d’évaluation des acquis" id="ff-meval" aide="Quiz, mise en situation, grille critériée…"><input id="ff-meval" type="text" maxLength={600} value={f.modalitesEvaluation} onChange={(e) => maj('modalitesEvaluation', e.target.value)} /></Champ>
          <Champ label="Matériel à apporter (convocation)" id="ff-mat"><input id="ff-mat" type="text" maxLength={600} value={f.materiel} onChange={(e) => maj('materiel', e.target.value)} /></Champ>
          {f.modalite === 'mixte' && <Champ label="Part de distanciel (%) *" id="ff-taux" aide="Obligatoire sur la convention d’une formation mixte."><input id="ff-taux" type="number" min="0" max="100" value={f.tauxDistanciel ?? ''} onChange={(e) => maj('tauxDistanciel', e.target.value)} /></Champ>}
          <Champ label="Effectif maximum" id="ff-eff"><input id="ff-eff" type="number" min="0" max="500" value={f.effectif ?? ''} onChange={(e) => maj('effectif', e.target.value)} /></Champ>
        </div>
        {f.type === 'inter' && !f.marqueBlanche && (
          <div className="grille g2">
            <label className="case"><input type="checkbox" checked={!!f.inscription.ouverte} onChange={(e) => maj('inscription', { ...f.inscription, ouverte: e.target.checked })} /> <span>Ouvrir les <strong>inscriptions en ligne</strong> (chaque demande attend ton accord)</span></label>
            <Champ label="Places ouvertes" id="ff-places"><input id="ff-places" type="number" min="0" max="500" value={f.inscription.places} onChange={(e) => maj('inscription', { ...f.inscription, places: e.target.value })} /></Champ>
          </div>
        )}
      </fieldset>

      <div className="grille g3">
        <Champ label={sousTraitance ? 'Entreprise des stagiaires' : 'Client à facturer'} id="ff-cn"><input id="ff-cn" type="text" value={f.client.nom} onChange={(e) => maj('client', { ...f.client, nom: e.target.value })} /></Champ>
        <Champ label="Contact (Prénom Nom)" id="ff-cc" aide="Sans nom : « Madame, Monsieur »"><input id="ff-cc" type="text" value={f.client.contact} onChange={(e) => maj('client', { ...f.client, contact: e.target.value })} /></Champ>
        <Champ label="E-mail de facturation" id="ff-ce"><input id="ff-ce" type="email" value={f.client.email} onChange={(e) => maj('client', { ...f.client, email: e.target.value })} /></Champ>
      </div>
      <div className="grille g2">
        <Champ label="Adresse du client" id="ff-cadr" aide="Obligatoire sur la convention et la facture électronique (rue, code postal, ville)."><input id="ff-cadr" type="text" value={f.client.adresse} onChange={(e) => maj('client', { ...f.client, adresse: e.target.value })} /></Champ>
        <Champ label="SIRET du client" id="ff-csiret" aide="14 chiffres : identifie le client dans la facture électronique."><input id="ff-csiret" type="text" inputMode="numeric" value={f.client.siret} onChange={(e) => maj('client', { ...f.client, siret: e.target.value })} /></Champ>
      </div>
      <label className="case" style={{ marginBottom: 12 }}>
        <input type="checkbox" checked={!!f.client.public} onChange={(e) => maj('client', { ...f.client, public: e.target.checked })} />
        <span>Client public (mairie, administration) : facture déposée sur <strong>Chorus Pro</strong></span>
      </label>
      {f.client.public && (
        <div className="grille g3">
          <Champ label="SIRET Chorus Pro *" id="ff-chs"><input id="ff-chs" type="text" inputMode="numeric" value={f.client.chorus.siret} onChange={(e) => maj('client', { ...f.client, chorus: { ...f.client.chorus, siret: e.target.value } })} /></Champ>
          <Champ label="Code service" id="ff-chc" aide="Si la collectivité l’exige"><input id="ff-chc" type="text" value={f.client.chorus.codeService} onChange={(e) => maj('client', { ...f.client, chorus: { ...f.client.chorus, codeService: e.target.value } })} /></Champ>
          <Champ label="N° d’engagement (bon de commande)" id="ff-che"><input id="ff-che" type="text" value={f.client.chorus.engagement} onChange={(e) => maj('client', { ...f.client, chorus: { ...f.client.chorus, engagement: e.target.value } })} /></Champ>
        </div>
      )}
      {sousTraitance && (
        <div className="grille g3">
          <Champ label="Centre donneur d’ordre (facturé)" id="ff-ctn"><input id="ff-ctn" type="text" value={f.centre?.nom || ''} onChange={(e) => maj('centre', { ...f.centre, nom: e.target.value })} /></Champ>
          <Champ label="Contact du centre" id="ff-ctc"><input id="ff-ctc" type="text" value={f.centre?.contact || ''} onChange={(e) => maj('centre', { ...f.centre, contact: e.target.value })} /></Champ>
          <Champ label="E-mail du centre" id="ff-cte"><input id="ff-cte" type="email" value={f.centre?.email || ''} onChange={(e) => maj('centre', { ...f.centre, email: e.target.value })} /></Champ>
        </div>
      )}
      <div className="grille g2">
        <Champ label="Référence du contrat / de la convention" id="ff-cr"><input id="ff-cr" type="text" value={f.contrat.reference} onChange={(e) => maj('contrat', { ...f.contrat, reference: e.target.value })} /></Champ>
        <Champ label="Le contrat a-t-il été payé ?" id="ff-cp" aide="Croisé automatiquement avec les factures : je te reposerai la question tant que ce n’est pas réglé.">
          <select id="ff-cp" value={f.contrat.paye === true ? 'oui' : f.contrat.paye === false ? 'non' : ''} onChange={(e) => maj('contrat', { ...f.contrat, paye: e.target.value === 'oui' ? true : e.target.value === 'non' ? false : null })}>
            <option value="">Je ne sais pas encore</option><option value="oui">Oui, payé</option><option value="non">Non</option>
          </select>
        </Champ>
      </div>
      <Champ label="Objectifs pédagogiques (un par ligne)" id="ff-obj" aide="Repris dans l’évaluation à chaud et à froid. Le séquençage peut les remplir pour toi.">
        <textarea id="ff-obj" value={Array.isArray(f.objectifs) ? f.objectifs.join('\n') : f.objectifs} onChange={(e) => maj('objectifs', e.target.value)} />
      </Champ>
      <label className="case" style={{ marginBottom: 16 }}>
        <input type="checkbox" checked={f.marqueBlanche} onChange={(e) => maj('marqueBlanche', e.target.checked)} />
        <span>Formation réalisée pour un autre centre (marque blanche) : <strong>aucune trace de YEBA FORMATIONS</strong> sur les documents, questionnaires et téléphones des stagiaires, et aucun témoignage publié.</span>
      </label>
      <button className="bouton" disabled={occupe}>Enregistrer</button>
    </form>
  )
}
