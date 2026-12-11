import { useEffect, useState } from 'react'
import { Check, CalendarClock, Pencil, Trash2, Plus, ArrowRight, AlertTriangle, Euro, Smile, Gauge, GraduationCap, Send, CalendarDays, RefreshCw, AlertOctagon, Stamp, BellRing } from 'lucide-react'
import { api, dateFr, euros, plusJours } from './api.js'
import { Chargement, Erreur, useAction, useCharger, Modale, Champ } from './ui.jsx'

/** Une tâche renvoie vers l'écran qui permet de la faire. */
function destination(lien = {}) {
  if (lien.module === 'questionnaires') return ['formations', lien.formation, 'questionnaires']
  if (lien.module === 'factures') return ['factures', lien.id || lien.formation]
  if (lien.module === 'formations') return ['formations', lien.id, lien.onglet]
  return [lien.module]
}

function Tache({ t, onMaj, aller }) {
  const [agir] = useAction()
  const [edition, setEdition] = useState(null)
  const maj = async (m, msg) => (await agir(() => api.majTache(t.id, m), msg)) && onMaj()
  const [module, id, onglet] = destination(t.lien)
  return (
    <li className={`tache${t.faite ? ' faite' : ''}${t.priorite === 'haute' && !t.faite ? ' haute' : ''}`}>
      <button className="coche" onClick={() => maj({ faite: !t.faite })} aria-pressed={t.faite} aria-label={(t.faite ? 'Décocher : ' : 'Cocher : ') + t.titre}>
        {t.faite && <Check size={18} strokeWidth={3} />}
      </button>
      <div>
        <div className="titre">{t.court || t.titre}</div>
        <div className="meta">
          {t.horaire && <span>{t.horaire}</span>}
          {t.retard && !t.faite && <span className="etiquette rouge"><AlertTriangle size={14} /> en retard</span>}
          {t.agenda && <span className="etiquette"><CalendarDays size={14} /> agenda</span>}
          {t.source === 'manuel' && <span className="etiquette sombre">perso</span>}
          {t.base && <span title={t.base}>{t.base.length > 60 ? t.base.slice(0, 60) + '…' : t.base}</span>}
          {t.note && <em>{t.note}</em>}
        </div>
      </div>
      <div className="tache-actions">
        {module && t.lien && (
          <button className="bouton discret petit" onClick={() => aller(module, id ? `${id}${onglet ? ':' + onglet : ''}` : undefined)} aria-label={'Ouvrir : ' + t.titre}>
            <ArrowRight size={18} />
          </button>
        )}
        <button className="bouton discret petit" onClick={() => setEdition({ titre: t.titre, note: t.note || '' })} aria-label={'Modifier : ' + t.titre}>
          <Pencil size={18} />
        </button>
        <button className="bouton discret petit" onClick={() => maj({ reporteeA: plusJours(t.date, 1) }, 'Tâche reportée à demain.')} aria-label={'Reporter à demain : ' + t.titre}>
          <CalendarClock size={18} />
        </button>
        {t.source === 'manuel' && (
          <button className="bouton discret petit" onClick={async () => confirm('Supprimer cette tâche ?') && (await agir(() => api.supprimerTache(t.id))) && onMaj()} aria-label={'Supprimer : ' + t.titre}>
            <Trash2 size={18} />
          </button>
        )}
      </div>
      {edition && (
        <Modale titre="Modifier la tâche" onFermer={() => setEdition(null)}>
          <form onSubmit={async (e) => { e.preventDefault(); await maj(edition, 'Tâche modifiée.'); setEdition(null) }}>
            <Champ label="Intitulé" id="t-titre"><input id="t-titre" type="text" value={edition.titre} onChange={(e) => setEdition({ ...edition, titre: e.target.value })} required /></Champ>
            <Champ label="Note" id="t-note"><textarea id="t-note" value={edition.note} onChange={(e) => setEdition({ ...edition, note: e.target.value })} /></Champ>
            <button className="bouton">Enregistrer</button>
          </form>
        </Modale>
      )}
    </li>
  )
}

/** Tâches hors formation d'abord, puis un bloc repliable par formation (sinon 30 lignes illisibles). */
function Regroupees({ taches, onMaj, aller }) {
  const libres = taches.filter((t) => !t.groupe)
  const groupes = []
  for (const t of taches.filter((x) => x.groupe)) {
    let g = groupes.find((x) => x.id === t.groupe.id)
    if (!g) groupes.push((g = { ...t.groupe, taches: [] }))
    g.taches.push(t)
  }
  return (
    <>
      {libres.length > 0 && <ul className="taches">{libres.map((t) => <Tache key={t.id} t={t} onMaj={onMaj} aller={aller} />)}</ul>}
      {groupes.map((g) => <Groupe key={g.id} g={g} onMaj={onMaj} aller={aller} />)}
    </>
  )
}

