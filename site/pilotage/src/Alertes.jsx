import { useEffect, useState } from 'react'
import { AlertOctagon, AlertTriangle, Info, BellRing, BellOff, CloudUpload, Gauge, ArrowRight, CheckCheck, Eye, ShieldCheck, ShieldAlert } from 'lucide-react'
import { api, dateFr } from './api.js'
import { Chargement, Erreur, Loi, useAction, useCharger } from './ui.jsx'

const GRAVITE = {
  critique: { libelle: 'Critique', classe: 'rouge', I: AlertOctagon },
  important: { libelle: 'Important', classe: 'orange', I: AlertTriangle },
  info: { libelle: 'Info', classe: 'bleu', I: Info },
}

/** Quota Airtable : barre, projection, historique par jour. */
function Quota({ q }) {
  const niveau = q.n >= q.garde ? 'rouge' : q.pourcent >= 70 || q.projection > q.garde ? 'orange' : 'vert'
  const jours = Object.entries(q.parJour || {}).sort()
  const max = Math.max(1, ...jours.map(([, n]) => n))
  return (
    <section className="carte">
      <div className="carte-titre"><h2><Gauge aria-hidden /> Quota Airtable — {q.mois}</h2><Loi>Plan gratuit : {q.plafond} appels / mois</Loi></div>
      <p style={{ fontSize: '1.3rem', margin: '4px 0' }}><strong>{q.n}</strong> appel(s) sur une réserve de <strong>{q.garde}</strong> — reste {q.restant}</p>
      <div className="jauge" role="meter" aria-valuemin={0} aria-valuemax={q.garde} aria-valuenow={q.n} aria-label="Appels Airtable consommés ce mois-ci">
        <span className={'jauge-' + niveau} style={{ width: Math.min(100, q.pourcent) + '%' }} />
      </div>
      <p className={'alerte ' + niveau} style={{ marginTop: 10 }}>Projection fin de mois : {q.projection} appel(s). {q.conseil}</p>
      {jours.length > 0 && (
        <div className="histogramme" aria-label="Appels par jour">
          {jours.map(([d, n]) => <div key={d} title={`${d} : ${n} appel(s)`}><span style={{ height: Math.round((n / max) * 60) + 4 + 'px' }} /><small>{d.slice(8)}</small></div>)}
        </div>
      )}
      <p className="aide-texte">Si vous passez au plan payant d’Airtable, c’est le premier réglage à revoir (variable AIRTABLE_QUOTA_MOIS du serveur).</p>
    </section>
  )
}

/** Notifications sur ce téléphone / cet ordinateur (Web Push sans contenu). */
function Push() {
  const p = useCharger(() => api.push())
  const [agir, occupe] = useAction()
  if (!p.donnees) return null
  const { configure, cle, abonnements } = p.donnees
  const possible = 'serviceWorker' in navigator && 'PushManager' in window
  const activer = () => agir(async () => {
    if ((await Notification.requestPermission()) !== 'granted') throw new Error('Autorisation refusée par le navigateur : réactivez les notifications pour ce site dans ses réglages.')
    const reg = await navigator.serviceWorker.register('/sw-pilotage.js')
    await navigator.serviceWorker.ready
    const octets = Uint8Array.from(atob(cle.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
    const ab = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: octets })
    await api.abonnerPush({ endpoint: ab.endpoint, appareil: navigator.userAgent.includes('Mobile') ? 'Téléphone' : 'Ordinateur' })
    p.recharger()
  }, 'Notifications activées sur cet appareil.')
  return (
    <section className="carte">
      <div className="carte-titre"><h2><BellRing aria-hidden /> Être averti en temps réel</h2><Loi>RGPD chap. V : réveil sans contenu</Loi></div>
      <p>Signature reçue, émargement, formulaire rempli, « tout le monde a signé », quota Airtable, veille : vous êtes prévenu à l’instant, sur cet écran et, si vous l’activez, sur votre téléphone.</p>
      {!configure && <div className="alerte orange">Notifications téléphone non configurées sur le serveur : lancez « npm run pilotage -- init » et copiez les 3 lignes VAPID dans le .env.</div>}
      {configure && possible && <button className="bouton" disabled={occupe} onClick={activer}><BellRing /> Activer sur cet appareil</button>}
      {configure && !possible && <p className="aide-texte">Ce navigateur ne gère pas les notifications. Sur iPhone : ajoutez YEBA Center à l’écran d’accueil (Partager → Sur l’écran d’accueil), puis ouvrez-le depuis l’icône.</p>}
      {abonnements.length > 0 && (
        <ul className="liste-registre">{abonnements.map((a) => (
          <li key={a.id}><div><strong>{a.appareil || 'Appareil'}</strong><div className="meta"><span>{a.hote}</span><span>depuis le {dateFr(a.date)}</span></div></div>
            <button className="bouton discret petit" onClick={async () => (await agir(() => api.desabonnerPush(a.id), 'Appareil retiré.')) && p.recharger()}><BellOff size={16} /> Retirer</button></li>
        ))}</ul>
      )}
      <p className="aide-texte">Le service de notification (Google, Apple, Mozilla, Microsoft) ne reçoit qu’un réveil vide : le téléphone vient lire le détail sur votre serveur, avec votre session. Aucun nom de stagiaire ne sort de l’UE.</p>
    </section>
  )
}

