import { useEffect, useState } from 'react'
import { Building2, Globe, MessageSquareQuote, Plug, EyeOff, Eye, QrCode, Download, RefreshCw, Landmark, Accessibility, ScrollText } from 'lucide-react'
import { api, qrPng, qrSvg } from './api.js'
import { Chargement, Erreur, Champ, useAction, useCharger, Loi } from './ui.jsx'

const INDICATEURS = {
  satisfaction: 'Taux de satisfaction (évaluation à chaud)',
  recommandation: 'Taux de recommandation',
  objectifsAtteints: 'Objectifs pédagogiques atteints',
  reussite: 'Réussite aux évaluations des acquis (quiz)',
  miseEnPratique: 'Mise en pratique à 30 jours (évaluation à froid)',
  stagiaires: 'Nombre de stagiaires formés',
}

/* QR général : le même dans tous les supports YEBA (jamais en marque blanche : utiliser alors le QR de la formation) */
function QrGeneral() {
  const p = useCharger(() => api.porteGenerale())
  const [agir, occupe] = useAction()
  if (!p.donnees) return null
  const renouveler = async () => confirm('Renouveler le QR général ? Tous les anciens QR imprimés ou collés dans vos supports cesseront de fonctionner.') && (await agir(() => api.renouvelerPorte(), 'Nouveau QR créé : remplacez-le dans vos supports.')) && p.recharger()
  return (
    <section className="carte">
      <div className="carte-titre"><h2><QrCode aria-hidden /> QR général de la salle</h2></div>
      <div className="porte">
        <img className="qr-moyen" src={qrSvg(p.donnees.lien)} alt="QR code général de la salle" />
        <div>
          <p>À placer <strong>une fois pour toutes</strong> dans votre modèle PowerPoint YEBA : il ouvre la dernière salle en direct lancée, sinon le dernier questionnaire choisi « Via le QR », sinon une page d’attente.</p>
          <p>Ouvre en ce moment : <strong>{p.donnees.salle ? `la salle ${p.donnees.salle}` : p.donnees.cible || 'la page d’attente'}</strong> · version {p.donnees.version}</p>
          <div className="boutons">
            <a className="bouton petit" href={qrPng(p.donnees.lien, 'qr-salle-yeba')} download><Download size={16} /> Image PNG</a>
            <button className="bouton secondaire petit" disabled={occupe} onClick={renouveler}><RefreshCw size={16} /> Renouveler (si le QR a fuité)</button>
          </div>
          <small style={{ color: 'var(--gris)' }}>Deux formations en même temps ? Utilisez plutôt le QR de chaque formation, pour ne pas mélanger les groupes.</small>
        </div>
      </div>
    </section>
  )
}