function Groupe({ g, onMaj, aller }) {
  const reste = g.taches.filter((t) => !t.faite)
  const retard = reste.filter((t) => t.retard).length
  const [tout, setTout] = useState(false)
  const visibles = tout ? g.taches : g.taches.slice(0, 4)
  return (
    <details className="groupe-taches" open>
      <summary>
        <GraduationCap size={18} aria-hidden /> <span className="nom">{g.titre}</span>
        <span className="etiquette">{reste.length} à faire</span>
        {retard > 0 && <span className="etiquette rouge"><AlertTriangle size={14} /> {retard} en retard</span>}
      </summary>
      <ul className="taches">{visibles.map((t) => <Tache key={t.id} t={t} onMaj={onMaj} aller={aller} />)}</ul>
      {g.taches.length > 4 && (
        <button className="bouton discret petit" style={{ marginTop: 6 }} onClick={() => setTout(!tout)} aria-expanded={tout}>
          {tout ? 'Réduire' : `Afficher les ${g.taches.length - 4} autres`}
        </button>
      )}
    </details>
  )
}

function Liste({ titre, date, aller, onMaj, frais }) {
  const l = useCharger(() => api.taches(date), [date, frais])
  const [agir] = useAction()
  const [nouvelle, setNouvelle] = useState('')
  const recharger = () => {
    l.recharger()
    onMaj?.()
  }
  const faites = l.donnees?.filter((t) => t.faite).length || 0
  const total = l.donnees?.length || 0
  return (
    <section className="carte" aria-labelledby={'titre-' + date}>
      <div className="carte-titre">
        <h2 id={'titre-' + date}><CalendarDays aria-hidden /> {titre} <span style={{ fontWeight: 500, fontSize: '1rem', color: 'var(--gris)' }}>· {dateFr(date, { weekday: 'long', day: 'numeric', month: 'long' })}</span></h2>
        <span className="etiquette">{faites}/{total} fait{faites > 1 ? 's' : ''}</span>
      </div>
      {total > 0 && <div className="progression" style={{ marginBottom: 12 }} aria-hidden><div style={{ width: `${(faites / total) * 100}%` }} /></div>}
      {l.charge && !l.donnees ? <Chargement /> : <Erreur texte={l.erreur} />}
      {l.donnees && (l.donnees.length ? <Regroupees taches={l.donnees} onMaj={recharger} aller={aller} /> : <p className="vide">Rien de prévu. Profite pour prospecter ☀️</p>)}
      <form className="boutons" style={{ marginTop: 12 }} onSubmit={async (e) => { e.preventDefault(); if (nouvelle.trim() && (await agir(() => api.ajouterTache({ titre: nouvelle.trim(), date })))) { setNouvelle(''); recharger() } }}>
        <label htmlFor={'n-' + date} className="visuellement-cache">Ajouter une tâche pour {titre.toLowerCase()}</label>
        <input id={'n-' + date} type="text" placeholder="Ajouter une tâche…" value={nouvelle} onChange={(e) => setNouvelle(e.target.value)} style={{ flex: 1, minWidth: 180 }} />
        <button className="bouton secondaire" aria-label="Ajouter"><Plus /></button>
      </form>
    </section>
  )
}

const Chiffre = ({ icone: I, titre, valeur, detail }) => (
  <div className="carte chiffre">
    <small><I size={16} style={{ verticalAlign: '-3px', color: 'var(--bleu)' }} aria-hidden /> {titre}</small>
    <strong>{valeur}</strong>
    {detail && <span>{detail}</span>}
  </div>
)

function LigneFormation({ f, aller }) {
  return (
    <tr onClick={() => aller('formations', f.id)} style={{ cursor: 'pointer' }}>
      <td><strong>{f.intitule}</strong><br /><small style={{ color: 'var(--gris)' }}>{f.client}{f.marqueBlanche ? ' · marque blanche' : ''}</small></td>
      <td>{dateFr(f.debut, { day: 'numeric', month: 'short' })}{f.fin !== f.debut ? ` → ${dateFr(f.fin, { day: 'numeric', month: 'short' })}` : ''}</td>
      <td className="nombre">{f.apprenants}</td>
      <td style={{ minWidth: 120 }}>
        <div className={'progression' + (f.score >= 100 ? ' or' : '')} title={`${f.score} % des pièces Qualiopi en ordre`}><div style={{ width: `${f.score}%` }} /></div>
        {f.bloquants > 0 && <span className="etiquette rouge" style={{ marginTop: 4 }}>{f.bloquants} bloquant{f.bloquants > 1 ? 's' : ''}</span>}
      </td>
    </tr>
  )
}