export function FilEvenements({ evenements, onLus }) {
  if (!evenements.length) return <p className="vide">Aucun événement pour l’instant.</p>
  return (
    <>
      <ul className="liste-registre" aria-live="polite">
        {evenements.slice(0, 40).map((e) => (
          <li key={e.id} className={e.lu ? '' : 'non-lu'}>
            <div><strong>{e.titre}</strong><div className="meta"><span>{new Date(e.date).toLocaleString('fr-FR', { timeZone: 'Indian/Reunion', dateStyle: 'short', timeStyle: 'short' })}</span>{e.niveau === 'succes' && <span className="etiquette vert">terminé</span>}{!e.lu && <span className="etiquette">nouveau</span>}</div></div>
          </li>
        ))}
      </ul>
      {evenements.some((e) => !e.lu) && <button className="bouton secondaire petit" onClick={onLus}><CheckCheck size={16} /> Tout marquer comme lu</button>}
    </>
  )
}

/** Journal « qui a vu quoi » : ouvertures d'espace, de documents, de formulaires, de liens de signature. */
export function Consultations({ formation }) {
  const c = useCharger(() => api.consultations(formation), [formation])
  if (c.charge && !c.donnees) return <Chargement />
  if (c.erreur) return <Erreur texte={c.erreur} />
  const { lignes, integrite } = c.donnees
  return (
    <>
      <div className={'alerte ' + (integrite.ok ? 'vert' : 'rouge')}>
        {integrite.ok ? <ShieldCheck aria-hidden /> : <ShieldAlert aria-hidden />}
        {integrite.ok ? 'Chaque journée close est scellée (empreinte au journal de preuves) : aucune ligne modifiée depuis.' : `Journée modifiée après scellement : ${integrite.jour}.`}
      </div>
      {!lignes.length ? <p className="vide">Aucune consultation enregistrée.</p> : (
        <div className="defilement" tabIndex={0} role="region" aria-label="Tableau des consultations (faire défiler horizontalement si besoin)"><table>
          <thead><tr><th>Date</th><th>Qui</th><th>A consulté</th><th>Formation</th></tr></thead>
          <tbody>{lignes.slice(0, 300).map((l) => (
            <tr key={l.id}><td style={{ whiteSpace: 'nowrap' }}>{new Date(l.date).toLocaleString('fr-FR', { timeZone: 'Indian/Reunion', dateStyle: 'short', timeStyle: 'short' })}</td><td>{l.nom || l.qui}</td><td>{{ espace: 'Son espace', document: 'Document', formulaire: 'Formulaire', signature: 'Lien de signature', 'document-a-signer': 'Document à signer', questionnaire: 'Questionnaire' }[l.ressource] || l.ressource}{l.detail ? ` — ${l.detail}` : ''}</td><td>{l.intitule}</td></tr>
          ))}</tbody>
        </table></div>
      )}
      <p className="aide-texte">Conservation 12 mois puis effacement automatique ; adresse IP enregistrée sous forme d’empreinte, jamais en clair. Preuve qu’un document a bien été mis à disposition. <Loi>RGPD art. 5.1.c, 5.1.e, 5.2 · Qualiopi ind. 9, 11</Loi></p>
    </>
  )
}

