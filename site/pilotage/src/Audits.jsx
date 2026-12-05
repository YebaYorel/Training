import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, Mic, Square, Plus, Sparkles, RotateCcw, Trash2, Stamp, FileText, FileDown, Quote, HelpCircle, AlertTriangle, CheckCircle2, Loader2 } from 'lucide-react'
import { api, euros, ouvrirDocument, telecharger } from './api.js'
import { genererDocx } from '../../espace/src/word.js'
import { Chargement, Erreur, Champ, Modale, useAction, useCharger, Loi } from './ui.jsx'

const SEGMENT_MS = 10 * 60 * 1000 // un fichier autonome toutes les 10 minutes : une coupure réseau ne coûte que 10 minutes
const typeAudio = () => ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus', 'audio/webm'].find((t) => window.MediaRecorder?.isTypeSupported?.(t)) || ''
const minutes = (ms) => `${String(Math.floor(ms / 60000)).padStart(2, '0')}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')}`

/** Enregistrement au téléphone, découpé en segments envoyés au fil de l'eau (transcription Voxtral, Paris). */
function Enregistreur({ audit, onSegment }) {
  const [actif, setActif] = useState(false)
  const [duree, setDuree] = useState(0)
  const [envois, setEnvois] = useState(0)
  const [erreur, setErreur] = useState('')
  const flux = useRef(null)
  const rec = useRef(null)
  const numero = useRef(audit.segments.length ? Math.max(...audit.segments.map((s) => s.numero)) + 1 : 1)
  const debut = useRef(0)
  const rotation = useRef(null)
  const verrou = useRef(null)

  const envoyer = async (blob, n) => {
    setEnvois((x) => x + 1)
    try {
      await api.segment(audit.id, n, blob)
    } catch (e) {
      setErreur(`Segment ${n} non transcrit : ${e.message}. Il pourra être relancé.`)
    } finally {
      setEnvois((x) => x - 1)
      onSegment()
    }
  }
  const nouveauSegment = () => {
    const r = new MediaRecorder(flux.current, typeAudio() ? { mimeType: typeAudio(), audioBitsPerSecond: 32000 } : undefined)
    const morceaux = []
    const n = numero.current++
    r.ondataavailable = (e) => e.data.size && morceaux.push(e.data)
    r.onstop = () => envoyer(new Blob(morceaux, { type: r.mimeType.split(';')[0] || 'audio/webm' }), n)
    r.start()
    rec.current = r
  }
  const demarrer = async () => {
    setErreur('')
    try {
      flux.current = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
    } catch {
      return setErreur('Micro refusé : autorisez le micro pour ce site dans les réglages du navigateur.')
    }
    verrou.current = await navigator.wakeLock?.request('screen').catch(() => null) // l'écran ne se met pas en veille
    nouveauSegment()
    debut.current = Date.now()
    setActif(true)
    rotation.current = setInterval(() => {
      rec.current?.stop()
      nouveauSegment()
    }, SEGMENT_MS)
  }
  const arreter = () => {
    clearInterval(rotation.current)
    rec.current?.stop()
    flux.current?.getTracks().forEach((t) => t.stop())
    verrou.current?.release?.()
    setActif(false)
  }
  useEffect(() => {
    if (!actif) return
    const i = setInterval(() => setDuree(Date.now() - debut.current), 500)
    return () => clearInterval(i)
  }, [actif])
  // En quittant l'écran : on coupe proprement (le dernier segment est envoyé) et on libère le micro
  useEffect(() => () => { if (rec.current?.state === 'recording') arreter() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <section className="carte">
      <div className="carte-titre"><h2><Mic aria-hidden /> Enregistrement</h2><Loi>RGPD : accord recueilli · audio effacé après transcription</Loi></div>
      <div className="enregistreur">
        <button className={'bouton-micro' + (actif ? ' actif' : ' pret')} onClick={actif ? arreter : demarrer} aria-label={actif ? 'Arrêter l’enregistrement' : 'Démarrer l’enregistrement'}>
          {actif ? <Square size={38} fill="#fff" /> : <Mic size={42} />}
        </button>
        <div>
          <div className="chrono" aria-live="off">{minutes(duree)}</div>
          <div style={{ color: 'var(--gris)' }} aria-live="polite">{actif ? 'Enregistrement en cours… (envoi automatique toutes les 10 minutes)' : 'Prêt. Jusqu’à 1 h 30 et plus, sans limite.'}{envois > 0 && <> · <Loader2 size={14} className="tourne" /> transcription de {envois} segment(s)</>}</div>
        </div>
      </div>
      <Erreur texte={erreur} />
      {!window.MediaRecorder && <div className="alerte rouge">Ce navigateur ne sait pas enregistrer : utilisez Chrome, Edge, Firefox ou Safari récent.</div>}
    </section>
  )
}

function EditeurDevis({ audit, recharger }) {
  const [agir, occupe] = useAction()
  const [d, setD] = useState(audit.devis)
  const [valider, setValider] = useState(null)
  const modifie = JSON.stringify(d) !== JSON.stringify(audit.devis)
  const valide = audit.statut === 'valide'
  const majL = (i, k, v) => setD({ ...d, lignes: d.lignes.map((l, n) => (n === i ? { ...l, [k]: v } : l)) })
  const total = d.lignes.reduce((s, l) => s + (Number(l.quantite) || 0) * (Number(l.prixUnitaire) || 0), 0)
  const s = audit.synthese || {}
  const word = async () => {
    const fichier = await genererDocx({
      titre: `Proposition de formation ${d.numero || ''}`.trim(),
      sujet: d.client?.nom,
      organisme: { nom: 'YEBA FORMATIONS', siret: '814 622 262 00032', nda: '04973676397', prefecture: 'préfet de région de La Réunion' },
      blocs: [
        { h1: `Proposition de formation — ${d.client?.nom || ''}` },
        { p: d.numero ? `Devis ${d.numero} du ${d.date}, valable jusqu’au ${d.validite}.` : 'Projet de devis (non numéroté).' },
        { h2: 'Votre contexte' }, { p: d.contexte || '' },
        { h2: 'Vos besoins' }, ...(d.besoins || []).map((b) => ({ li: `${b.besoin}${b.citation ? ` — « ${b.citation} »` : ''}` })),
        { h2: 'Notre proposition' },
        { table: { entetes: ['Désignation', 'Quantité', 'Prix unitaire HT', 'Total HT'], largeurs: [52, 16, 16, 16], lignes: d.lignes.map((l) => [`${l.designation}${l.detail ? '\n' + l.detail : ''}`, `${l.quantite} ${l.unite}`, euros(l.prixUnitaire), euros(l.quantite * l.prixUnitaire)]) } },
        { gras: `Total : ${euros(total)} HT — TVA non applicable, art. 293 B du CGI.` },
        { encadre: 'Formation éligible à une prise en charge par votre OPCO selon vos droits. Organisme certifié Qualiopi (n° 25FOR02027.1) au titre des actions de formation.' },
        { signatures: ['Pour YEBA FORMATIONS — Aurélien LUMEKA', `Pour ${d.client?.nom || 'le client'} — bon pour accord`] },
      ],
    })
    telecharger({ fichier, nom: `${d.numero || 'devis-brouillon'}.docx` })
  }
  return (
    <>
      {s.contexte && (
        <section className="carte">
          <div className="carte-titre"><h2><Sparkles aria-hidden /> Ce que j’ai compris</h2><Loi>IA Act : aide à la rédaction, à relire</Loi></div>
          <p>{s.contexte}</p>
          {d.besoins?.length > 0 && <ul>{d.besoins.map((b, i) => <li key={i}><strong>{b.besoin}</strong> <span className={'etiquette ' + (b.priorite === 'haute' ? 'rouge' : b.priorite === 'moyenne' ? 'orange' : '')}>{b.priorite}</span>{b.citation && <div style={{ color: 'var(--gris)' }}><Quote size={14} /> « {b.citation} »</div>}</li>)}</ul>}
          {s.pointsAClarifier?.length > 0 && <div className="alerte orange"><HelpCircle aria-hidden /><div><strong>À clarifier avec le client</strong><ul style={{ margin: 0, paddingLeft: 18 }}>{s.pointsAClarifier.map((p, i) => <li key={i}>{p}</li>)}</ul></div></div>}
          {s.contraintes?.handicap && <div className="alerte"><AlertTriangle aria-hidden /> Handicap / aménagement évoqué : {s.contraintes.handicap} — à traiter avec le référent handicap (RNQ 26).</div>}
        </section>
      )}
      <section className="carte">
        <div className="carte-titre"><h2>Devis {d.numero || '(projet)'}</h2>{valide ? <span className="etiquette vert"><CheckCircle2 size={14} /> validé</span> : <span className="etiquette orange">à valider</span>}</div>
        {d.alertes?.map((a, i) => <div key={i} className="alerte orange"><AlertTriangle aria-hidden /> {a}</div>)}
        <p style={{ color: 'var(--gris)' }}>Prix repris du catalogue (Airtable) : jamais inventés par l’IA. Tout est modifiable avant validation.</p>
        <div className="defilement" tabIndex={0} role="region" aria-label="Tableau (faire défiler horizontalement si besoin)"><table>
          <thead><tr><th>Désignation</th><th className="nombre">Qté</th><th>Unité</th><th className="nombre">PU HT</th><th className="nombre">Total</th><th>Source</th>{!valide && <th></th>}</tr></thead>
          <tbody>{d.lignes.map((l, i) => (
            <tr key={i}>
              <td>{valide ? l.designation : <textarea aria-label="Désignation" rows={2} value={l.designation} onChange={(e) => majL(i, 'designation', e.target.value)} />}</td>
              <td className="nombre">{valide ? l.quantite : <input aria-label="Quantité" type="number" step="0.5" min="0" value={l.quantite} onChange={(e) => majL(i, 'quantite', e.target.value)} style={{ width: 90 }} />}</td>
              <td>{valide ? l.unite : <input aria-label="Unité" type="text" value={l.unite} onChange={(e) => majL(i, 'unite', e.target.value)} style={{ width: 130 }} />}</td>
              <td className="nombre">{valide ? euros(l.prixUnitaire) : <input aria-label="Prix unitaire" type="number" step="0.01" min="0" value={l.prixUnitaire} onChange={(e) => majL(i, 'prixUnitaire', e.target.value)} style={{ width: 110 }} />}</td>
              <td className="nombre">{euros((Number(l.quantite) || 0) * (Number(l.prixUnitaire) || 0))}</td>
              <td><small>{l.source}</small></td>
              {!valide && <td><button className="bouton discret petit" aria-label="Supprimer la ligne" onClick={() => setD({ ...d, lignes: d.lignes.filter((_, n) => n !== i) })}><Trash2 size={18} /></button></td>}
            </tr>
          ))}</tbody>
          <tfoot><tr><td colSpan={4} className="nombre"><strong>Total HT</strong></td><td className="nombre"><strong>{euros(total)}</strong></td></tr></tfoot>
        </table></div>
        {!valide && <button className="bouton secondaire petit" style={{ marginTop: 10 }} onClick={() => setD({ ...d, lignes: [...d.lignes, { designation: '', quantite: 1, unite: 'jour', prixUnitaire: 0, source: 'ajout du directeur' }] })}><Plus size={16} /> Ligne</button>}
        <Champ label="Mot d’accompagnement (repris dans l’e-mail)" id="dv-mot"><textarea id="dv-mot" rows={5} disabled={valide} value={d.mot || ''} onChange={(e) => setD({ ...d, mot: e.target.value })} /></Champ>
        <div className="boutons">
          {!valide && modifie && <button className="bouton secondaire" disabled={occupe} onClick={async () => (await agir(() => api.corrigerDevis(audit.id, d), 'Devis enregistré.')) && recharger()}>Enregistrer mes modifications</button>}
          {!valide && <button className="bouton or" disabled={occupe || modifie} onClick={() => setValider({ email: '', nom: audit.contact || '', civilite: '' })}><Stamp /> Valider le devis</button>}
          <button className="bouton secondaire" onClick={() => ouvrirDocument(`/api/pilotage/audits/${audit.id}/document`)}><FileText /> Aperçu / PDF</button>
          <button className="bouton secondaire" onClick={word}><FileDown /> Word</button>
        </div>
        {modifie && !valide && <p style={{ color: 'var(--orange)', marginTop: 8 }}>Enregistrez vos modifications avant de valider.</p>}
      </section>
      {valider && (
        <Modale titre="À qui adresser le devis ?" onFermer={() => setValider(null)}>
          <p>{s.interlocuteurs?.length ? `Interlocuteurs entendus : ${s.interlocuteurs.map((i) => [i.nom, i.fonction].filter(Boolean).join(', ')).join(' ; ')}.` : 'Aucun interlocuteur identifié dans l’enregistrement.'}</p>
          <form onSubmit={async (e) => { e.preventDefault(); (await agir(() => api.validerDevis(audit.id, valider), 'Devis numéroté. L’e-mail attend ta validation dans « À valider ».')) && (setValider(null), recharger()) }}>
            <div className="grille g3">
              <Champ label="E-mail *" id="dv-mail"><input id="dv-mail" type="email" required value={valider.email} onChange={(e) => setValider({ ...valider, email: e.target.value })} /></Champ>
              <Champ label="Civilité" id="dv-civ"><select id="dv-civ" value={valider.civilite} onChange={(e) => setValider({ ...valider, civilite: e.target.value })}><option value="">—</option><option>Madame</option><option>Monsieur</option></select></Champ>
              <Champ label="Nom du contact" id="dv-nom" aide="Vide : « Madame, Monsieur »"><input id="dv-nom" type="text" value={valider.nom} onChange={(e) => setValider({ ...valider, nom: e.target.value })} /></Champ>
            </div>
            <button className="bouton or">Valider et préparer l’e-mail</button>
          </form>
        </Modale>
      )}
    </>
  )
}

function Detail({ id, aller, services }) {
  const a = useCharger(() => api.audit(id), [id])
  const [agir, occupe] = useAction()
  const [notes, setNotes] = useState('')
  if (a.charge && !a.donnees) return <Chargement />
  if (a.erreur) return <Erreur texte={a.erreur} />
  const x = a.donnees
  const texte = x.segments.map((s) => s.texte).join(' ')
  const enErreur = x.segments.filter((s) => s.erreur)
  return (
    <>
      <button className="bouton discret" onClick={() => aller('audits')}><ArrowLeft /> Audits</button>
      <div className="entete"><div><h1>{x.client || 'Audit'}</h1><div className="filet-or" /><p>{x.contact}{x.lieu ? ` · ${x.lieu}` : ''} · {x.date}</p></div></div>
      {!services?.ia && <div className="alerte rouge">L’IA n’est pas configurée (ANTHROPIC_API_KEY pour Claude) : l’analyse et le devis automatique sont indisponibles.</div>}
      {!services?.transcription && <div className="alerte orange">Aucun service de transcription (Claude ne transcrit pas l’audio) : l’enregistrement est désactivé. Collez la transcription ou vos notes ci-dessous, ou faites installer whisper.cpp sur le serveur (WHISPER_URL, rien ne sort de chez vous).</div>}
      {x.statut === 'enregistrement' && services?.transcription && <Enregistreur audit={x} onSegment={a.recharger} />}
      <section className="carte">
        <div className="carte-titre"><h2>Transcription — {x.segments.length} segment(s)</h2>{enErreur.length > 0 && <button className="bouton secondaire petit" disabled={occupe} onClick={async () => (await agir(() => api.retranscrire(x.id), 'Transcription relancée.')) && a.recharger()}><RotateCcw size={16} /> Relancer {enErreur.length} segment(s)</button>}</div>
        {x.segments.length ? <p style={{ whiteSpace: 'pre-wrap', maxHeight: 260, overflow: 'auto', background: '#f8f9fc', padding: 12, borderRadius: 10 }}>{texte || '…'}</p> : <p className="vide">Démarrez l’enregistrement : le texte apparaîtra ici au fil des segments.</p>}
        {!x.devis && (
          <>
            <Champ label={services?.transcription ? 'Vos notes (ajoutées à la transcription)' : 'Transcription ou notes de l’entretien'} id="au-notes"><textarea id="au-notes" rows={services?.transcription ? 4 : 12} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Budget évoqué, dates souhaitées, détails non dits à voix haute…" /></Champ>
            <button className="bouton or" disabled={occupe || !services?.ia} onClick={async () => (await agir(() => api.analyserAudit(x.id, notes), 'Devis préparé : relis-le.')) && a.recharger()}>{occupe ? <Loader2 className="tourne" /> : <Sparkles />} Préparer le devis</button>
          </>
        )}
      </section>
      {x.devis && <EditeurDevis audit={x} recharger={a.recharger} />}
    </>
  )
}

export default function Audits({ cible, aller, services }) {
  const l = useCharger(() => (cible ? Promise.resolve(null) : api.audits()), [cible])
  const [agir, occupe] = useAction()
  const [nouveau, setNouveau] = useState(null)
  if (cible) return <Detail id={cible} aller={aller} services={services} />
  if (l.charge && !l.donnees) return <Chargement />
  return (
    <>
      <div className="entete">
        <div><h1>Audits & devis</h1><div className="filet-or" /><p>Enregistrez le rendez-vous, sortez avec le devis : besoins cités mot pour mot, prix du catalogue, envoi après votre accord.</p></div>
        <button className="bouton" onClick={() => setNouveau({ client: '', contact: '', lieu: '', consentement: false })}><Mic /> Nouvel audit</button>
      </div>
      <Erreur texte={l.erreur} />
      <section className="carte">
        {l.donnees?.length ? (
          <table><thead><tr><th>Client</th><th>Date</th><th className="nombre">Durée</th><th>Statut</th></tr></thead>
            <tbody>{l.donnees.map((x) => <tr key={x.id} onClick={() => aller('audits', x.id)} style={{ cursor: 'pointer' }}><td><strong>{x.client}</strong><br /><small>{x.contact}</small></td><td>{x.date}</td><td className="nombre">≈ {x.minutes} min</td><td><span className={'etiquette ' + (x.statut === 'valide' ? 'vert' : 'orange')}>{x.statut === 'valide' ? `devis ${x.devis?.numero}` : x.statut === 'a_valider' ? 'devis à valider' : 'enregistrement'}</span></td></tr>)}</tbody></table>
        ) : <p className="vide">Aucun audit. Au prochain rendez-vous, ouvrez le Pilotage sur votre téléphone.</p>}
      </section>
      {nouveau && (
        <Modale titre="Nouvel audit" onFermer={() => setNouveau(null)}>
          <form onSubmit={async (e) => { e.preventDefault(); const r = await agir(() => api.nouvelAudit(nouveau)); if (r) aller('audits', r.id) }}>
            <Champ label="Entreprise *" id="na-c"><input id="na-c" type="text" required value={nouveau.client} onChange={(e) => setNouveau({ ...nouveau, client: e.target.value })} /></Champ>
            <Champ label="Interlocuteur" id="na-i"><input id="na-i" type="text" value={nouveau.contact} onChange={(e) => setNouveau({ ...nouveau, contact: e.target.value })} /></Champ>
            <Champ label="Lieu" id="na-l"><input id="na-l" type="text" value={nouveau.lieu} onChange={(e) => setNouveau({ ...nouveau, lieu: e.target.value })} /></Champ>
            <label className="case" style={{ margin: '8px 0 16px' }}>
              <input type="checkbox" required checked={nouveau.consentement} onChange={(e) => setNouveau({ ...nouveau, consentement: e.target.checked })} />
              <span>J’ai informé les personnes présentes que l’échange est enregistré pour préparer le devis, que l’audio est effacé après transcription, et elles l’ont accepté. <Loi>RGPD art. 6, 13</Loi></span>
            </label>
            <button className="bouton" disabled={occupe}>Commencer</button>
          </form>
        </Modale>
      )}
    </>
  )
}