/* ---------- Envoi vers Airtable : aperçu d'abord, rien ne part sans ton clic ---------- */
function EnvoiAirtable({ onFermer }) {
  const a = useCharger(() => api.airtableApercu())
  const [agir, occupe] = useAction()
  const [bilan, setBilan] = useState(null)
  const ops = a.donnees?.operations || []
  return (
    <Modale titre="Envoyer vers Airtable" onFermer={onFermer}>
      {a.charge && !a.donnees ? <Chargement /> : <Erreur texte={a.erreur} />}
      {a.donnees && !bilan && (
        <>
          <p><strong>{ops.length}</strong> élément(s) à écrire dans « YEBA FORMATIONS – Centre de formation (Adaptable) », soit environ <strong>{a.donnees.appelsEstimes}</strong> appel(s) (déjà {a.donnees.appelsCeMois} ce mois-ci sur 1 000).</p>
          {a.donnees.aRelier.length > 0 && <div className="alerte orange" role="status">À relier d’abord (onglet Infos de la formation) : {a.donnees.aRelier.map((x) => x.intitule).join(' ; ')}.</div>}
          {ops.length > 0 && <ul style={{ maxHeight: 260, overflow: 'auto', fontSize: '1.05rem' }}>{ops.map((o) => <li key={o.cle}>{o.action === 'creer' ? 'Créer' : 'Mettre à jour'} — {o.resume}</li>)}</ul>}
          <p style={{ color: 'var(--gris)' }}>RGPD : nom, e-mail et téléphone seulement ; photos et signatures restent sur le serveur (UE). Airtable est hébergé aux États-Unis (transfert encadré, à inscrire au registre).</p>
          <div className="boutons">
            <button className="bouton or" disabled={occupe || !ops.length} onClick={async () => { const r = await agir(() => api.airtableEnvoyer()); if (r) setBilan(r) }}><Send /> Oui, envoyer</button>
            <button className="bouton secondaire" onClick={onFermer}>Annuler</button>
          </div>
        </>
      )}
      {bilan && (
        <div role="status">
          <p><strong>{bilan.crees}</strong> créé(s), <strong>{bilan.modifies}</strong> mis à jour{bilan.reportes ? `, ${bilan.reportes} reporté(s)` : ''}.</p>
          {bilan.erreurs.map((e) => <div key={e} className="alerte rouge">{e}</div>)}
          <button className="bouton" onClick={onFermer}>Fermer</button>
        </div>
      )}
    </Modale>
  )
}

