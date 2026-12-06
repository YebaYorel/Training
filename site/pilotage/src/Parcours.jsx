import { useState } from 'react'
import { Send, FileUp, Lock, Eye, CheckCircle2, Clock, AlertTriangle, ClipboardList, Stamp, Printer } from 'lucide-react'
import { api, dateFr, ouvrirDocument, urlFeuille, urlRemplissage } from './api.js'
import { Chargement, Champ, Erreur, Loi, Modale, useAction, useCharger } from './ui.jsx'
import { Consultations } from './Alertes.jsx'

const COLONNES = [['donner', 'À donner'], ['lire', 'À faire lire'], ['signer', 'À faire signer'], ['remplir', 'À faire remplir'], ['interne', 'Interne (vous)']]
const ETAT = { fait: ['vert', CheckCircle2, 'fait'], en_retard: ['rouge', AlertTriangle, 'en retard'], aujourdhui: ['orange', Clock, 'aujourd’hui'], a_venir: ['', Clock, 'à venir'], a_dater: ['', Clock, 'à dater'] }

function Ligne({ l }) {
  const [classe, I, libelle] = ETAT[l.statut] || ETAT.a_venir
  return (
    <li>
      <strong>{l.libelle}</strong>
      <div className="meta">
        <span className={'etiquette ' + classe}><I size={14} aria-hidden /> {libelle}</span>
        {l.echeance && <span>{dateFr(l.echeance)}</span>}
        {l.destinataire && <span>{l.destinataire}</span>}
        {l.avancement && <span className="etiquette">{l.avancement.fait}/{l.avancement.total}</span>}
        {l.signatures?.map((s) => <span key={s.id} className={'etiquette ' + (s.statut === 'signee' ? 'vert' : '')}>{s.signataire} : {s.statut === 'signee' ? 'signé' : 'en attente'}</span>)}
      </div>
    </li>
  )
}

/** Nouveau document à faire lire / signer / remplir : depuis un modèle, ou un PDF (remplissable ou non). */
function Nouveau({ f, modeles, onFini }) {
  const [agir, occupe] = useAction()
  const [d, setD] = useState({ source: 'modele', modele: 'besoins', titre: '', action: 'signer', destinataires: (f.personnes || []).map((p) => p.id), echeance: '', fichier: null })
  const maj = (k, v) => setD((x) => ({ ...x, [k]: v }))
  const creer = async (e) => {
    e.preventDefault()
    if (!d.destinataires.length) return alert('Choisissez au moins un stagiaire.')
    const r = d.source === 'modele'
      ? await agir(() => api.creerFormulaire(f.id, { modele: d.modele, destinataires: d.destinataires, echeance: d.echeance || undefined }), 'Document créé. Il apparaît dans l’espace de chaque stagiaire ; l’e-mail attend votre feu vert.')
      : await agir(() => api.deposerFormulairePdf(f.id, d.fichier, d), (x) => (x.champs.length ? `PDF remplissable : ${x.champs.length} champ(s) repris en formulaire en ligne.` : 'PDF déposé.'))
    if (r) onFini()
  }
  return (
    <form onSubmit={creer}>
      <fieldset className="champ"><legend>Point de départ</legend>
        <label className="case"><input type="radio" name="src" checked={d.source === 'modele'} onChange={() => maj('source', 'modele')} /> <span>Un modèle prêt (accessible, sur téléphone)</span></label>
        <label className="case"><input type="radio" name="src" checked={d.source === 'pdf'} onChange={() => maj('source', 'pdf')} /> <span>Mon propre PDF (remplissable ou non)</span></label>
      </fieldset>
      {d.source === 'modele' ? (
        <Champ label="Modèle" id="nv-mod">
          <select id="nv-mod" value={d.modele} onChange={(e) => maj('modele', e.target.value)}>
            {Object.entries(modeles).map(([k, m]) => <option key={k} value={k}>{m.titre}</option>)}
          </select>
        </Champ>
      ) : (
        <>
          <Champ label="Titre du document *" id="nv-titre"><input id="nv-titre" type="text" required maxLength={160} value={d.titre} onChange={(e) => maj('titre', e.target.value)} /></Champ>
          <Champ label="Ce que la personne doit faire" id="nv-act" aide="Un PDF avec des champs (AcroForm) peut être « à remplir » : les champs deviennent un formulaire en ligne, puis le PDF est rempli et verrouillé.">
            <select id="nv-act" value={d.action} onChange={(e) => maj('action', e.target.value)}>
              <option value="lire">Le lire (accusé de lecture)</option><option value="signer">Le lire et le signer</option><option value="remplir">Le remplir</option><option value="donner">Simplement le recevoir</option>
            </select>
          </Champ>
          <Champ label="Fichier PDF *" id="nv-pdf"><input id="nv-pdf" type="file" accept="application/pdf" required onChange={(e) => maj('fichier', e.target.files[0])} /></Champ>
        </>
      )}
      <fieldset className="champ"><legend>Pour qui ?</legend>
        {(f.personnes || []).map((p) => (
          <label key={p.id} className="case"><input type="checkbox" checked={d.destinataires.includes(p.id)} onChange={(e) => maj('destinataires', e.target.checked ? [...d.destinataires, p.id] : d.destinataires.filter((x) => x !== p.id))} /> <span>{p.nom}</span></label>
        ))}
      </fieldset>
      <Champ label="À faire avant le (facultatif)" id="nv-ech"><input id="nv-ech" type="date" value={d.echeance} onChange={(e) => maj('echeance', e.target.value)} /></Champ>
      <p className="aide-texte">Aucune donnée de santé n’est demandée : seul le besoin d’aménagement l’est. <Loi>RGPD art. 9</Loi></p>
      <button className="bouton" disabled={occupe}>Créer</button>
    </form>
  )
}

