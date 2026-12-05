import { useState } from 'react'
import { Inbox, Check, X, Link2, Accessibility } from 'lucide-react'
import { api } from './api.js'
import { Chargement, Erreur, Loi, Modale, useAction, useCharger, useNotifier } from './ui.jsx'
import { Ecouter } from './Accessibilite.jsx'

const STATUTS = { a_traiter: ['À traiter', 'orange'], acceptee: ['Acceptée', 'vert'], refusee: ['Refusée', ''] }
const FIN = { entreprise: 'Entreprise', opco: 'OPCO', particulier: 'Particulier', 'france-travail': 'France Travail', autre: 'Autre / ne sait pas' }

export default function Inscriptions({ aller }) {
  const l = useCharger(() => api.inscriptions())
  const [agir, occupe] = useAction()
  const notifier = useNotifier()
  const [question, setQuestion] = useState(null)
  const accepter = async (i, extra = {}) => {
    const r = await agir(() => api.accepterInscription(i.id, extra))
    if (!r) return
    if (r.aConfirmer) return setQuestion({ i, ...r })
    setQuestion(null)
    notifier(`${i.nom} est inscrit(e) à « ${i.intitule} ». Pensez à la convocation (onglet Documents).`)
    l.recharger()
  }
  const lienPublic = `${location.origin}/p/?sessions=1`
  if (l.charge && !l.donnees) return <Chargement />
  const aTraiter = (l.donnees || []).filter((i) => i.statut === 'a_traiter')
  return (
    <>
      <div className="entete">
        <div><h1>Inscriptions en ligne</h1><div className="filet-or" /><p>Demandes reçues pour les sessions inter-entreprises. Rien n’est inscrit sans votre accord.</p></div>
        <Ecouter libelle="Écouter la page" petit={false} />
      </div>
      <Erreur texte={l.erreur} />
      <section className="carte">
        <div className="carte-titre"><h2><Link2 aria-hidden /> Page publique des sessions</h2><Loi>RGPD : consentement, refus effacés à 3 mois</Loi></div>
        <p className="aide-texte">Ouvrez les inscriptions dans la fiche d’une formation <strong>inter-entreprises</strong> (onglet Infos, « Ouvrir les inscriptions en ligne »). La page liste les sessions à venir, en grands caractères et à écouter ; une session complète passe en liste d’attente.</p>
        <div className="boutons">
          <code className="lien-public">{lienPublic}</code>
          <button className="bouton secondaire petit" onClick={() => navigator.clipboard.writeText(lienPublic).then(() => notifier('Lien copié.'))}><Link2 size={16} aria-hidden /> Copier le lien</button>
        </div>
      </section>
      <section className="carte">
        <div className="carte-titre"><h2><Inbox aria-hidden /> {aTraiter.length} demande{aTraiter.length > 1 ? 's' : ''} à traiter</h2></div>
        {l.donnees?.length ? (
          <ul className="liste-registre">
            {l.donnees.map((i) => (
              <li key={i.id}>
                <div>
                  <strong>{i.nom}</strong> — {i.intitule}
                  <div className="meta">
                    <span className={'etiquette ' + STATUTS[i.statut][1]}>{STATUTS[i.statut][0]}</span>
                    {i.listeAttente && <span className="etiquette orange">liste d’attente</span>}
                    {i.amenagement && <span className="etiquette sombre"><Accessibility size={14} aria-hidden /> besoin d’aménagement : contacter la personne</span>}
                    <span>{i.email}{i.telephone ? ` · ${i.telephone}` : ''}</span>
                    {i.entreprise && <span>{i.entreprise}</span>}
                    <span>financement : {FIN[i.financement]}</span>
                  </div>
                  {i.message && <p className="citation">« {i.message} »</p>}
                </div>
                {i.statut === 'a_traiter' && (
                  <div className="boutons">
                    <button className="bouton petit" disabled={occupe} onClick={() => accepter(i)}><Check size={16} aria-hidden /> Inscrire</button>
                    <button className="bouton danger petit" disabled={occupe} onClick={async () => confirm(`Refuser la demande de ${i.nom} ? Ses données seront effacées dans 3 mois.`) && (await agir(() => api.refuserInscription(i.id), 'Demande refusée.')) && l.recharger()}><X size={16} aria-hidden /> Refuser</button>
                  </div>
                )}
                {i.statut === 'acceptee' && <button className="bouton secondaire petit" onClick={() => aller('formations', i.formation + ':documents')}>Documents de la session</button>}
              </li>
            ))}
          </ul>
        ) : <p className="vide">Aucune demande pour l’instant.</p>}
      </section>
      {question && (
        <Modale titre="Est-ce la même personne ?" onFermer={() => setQuestion(null)}>
          <p>Une fiche existante ressemble à <strong>{question.i.nom}</strong>. Rien n’est rattaché sans votre accord.</p>
          {question.aConfirmer.map((c) => (
            <div key={c.personne.id} className="carte" style={{ marginBottom: 12 }}>
              <strong>{c.personne.nom}</strong> {c.personne.entreprise && `— ${c.personne.entreprise}`}<div className="aide-texte">Inscrit(e) en : {(c.personne.formations || []).join(', ') || 'aucune formation'} · {(c.raisons || []).join(', ')}</div>
              <div className="boutons" style={{ marginTop: 8 }}><button className="bouton petit" disabled={occupe} onClick={() => accepter(question.i, { personneId: c.personne.id })}>Oui, c’est elle</button></div>
            </div>
          ))}
          <button className="bouton secondaire" disabled={occupe} onClick={() => accepter(question.i, { nouvelle: true })}>Non, créer une nouvelle fiche</button>
        </Modale>
      )}
    </>
  )
}