export default function Tableau({ aller, services }) {
  const [envoiAirtable, setEnvoiAirtable] = useState(false)
  const t = useCharger(() => api.tableau())
  const [agir, occupe] = useAction()
  // Retour sur l'onglet (après un appel, un e-mail…) : la journée se remet à jour toute seule
  const [frais, setFrais] = useState(0)
  const { recharger } = t
  useEffect(() => {
    const vu = () => document.visibilityState === 'visible' && (recharger(), setFrais((n) => n + 1))
    document.addEventListener('visibilitychange', vu)
    return () => document.removeEventListener('visibilitychange', vu)
  }, [recharger])
  if (t.charge && !t.donnees) return <Chargement />
  if (t.erreur) return <Erreur texte={t.erreur} />
  const d = t.donnees
  const heure = new Date().getHours()
  const tableauFormations = (liste, vide) =>
    liste.length ? (
      <div className="defilement" tabIndex={0} role="region" aria-label="Tableau (faire défiler horizontalement si besoin)"><table><thead><tr><th>Formation</th><th>Dates</th><th className="nombre">Stagiaires</th><th>Qualiopi</th></tr></thead><tbody>{liste.map((f) => <LigneFormation key={f.id} f={f} aller={aller} />)}</tbody></table></div>
    ) : <p className="vide">{vide}</p>
  return (
    <>
      <div className="bandeau-sombre" style={{ marginBottom: 22 }}>
        <div className="reseau-points" aria-hidden />
        <h1>{heure < 12 ? 'Bonjour' : heure < 18 ? 'Bon après-midi' : 'Bonsoir'} Aurélien <span className="or">·</span></h1>
        <p style={{ fontSize: '1.1rem', margin: 0 }}>
          {d.taches.aujourdhui.filter((x) => !x.faite).length} chose{d.taches.aujourdhui.filter((x) => !x.faite).length > 1 ? 's' : ''} à faire aujourd’hui
          {d.formations.enCours.length ? `, ${d.formations.enCours.length} formation${d.formations.enCours.length > 1 ? 's' : ''} en cours` : ''}
          {d.envoisAValider ? `, ${d.envoisAValider} envoi${d.envoisAValider > 1 ? 's' : ''} qui attend${d.envoisAValider > 1 ? 'ent' : ''} ton accord` : ''}.
        </p>
        <div className="boutons" style={{ marginTop: 14 }}>
          {d.envoisAValider > 0 && <button className="bouton or" onClick={() => aller('validations')}><Send /> Valider les envois</button>}
          {services?.agenda && <button className="bouton secondaire" disabled={occupe} onClick={async () => (await agir(() => api.synchroAgenda(), (r) => `Agenda à jour (${r.evenements ?? 0} événements).`)) && t.recharger()}><RefreshCw /> Agenda</button>}
          {services?.airtable && <button className="bouton secondaire" disabled={occupe} onClick={async () => (await agir(() => api.synchroAirtable(), 'Airtable synchronisé.')) && t.recharger()}><RefreshCw /> Airtable</button>}
          {services?.airtableEcriture && <button className="bouton secondaire" onClick={() => setEnvoiAirtable(true)}><Send /> Envoyer vers Airtable</button>}
        </div>
      </div>
      {d.voyants && (d.voyants.critique + d.voyants.important + d.voyants.aSigner + (d.evenementsNonLus || 0) > 0) && (
        <div className="voyants-barre" role="group" aria-label="Voyants">
          {d.voyants.critique > 0 && <button className="rouge" onClick={() => aller('alertes')}><AlertOctagon aria-hidden /> <strong>{d.voyants.critique}</strong> alerte(s) critique(s)</button>}
          {d.voyants.important > 0 && <button className="orange" onClick={() => aller('alertes')}><AlertTriangle aria-hidden /> <strong>{d.voyants.important}</strong> point(s) important(s)</button>}
          {d.voyants.aSigner > 0 && <button className="bleu" onClick={() => aller('signer')}><Stamp aria-hidden /> <strong>{d.voyants.aSigner}</strong> document(s) à signer</button>}
          {d.evenementsNonLus > 0 && <button className="bleu" onClick={() => aller('alertes')}><BellRing aria-hidden /> <strong>{d.evenementsNonLus}</strong> nouveauté(s)</button>}
        </div>
      )}

      {envoiAirtable && <EnvoiAirtable onFermer={() => setEnvoiAirtable(false)} />}
      <div className="grille g4" style={{ marginBottom: 22 }}>
        <Chiffre icone={Euro} titre={`CA facturé ${d.aujourdhui.slice(0, 4)}`} valeur={euros(d.chiffres.caEmis)} detail={`${euros(d.chiffres.encaisse)} encaissés`} />
        <Chiffre icone={AlertTriangle} titre="Reste à encaisser" valeur={euros(d.chiffres.resteDu)} detail={d.chiffres.brouillons ? `${d.chiffres.brouillons} facture(s) en brouillon` : 'aucun brouillon'} />
        <Chiffre icone={Smile} titre="Satisfaction à chaud" valeur={d.chiffres.satisfaction == null ? '—' : d.chiffres.satisfaction + ' %'} detail="stagiaires satisfaits (≥ 3/4)" />
        <Chiffre icone={Gauge} titre="Conformité Qualiopi" valeur={d.chiffres.conformiteMoyenne + ' %'} detail={`${d.chiffres.formationsAnnee} formations · ${d.chiffres.stagiairesAnnee} stagiaires`} />
      </div>

      <div className="grille g2" style={{ alignItems: 'start' }}>
        <Liste titre="Aujourd’hui" date={d.aujourdhui} aller={aller} onMaj={t.recharger} frais={frais} />
        <Liste titre="Demain" date={d.demain} aller={aller} frais={frais} />
      </div>

      <section className="carte" style={{ marginTop: 22 }}>
        <div className="carte-titre"><h2><GraduationCap aria-hidden /> En cours</h2><button className="bouton secondaire petit" onClick={() => aller('formations', 'nouvelle')}><Plus size={18} /> Nouvelle formation</button></div>
        {tableauFormations(d.formations.enCours, 'Aucune formation en cours aujourd’hui.')}
      </section>
      <div className="grille g2" style={{ marginTop: 18 }}>
        <section className="carte"><div className="carte-titre"><h2>À venir</h2></div>{tableauFormations(d.formations.aVenir, 'Rien de planifié.')}</section>
        <section className="carte"><div className="carte-titre"><h2>À solder (pièces manquantes)</h2></div>{tableauFormations(d.formations.aSolder, 'Tout est en ordre. 👏')}</section>
      </div>
    </>
  )
}