export default function Alertes({ aller }) {
  const a = useCharger(() => Promise.all([api.alertes(), api.evenements()]))
  const [agir, occupe] = useAction()
  const [voirConsult, setVoirConsult] = useState(false)
  useEffect(() => {
    const surEvt = () => a.recharger()
    addEventListener('yeba:evenement', surEvt)
    return () => removeEventListener('yeba:evenement', surEvt)
  }, [a.recharger])
  if (a.charge && !a.donnees) return <Chargement />
  if (a.erreur) return <Erreur texte={a.erreur} />
  const [{ alertes, voyants, quota, recopie }, ev] = a.donnees
  return (
    <>
      <div className="entete"><div><h1>Alertes</h1><div className="filet-or" /><p>Tout ce qui cloche dans l’organisme, du plus grave au moins grave, avec la base légale et le bouton pour agir.</p></div><Loi>Qualiopi · RGPD · Code du travail</Loi></div>
      <div className="grille g4" style={{ marginBottom: 18 }}>
        <div className="carte chiffre voyant-rouge"><small>Critiques</small><strong>{voyants.critique}</strong><span>à traiter aujourd’hui</span></div>
        <div className="carte chiffre voyant-orange"><small>Importantes</small><strong>{voyants.important}</strong><span>cette semaine</span></div>
        <div className="carte chiffre"><small>Documents à signer</small><strong>{voyants.aSigner}</strong><span>officiels (Airtable)</span></div>
        <div className="carte chiffre"><small>Signatures attendues</small><strong>{voyants.signaturesEnAttente}</strong><span>clients et stagiaires</span></div>
      </div>
      <section className="carte">
        <div className="carte-titre"><h2>Ce qui ne va pas</h2>
          <button className="bouton secondaire petit" disabled={occupe || !recopie.creer.length && !recopie.resoudre.length} onClick={async () => {
            if (!confirm(`Recopier dans Airtable (ALERTES & TÂCHES) : ${recopie.creer.length} nouvelle(s), ${recopie.resoudre.length} à marquer « Résolue » ? Environ ${Math.ceil(recopie.creer.length / 10) + Math.ceil(recopie.resoudre.length / 10)} appel(s). Aucun nom de personne n’est recopié.`)) return
            ;(await agir(() => api.alertesVersAirtable(), (r) => `Airtable : ${r.creees} créée(s), ${r.resolues} résolue(s).`)) && a.recharger()
          }}><CloudUpload size={16} /> Envoyer vers Airtable ({recopie.creer.length})</button>
        </div>
        {!alertes.length ? <p className="vide">Aucune alerte. Bravo.</p> : (
          <ul className="liste-registre">
            {alertes.map((x) => {
              const g = GRAVITE[x.gravite]
              return (
                <li key={x.cle}>
                  <div>
                    <strong><g.I size={18} aria-hidden className={'icone-' + g.classe} /> <span className={'etiquette ' + g.classe}>{g.libelle}</span> {x.titre}</strong>
                    <div className="meta"><span>{x.detail}</span></div>
                  </div>
                  {(x.module || x.formation) && <button className="bouton discret petit" onClick={() => (x.formation ? aller('formations', x.formation) : aller(x.module))} aria-label={'Ouvrir : ' + x.titre}><ArrowRight size={18} /></button>}
                </li>
              )
            })}
          </ul>
        )}
      </section>
      <div className="grille g2">
        <section className="carte">
          <div className="carte-titre"><h2><BellRing aria-hidden /> En direct</h2>{ev.nonLus > 0 && <span className="pastille">{ev.nonLus}</span>}</div>
          <FilEvenements evenements={ev.evenements} onLus={async () => (await agir(() => api.evenementsLus())) && a.recharger()} />
        </section>
        <Quota q={quota} />
      </div>
      <Push />
      <section className="carte">
        <div className="carte-titre"><h2><Eye aria-hidden /> Qui a vu quoi</h2><button className="bouton secondaire petit" onClick={() => setVoirConsult(!voirConsult)} aria-expanded={voirConsult}>{voirConsult ? 'Masquer' : 'Afficher le journal des consultations'}</button></div>
        {voirConsult && <Consultations />}
      </section>
    </>
  )
}