export default function Reglages({ services }) {
  const r = useCharger(() => Promise.all([api.reglages(), fetch('/p/api/site').then((x) => x.json())]))
  const [agir, occupe] = useAction()
  const [v, setV] = useState(null)
  useEffect(() => { if (r.donnees) setV(r.donnees[0]) }, [r.donnees])
  if (!v) return r.erreur ? <Erreur texte={r.erreur} /> : <Chargement />
  const site = r.donnees[1]
  const masques = new Set(v.publication.masques || [])
  const basculer = (id) => setV({ ...v, publication: { ...v.publication, masques: masques.has(id) ? [...masques].filter((x) => x !== id) : [...masques, id] } })
  const enregistrer = async () => (await agir(() => api.majReglages(v), 'Réglages enregistrés.')) && r.recharger()
  return (
    <>
      <div className="entete"><div><h1>Réglages</h1><div className="filet-or" /></div><button className="bouton" disabled={occupe} onClick={enregistrer}>Enregistrer</button></div>
      <QrGeneral />
      <section className="carte">
        <div className="carte-titre"><h2><Building2 aria-hidden /> Mentions des factures et devis</h2></div>
        <div className="grille g2">
          {[['nom', 'Raison sociale'], ['adresse', 'Adresse du siège *'], ['email', 'E-mail de contact et de facturation (une adresse qui fonctionne)'], ['iban', 'IBAN (affiché sur les factures)'], ['siret', 'SIRET'], ['nda', 'Déclaration d’activité'], ['qualiopi', 'Certificat Qualiopi']].map(([k, l]) => (
            <Champ key={k} label={l} id={'rg-' + k}><input id={'rg-' + k} type="text" value={v.vendeur[k] || ''} onChange={(e) => setV({ ...v, vendeur: { ...v.vendeur, [k]: e.target.value } })} /></Champ>
          ))}
          <Champ label="Délai de paiement (jours)" id="rg-delai" aide="30 jours maximum par défaut entre professionnels (c. com. L.441-10)."><input id="rg-delai" type="number" min="0" max="60" value={v.delaiPaiementJours} onChange={(e) => setV({ ...v, delaiPaiementJours: Number(e.target.value) })} /></Champ>
        </div>
      </section>
      <section className="carte">
        <div className="carte-titre"><h2><Landmark aria-hidden /> Organisme de formation : mentions des documents de session</h2><Loi>Art. D.6353-1, L.6353-4, L.6352-1 c. trav.</Loi></div>
        <p className="aide-texte">Repris dans la convention, le contrat, la convocation, le livret d’accueil, l’attestation et le certificat de réalisation. Un champ vide apparaît « à compléter » sur le document et bloque son envoi.</p>
        <div className="grille g2">
          {[['representant', 'Représentant légal (Prénom NOM) *', 'Signe la convention au nom de l’organisme.'], ['qualite', 'Qualité du représentant', 'Ex. « Gérant », « Président »'], ['telephone', 'Téléphone de contact', ''], ['ville', 'Ville (« Fait à … »)', ''], ['referentHandicap', 'Référent handicap (nom) *', 'RNQ ind. 26 : indiqué sur la convocation et le livret.'], ['referentContact', 'Contact du référent handicap', 'Téléphone ou e-mail'], ['mediateur', 'Médiateur de la consommation (nom et site)', 'Obligatoire si des particuliers paient eux-mêmes (art. L.612-1 c. consommation).'], ['plateformeAgreee', 'Plateforme agréée de facturation électronique', 'Réception obligatoire depuis le 1er septembre 2026.']].map(([k, l, a]) => (
            <Champ key={k} label={l} id={'rg-' + k} aide={a || undefined}><input id={'rg-' + k} type="text" value={v.vendeur[k] || ''} onChange={(e) => setV({ ...v, vendeur: { ...v.vendeur, [k]: e.target.value } })} /></Champ>
          ))}
        </div>
        <Champ label="Diplômes, titres et références du formateur" id="rg-titres" aide="Mention du contrat (art. L.6353-4, 4°) ; justificatifs à garder pour l’audit (RNQ ind. 21)."><textarea id="rg-titres" maxLength={1500} value={v.vendeur.titresFormateur || ''} onChange={(e) => setV({ ...v, vendeur: { ...v.vendeur, titresFormateur: e.target.value } })} /></Champ>
        <Champ label="Conditions financières en cas d’abandon ou de cessation anticipée" id="rg-abandon" aide="Mention du contrat avec un particulier, à peine de nullité (art. L.6353-4, 5°). En cas de force majeure, seules les prestations effectivement dispensées sont dues (art. L.6353-7)."><textarea id="rg-abandon" maxLength={2000} value={v.vendeur.conditionsAbandon || ''} onChange={(e) => setV({ ...v, vendeur: { ...v.vendeur, conditionsAbandon: e.target.value } })} /></Champ>
      </section>
      <section className="carte">
        <div className="carte-titre"><h2><ScrollText aria-hidden /> Règlement intérieur</h2><Loi>Art. L.6352-3 à L.6352-5 et R.6352-1 s. c. trav.</Loi></div>
        <p className="aide-texte">Obligatoire pour tout organisme de formation : hygiène et sécurité, discipline et sanctions, garanties de procédure, représentation des stagiaires (actions de plus de 500 heures). Joint automatiquement au livret d’accueil. <Accessibility size={16} aria-hidden /> Écrivez des phrases courtes : le livret est aussi proposé en grands caractères et en lecture à voix haute.</p>
        <Champ label="Texte du règlement intérieur" id="rg-ri"><textarea id="rg-ri" style={{ minHeight: 220 }} maxLength={20000} value={v.vendeur.reglementInterieur || ''} onChange={(e) => setV({ ...v, vendeur: { ...v.vendeur, reglementInterieur: e.target.value } })} /></Champ>
      </section>
      <section className="carte">
        <div className="carte-titre"><h2><Globe aria-hidden /> Résultats publiés sur le site</h2><Loi>Qualiopi : indicateur 2</Loi></div>
        <p style={{ color: 'var(--gris)' }}>Cochez les indicateurs à afficher. Le site les lit à l’adresse publique /p/api/site (calculés sur les réponses réelles, formations en marque blanche exclues).</p>
        {Object.entries(INDICATEURS).map(([k, l]) => (
          <label key={k} className="case" style={{ marginBottom: 8 }}>
            <input type="checkbox" checked={!!v.publication.indicateurs[k]} onChange={(e) => setV({ ...v, publication: { ...v.publication, indicateurs: { ...v.publication.indicateurs, [k]: e.target.checked } } })} />
            <span>{l} {site.indicateurs?.[k] ? <strong>— actuellement {site.indicateurs[k].valeur}{k === 'stagiaires' ? '' : ' %'}{site.indicateurs[k].repondants ? ` (${site.indicateurs[k].repondants} réponses)` : ''}</strong> : <em style={{ color: 'var(--gris)' }}>— pas encore de données</em>}</span>
          </label>
        ))}
      </section>
      <section className="carte">
        <div className="carte-titre"><h2><MessageSquareQuote aria-hidden /> Témoignages défilants</h2><Loi>RGPD art. 6.1.a et 7 : consentement</Loi></div>
        <label className="case" style={{ marginBottom: 12 }}><input type="checkbox" checked={v.publication.temoignages} onChange={(e) => setV({ ...v, publication: { ...v.publication, temoignages: e.target.checked } })} /> Afficher les témoignages sur le site</label>
        <p style={{ color: 'var(--gris)' }}>Seuls les stagiaires qui ont coché l’accord apparaissent, signés « Prénom I. ». Masquez ceux que vous ne souhaitez pas publier, ou dès qu’une personne demande le retrait.</p>
        {(site.temoignages || []).concat([...masques].filter((id) => !(site.temoignages || []).some((t) => t.id === id)).map((id) => ({ id, texte: '(masqué)', auteur: '' }))).map((t) => (
          <div key={t.id} className="piece" style={{ gridTemplateColumns: '1fr auto', opacity: masques.has(t.id) ? 0.55 : 1 }}>
            <div>« {t.texte} » <strong>{t.auteur}</strong> <small>{t.formation}</small></div>
            <button className="bouton secondaire petit" onClick={() => basculer(t.id)}>{masques.has(t.id) ? <><Eye size={16} /> Republier</> : <><EyeOff size={16} /> Masquer</>}</button>
          </div>
        ))}
        {!site.temoignages?.length && !masques.size && <p className="vide">Aucun témoignage consenti pour l’instant.</p>}
      </section>
      <section className="carte">
        <div className="carte-titre"><h2><Plug aria-hidden /> Connecteurs (configurés sur le serveur, dans .env)</h2></div>
        <ul>
          {[['ia', 'IA (Claude, ou Mistral à Paris) — séquençage, devis d’audit, synthèses'], ['transcription', 'Transcription audio — whisper.cpp local ou Mistral Voxtral'], ['brevo', 'Brevo (France) — envoi des e-mails'], ['agenda', 'Google Agenda — lien iCal privé (lecture seule)'], ['revolut', 'Revolut Business — lecture des virements'], ['airtable', 'Airtable — catalogue, clients, missions']].map(([k, l]) => (
            <li key={k} style={{ marginBottom: 6 }}><span className={'etiquette ' + (services?.[k] ? 'vert' : 'orange')}>{services?.[k] ? 'branché' : 'non branché'}</span> {l}</li>
          ))}
        </ul>
        <p style={{ color: 'var(--gris)' }}>Google Agenda et Airtable sont hébergés hors UE. Agenda : lecture seule. Airtable : seuls le nom, l’e-mail, le téléphone, les présences et les résultats de quiz sont envoyés, sur ton clic (« Envoyer vers Airtable ») ; photos et signatures restent sur le serveur (UE). <Loi>RGPD chap. V</Loi></p>
      </section>
      <button className="bouton" disabled={occupe} onClick={enregistrer}>Enregistrer</button>
    </>
  )
}