export default function OngletParcours({ f }) {
  const p = useCharger(() => Promise.all([api.parcours(f.id), api.formulaires(f.id)]), [f.id])
  const [agir, occupe] = useAction()
  const [nouveau, setNouveau] = useState(false)
  const [voirAcces, setVoirAcces] = useState(false)
  if (p.charge && !p.donnees) return <Chargement />
  if (p.erreur) return <Erreur texte={p.erreur} />
  const [pc, { modeles, formulaires }] = p.donnees
  const jours = (f.jours || []).filter((j) => !j.absente)
  return (
    <>
      <section className="carte">
        <div className="carte-titre"><h2><ClipboardList aria-hidden /> Ce qu’il faut donner, faire lire, signer, remplir</h2><Loi>Qualiopi ind. 1 à 12 · Code du travail L.6353-1 à 9</Loi></div>
        <div className="grille g4" style={{ marginBottom: 12 }}>
          {COLONNES.slice(0, 4).map(([k, t]) => <div key={k} className="carte chiffre"><small>{t}</small><strong>{pc.resume[k].faits}/{pc.resume[k].total}</strong><span>{pc.resume[k].retards ? `${pc.resume[k].retards} en retard` : 'à jour'}</span></div>)}
        </div>
        <div className="parcours-colonnes">
          {COLONNES.map(([k, t]) => pc.par[k].length > 0 && (
            <div key={k}><h3>{t}</h3><ul>{pc.par[k].map((l) => <Ligne key={l.cle} l={l} />)}</ul></div>
          ))}
        </div>
      </section>

      <section className="carte">
        <div className="carte-titre"><h2>Documents envoyés aux stagiaires</h2><button className="bouton petit" onClick={() => setNouveau(true)} disabled={!f.personnes?.length}><FileUp size={16} /> Nouveau document</button></div>
        {!f.personnes?.length && <p className="vide">Inscrivez d’abord les stagiaires.</p>}
        {!formulaires.length ? <p className="vide">Aucun document pour l’instant. Proposés : recueil des besoins, fiche de renseignements, accusé de lecture du règlement intérieur, droit à l’image… ou votre propre PDF.</p> : formulaires.map((x) => {
          const faits = x.reponses.filter((r) => r.fait).length
          return (
            <article key={x.id} className="document">
              <div className="document-titre"><h3>{x.titre}</h3><span className={'etiquette ' + (faits === x.reponses.length ? 'vert' : '')}>{faits}/{x.reponses.length}</span></div>
              <div className="meta"><span>{{ donner: 'À remettre', lire: 'À lire', signer: 'À signer', remplir: 'À remplir' }[x.action]}</span>{x.pdf && <span className="etiquette">PDF</span>}{x.echeance && <span>avant le {dateFr(x.echeance)}</span>}{x.statut !== 'ouvert' && <span className="etiquette sombre">clos</span>}</div>
              <ul className="liste-registre">{x.reponses.map((r) => (
                <li key={r.personne}><div><strong>{r.nom}</strong><div className="meta">{r.fait ? <span className="etiquette vert"><CheckCircle2 size={14} /> {r.signe ? 'signé' : r.lu ? 'lu' : 'rempli'} le {new Date(r.date).toLocaleString('fr-FR', { timeZone: 'Indian/Reunion', dateStyle: 'short', timeStyle: 'short' })}</span> : <span className="etiquette">en attente</span>}</div></div>
                  {r.remplissage && <button className="bouton discret petit" onClick={() => ouvrirDocument(urlRemplissage(r.remplissage))}><Eye size={16} /> Voir</button>}</li>
              ))}</ul>
              {x.statut === 'ouvert' && (
                <div className="boutons">
                  {faits < x.reponses.length && <button className="bouton petit" disabled={occupe} onClick={async () => (await agir(() => api.envoyerFormulaire(x.id), (r) => `${r.envois} e-mail(s) préparé(s) : ils attendent votre feu vert dans « À valider ».`)) && p.recharger()}><Send size={16} /> Préparer les e-mails</button>}
                  <button className="bouton secondaire petit" disabled={occupe} onClick={async () => confirm('Clore ce document ? Plus personne ne pourra répondre.') && (await agir(() => api.clore(x.id), 'Document clos.')) && p.recharger()}><Lock size={16} /> Clore</button>
                </div>
              )}
            </article>
          )
        })}
        <p className="aide-texte">Chaque stagiaire voit ses documents dans son espace personnel (lien envoyé avec la convocation). Vous êtes averti en direct à chaque réponse, et quand tout le monde a répondu.</p>
      </section>

      {jours.length > 0 && (
        <section className="carte">
          <div className="carte-titre"><h2><Printer aria-hidden /> Feuilles d’émargement (électronique + papier)</h2><Loi>Preuve de réalisation · ind. 11</Loi></div>
          <p className="aide-texte">Les stagiaires émargent depuis leur téléphone, pendant le créneau calculé sur VOS horaires et pauses (ouverture 30 min avant). Sans horaires saisis, l’émargement électronique est refusé : feuille papier.</p>
          <div className="boutons">{jours.map((j) => (
            <span key={j.date} className="boutons">
              <button className="bouton secondaire petit" onClick={() => ouvrirDocument(urlFeuille(f.id, j.date))}>{dateFr(j.date, { weekday: 'short', day: 'numeric', month: 'short' })}</button>
              <button className="bouton discret petit" onClick={() => ouvrirDocument(urlFeuille(f.id, j.date, true))} aria-label={`Feuille du ${j.date} signée et tamponnée`}><Stamp size={16} /></button>
            </span>
          ))}</div>
        </section>
      )}

      <section className="carte">
        <div className="carte-titre"><h2><Eye aria-hidden /> Qui a vu quoi (cette formation)</h2><button className="bouton secondaire petit" aria-expanded={voirAcces} onClick={() => setVoirAcces(!voirAcces)}>{voirAcces ? 'Masquer' : 'Afficher'}</button></div>
        {voirAcces && <Consultations formation={f.id} />}
      </section>

      {nouveau && <Modale titre="Nouveau document pour les stagiaires" onFermer={() => setNouveau(false)}><Nouveau f={f} modeles={modeles} onFini={() => { setNouveau(false); p.recharger() }} /></Modale>}
    </>
  )
}
