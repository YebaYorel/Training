import { useEffect, useRef, useState } from 'react'
import { CheckCircle2, XCircle, Loader2, FileText, Download, ZoomIn, PenLine, Eraser, CalendarDays, MapPin, Video, Phone, Accessibility, Send, ExternalLink, ClipboardCheck, Hand, ArrowLeft } from 'lucide-react'
import { BarreAccessibilite, Ecouter } from '../Accessibilite.jsx'

// Écrans publics sans compte : signature d'un document, espace personnel (stagiaire ou client), inscription en ligne.
// Aucun cookie, aucun traceur ; tout passe par un lien personnel signé (HMAC) et limité dans le temps.

async function appel(chemin, corps) {
  const r = await fetch(chemin, { method: corps ? 'POST' : 'GET', headers: corps ? { 'Content-Type': 'application/json' } : {}, body: corps ? JSON.stringify(corps) : undefined, credentials: 'omit' })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(j.erreur || 'Connexion impossible, réessayez.')
  return j
}
async function texte(chemin) {
  const r = await fetch(chemin, { credentials: 'omit' })
  if (!r.ok) throw new Error('Lecture impossible.')
  return r.text()
}
const avec = (lien, q) => lien + (lien.includes('?') ? '&' : '?') + q
const dateLongue = (iso) => (iso ? new Date(iso + 'T12:00:00Z').toLocaleDateString('fr-FR', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : '')

const Attente = () => <div className="ecran centre"><Loader2 className="tourne" size={48} aria-hidden /><p role="status">Chargement…</p></div>
const Echec = ({ texte: t, conseil }) => <div className="ecran centre"><XCircle size={64} aria-hidden /><h1>{t}</h1>{conseil && <p>{conseil}</p>}</div>

/** Boutons d'un document : lire, grands caractères, écouter, PDF. */
function BoutonsDocument({ lien, titre, gros = true }) {
  return (
    <div className="actions-doc">
      <a className="secondaire" href={lien} target="_blank" rel="noopener" aria-label={`Lire : ${titre} (nouvel onglet)`}><FileText aria-hidden /> Lire</a>
      {gros && <a className="secondaire" href={avec(lien, 'gros=1')} target="_blank" rel="noopener" aria-label={`Grands caractères : ${titre} (nouvel onglet)`}><ZoomIn aria-hidden /> Grands caractères</a>}
      <Ecouter charger={() => texte(avec(lien, 'format=texte'))} libelle="Écouter" petit={false} className="grand-bouton" />
      <a className="secondaire" href={avec(lien, 'format=pdf')} aria-label={`Télécharger en PDF : ${titre}`}><Download aria-hidden /> PDF</a>
    </div>
  )
}

/* ---------- Tracé de signature (facultatif) ---------- */
function Trace({ onChange }) {
  const ref = useRef()
  const dessine = useRef(false)
  const vide = useRef(true)
  useEffect(() => {
    const c = ref.current
    const ctx = c.getContext('2d')
    const r = c.getBoundingClientRect()
    c.width = r.width * 2
    c.height = r.height * 2
    ctx.scale(2, 2)
    ctx.lineWidth = 2.5
    ctx.lineCap = 'round'
    ctx.strokeStyle = '#121212'
  }, [])
  const point = (e) => {
    const r = ref.current.getBoundingClientRect()
    return [e.clientX - r.left, e.clientY - r.top]
  }
  const debut = (e) => {
    dessine.current = true
    ref.current.setPointerCapture(e.pointerId)
    const ctx = ref.current.getContext('2d')
    ctx.beginPath()
    ctx.moveTo(...point(e))
  }
  const bouge = (e) => {
    if (!dessine.current) return
    const ctx = ref.current.getContext('2d')
    ctx.lineTo(...point(e))
    ctx.stroke()
    vide.current = false
  }
  const fin = () => {
    if (!dessine.current) return
    dessine.current = false
    onChange(vide.current ? null : ref.current.toDataURL('image/png'))
  }
  const effacer = () => {
    const c = ref.current
    c.getContext('2d').clearRect(0, 0, c.width, c.height)
    vide.current = true
    onChange(null)
  }
  return (
    <div className="trace">
      <canvas ref={ref} aria-label="Zone de signature tracée au doigt ou à la souris (facultatif)" role="img" onPointerDown={debut} onPointerMove={bouge} onPointerUp={fin} onPointerLeave={fin} />
      <button type="button" className="secondaire" onClick={effacer}><Eraser aria-hidden /> Effacer le tracé</button>
    </div>
  )
}

/* ---------- Signature d'une convention ou d'un contrat ---------- */
export function Signature({ jeton }) {
  const [v, setV] = useState(null)
  const [erreur, setErreur] = useState('')
  const [f, setF] = useState({ nom: '', lu: false, accepte: false, trace: null })
  const [envoi, setEnvoi] = useState(false)
  const [msg, setMsg] = useState('')
  const doc = `/p/doc/s/${encodeURIComponent(jeton)}`
  useEffect(() => { appel(`/p/api/signature/${encodeURIComponent(jeton)}`).then(setV, (e) => setErreur(e.message)) }, [jeton])
  useEffect(() => { document.title = 'Signature du document' }, [])
  if (erreur) return <Echec texte={erreur} conseil="Demandez un nouveau lien à l’organisme de formation." />
  if (!v) return <Attente />
  const signer = async (e) => {
    e.preventDefault()
    setEnvoi(true)
    setMsg('')
    try {
      setV(await appel(`/p/api/signature/${encodeURIComponent(jeton)}`, f))
    } catch (x) {
      setMsg(x.message)
    } finally {
      setEnvoi(false)
    }
  }
  if (v.statut === 'signee')
    return (
      <div className="ecran centre">
        <CheckCircle2 size={72} className="ok" aria-hidden />
        <h1>Document signé. Merci !</h1>
        <p>Signé le {new Date(v.signeLe).toLocaleString('fr-FR', { timeZone: 'Indian/Reunion' })} (heure de La Réunion).</p>
        {v.retractation && <p className="encadre">{v.retractation}</p>}
        <BoutonsDocument lien={doc} titre={v.titre} gros={false} />
        <p className="aide">Gardez une copie : téléchargez le PDF.</p>
      </div>
    )
  if (v.statut !== 'a_signer') return <Echec texte={v.statut === 'expiree' ? 'Ce lien a expiré.' : 'Ce lien n’est plus valable.'} conseil="Demandez un nouveau lien à l’organisme de formation." />
  return (
    <form className="ecran large" onSubmit={signer}>
      <h1><PenLine aria-hidden /> {v.titre}</h1>
      <p>Bonjour <strong>{v.signataire}</strong>, lisez le document ci-dessous (ou écoutez-le), puis signez en bas de page. Cela prend deux minutes.</p>
      <BoutonsDocument lien={doc} titre={v.titre} gros={false} />
      <iframe className="apercu-doc" src={doc} title={`Document à signer : ${v.titre}`} />
      {v.retractation && <p className="encadre">{v.retractation}</p>}
      <fieldset className="signer">
        <legend>Signature</legend>
        <label className="case-grande"><input type="checkbox" checked={f.lu} onChange={(e) => setF({ ...f, lu: e.target.checked })} required /> <span>J’ai lu (ou écouté) le document en entier.</span></label>
        <label className="case-grande"><input type="checkbox" checked={f.accepte} onChange={(e) => setF({ ...f, accepte: e.target.checked })} required /> <span>J’accepte de le signer électroniquement.</span></label>
        <label htmlFor="sig-nom">Recopiez votre prénom et votre nom : <strong>{v.signataire}</strong></label>
        <input id="sig-nom" type="text" autoComplete="name" required minLength={3} maxLength={120} value={f.nom} onChange={(e) => setF({ ...f, nom: e.target.value })} />
        <p className="aide">Tracé (facultatif) : signez avec le doigt ou la souris.</p>
        <Trace onChange={(t) => setF((x) => ({ ...x, trace: t }))} />
        {msg && <p className="erreur" role="alert">{msg}</p>}
        <button className="principal plein" disabled={envoi || !f.lu || !f.accepte || f.nom.trim().length < 3}>{envoi ? <Loader2 className="tourne" aria-hidden /> : <PenLine aria-hidden />} Je signe</button>
        <p className="aide">Signature électronique (règlement européen eIDAS, art. 25). Sont conservés : la date, l’empreinte du document, et une empreinte non réversible de votre connexion. Aucun cookie.</p>
      </fieldset>
    </form>
  )
}

/* ---------- Émargement électronique (demi-journée en cours) ---------- */
const DEMI = { matin: 'ce matin', 'apres-midi': 'cet après-midi' }
function Emargement({ jeton, etat, onMaj }) {
  const [present, setPresent] = useState(false)
  const [trace, setTrace] = useState(null)
  const [msg, setMsg] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const ouvert = etat.find((x) => x.ouvert && !x.signe)
  const fait = etat.filter((x) => x.signe)
  if (!etat.length) return null
  return (
    <section className={'encadre' + (ouvert ? ' urgent' : '')} aria-labelledby="t-emg">
      <h3 id="t-emg"><Hand aria-hidden /> Émargement du jour</h3>
      {fait.map((x) => <p key={x.demi}><CheckCircle2 aria-hidden className="ok" /> Présence enregistrée {DEMI[x.demi]}.</p>)}
      {ouvert ? (
        <form onSubmit={async (e) => {
          e.preventDefault()
          setEnvoi(true)
          setMsg('')
          try {
            const r = await appel(`/p/api/espace/${encodeURIComponent(jeton)}/emarger`, { demi: ouvert.demi, present, trace })
            onMaj(r.emargement)
          } catch (x) {
            setMsg(x.message)
          } finally {
            setEnvoi(false)
          }
        }}>
          <label className="case-grande"><input type="checkbox" checked={present} onChange={(e) => setPresent(e.target.checked)} required /> <span>Je certifie être présent(e) {DEMI[ouvert.demi]}.</span></label>
          <p className="aide">Tracé (facultatif) :</p>
          <Trace onChange={setTrace} />
          {msg && <p className="erreur" role="alert">{msg}</p>}
          <button className="principal plein" disabled={envoi || !present}>{envoi ? <Loader2 className="tourne" aria-hidden /> : <Hand aria-hidden />} J’émarge</button>
        </form>
      ) : !fait.length && <p>L’émargement s’ouvre 30 minutes avant le début de chaque demi-journée.</p>}
    </section>
  )
}

/* ---------- Document à lire, signer ou remplir (formulaire en ligne ou PDF) ---------- */
function DocumentAFaire({ jeton, id, onRetour }) {
  const [v, setV] = useState(null)
  const [erreur, setErreur] = useState('')
  const [valeurs, setValeurs] = useState({})
  const [f, setF] = useState({ nom: '', lu: false, trace: null })
  const [msg, setMsg] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const url = `/p/api/espace/${encodeURIComponent(jeton)}/formulaire/${id}`
  useEffect(() => { appel(url).then(setV, (e) => setErreur(e.message)) }, [url])
  if (erreur) return <Echec texte={erreur} />
  if (!v) return <Attente />
  const retour = <button type="button" className="secondaire" onClick={onRetour}><ArrowLeft aria-hidden /> Retour à mon espace</button>
  if (v.fait) return <div className="ecran centre"><CheckCircle2 size={72} className="ok" aria-hidden /><h1>C’est fait. Merci !</h1><p>Enregistré le {new Date(v.faitLe).toLocaleString('fr-FR', { timeZone: 'Indian/Reunion' })} (heure de La Réunion).</p>{retour}</div>
  const pdf = `/p/doc/e/${encodeURIComponent(jeton)}/fo/${id}`
  const champ = (c) => {
    const val = valeurs[c.nom]
    const maj = (x) => setValeurs({ ...valeurs, [c.nom]: x })
    const ident = 'fo-' + c.nom.replace(/[^A-Za-z0-9_-]/g, '_')
    if (c.type === 'case') return <label key={c.nom} className="case-grande"><input type="checkbox" checked={!!val} onChange={(e) => maj(e.target.checked)} required={c.requis} /> <span>{c.libelle}{c.requis ? ' *' : ''}</span></label>
    if (c.type === 'choix') return <fieldset key={c.nom} className="choix"><legend>{c.libelle}{c.requis ? ' *' : ''}</legend>{c.options.map((o) => <label key={o} className="case-grande"><input type="radio" name={ident} checked={val === o} onChange={() => maj(o)} required={c.requis} /> <span>{o}</span></label>)}</fieldset>
    return <div key={c.nom}><label htmlFor={ident}>{c.libelle}{c.requis ? ' *' : ''}</label>{c.type === 'zone' ? <textarea id={ident} rows={4} maxLength={2000} value={val || ''} onChange={(e) => maj(e.target.value)} required={c.requis} /> : <input id={ident} type="text" maxLength={300} value={val || ''} onChange={(e) => maj(e.target.value)} required={c.requis} />}</div>
  }
  return (
    <form className="ecran large" onSubmit={async (e) => {
      e.preventDefault()
      setEnvoi(true)
      setMsg('')
      try {
        setV(await appel(url, { valeurs, nom: f.nom, lu: f.lu, trace: f.trace }))
      } catch (x) {
        setMsg(x.message)
      } finally {
        setEnvoi(false)
      }
    }}>
      {retour}
      <p className="surtitre">{v.actionLibelle}{v.echeance ? ` — avant le ${dateLongue(v.echeance)}` : ''}</p>
      <h1><ClipboardCheck aria-hidden /> {v.titre}</h1>
      {v.information && <p className="information-doc">{v.information}</p>}
      {v.pdf && <><div className="actions-doc"><a className="secondaire" href={pdf} target="_blank" rel="noopener" aria-label={`Ouvrir le PDF : ${v.titre} (nouvel onglet)`}><FileText aria-hidden /> Ouvrir le PDF (zoom possible)</a></div><iframe className="apercu-doc" src={pdf} title={`Document : ${v.titre}`} /></>}
      {v.champs.map(champ)}
      {v.action !== 'remplir' && <label className="case-grande"><input type="checkbox" checked={f.lu} onChange={(e) => setF({ ...f, lu: e.target.checked })} required /> <span>J’ai lu (ou écouté) le document.</span></label>}
      {v.action === 'signer' && (
        <fieldset className="signer"><legend>Signature</legend>
          <label htmlFor="fo-nom">Recopiez votre prénom et votre nom : <strong>{v.nomAttendu}</strong></label>
          <input id="fo-nom" type="text" autoComplete="name" required minLength={3} maxLength={120} value={f.nom} onChange={(e) => setF({ ...f, nom: e.target.value })} />
          <p className="aide">Tracé (facultatif) :</p>
          <Trace onChange={(t) => setF((x) => ({ ...x, trace: t }))} />
        </fieldset>
      )}
      {msg && <p className="erreur" role="alert">{msg}</p>}
      <button className="principal plein" disabled={envoi}>{envoi ? <Loader2 className="tourne" aria-hidden /> : <Send aria-hidden />} {v.action === 'signer' ? 'Je signe' : v.action === 'lire' ? 'Je confirme ma lecture' : 'J’envoie'}</button>
      <p className="aide">Sont conservés : vos réponses, la date, une empreinte non réversible de votre connexion. Aucune information médicale n’est demandée. Aucun cookie.</p>
    </form>
  )
}

/* ---------- Espace personnel (stagiaire ou client) ---------- */
export function Espace({ jeton, fo }) {
  const [e, setE] = useState(null)
  const [erreur, setErreur] = useState('')
  const [ouvert, setOuvert] = useState(/^frm_[A-Za-z0-9_-]+$/.test(fo || '') ? fo : null)
  const charger = () => appel(`/p/api/espace/${encodeURIComponent(jeton)}`).then(setE, (x) => setErreur(x.message))
  useEffect(() => { charger() }, [jeton])
  useEffect(() => { document.title = 'Mon espace formation' }, [])
  if (erreur) return <Echec texte={erreur} conseil="Demandez un nouveau lien à l’organisme de formation." />
  if (!e) return <Attente />
  if (ouvert) return <DocumentAFaire jeton={jeton} id={ouvert} onRetour={() => { setOuvert(null); charger() }} />
  const f = e.formation
  const aFaire = (e.aFaire || []).filter((x) => !x.fait)
  return (
    <div className="ecran large">
      <p className="surtitre">{e.organisme || 'Votre formation'}</p>
      <h1>Bonjour{e.bonjour ? ` ${e.bonjour}` : ''}</h1>
      <h2>{f.intitule}</h2>
      <Emargement jeton={jeton} etat={e.emargement || []} onMaj={(emargement) => setE({ ...e, emargement })} />
      {aFaire.length > 0 && (
        <section className="encadre urgent" aria-labelledby="t-afaire">
          <h3 id="t-afaire"><ClipboardCheck aria-hidden /> À faire ({aFaire.length})</h3>
          {aFaire.map((x) => <button key={x.id} type="button" className="principal plein" onClick={() => setOuvert(x.id)}>{x.actionLibelle} : {x.titre}{x.echeance ? ` — avant le ${dateLongue(x.echeance)}` : ''}</button>)}
        </section>
      )}
      {e.signatures.length > 0 && (
        <section className="encadre urgent" aria-labelledby="t-sig">
          <h3 id="t-sig"><PenLine aria-hidden /> À signer</h3>
          {e.signatures.map((s) => <a key={s.lien} className="principal plein" href={s.lien}>{s.titre}</a>)}
        </section>
      )}
      <section aria-labelledby="t-dates">
        <h3 id="t-dates"><CalendarDays aria-hidden /> Dates et horaires</h3>
        {f.jours.length ? (
          <ul className="jours">
            {f.jours.map((j) => <li key={j.date}><strong>{dateLongue(j.date)}</strong><span>{j.debut && j.fin ? `de ${j.debut.replace(':', ' h ')} à ${j.fin.replace(':', ' h ')}` : 'horaires communiqués prochainement'}{j.pauses ? ` · pauses : ${j.pauses}` : ''}</span></li>)}
          </ul>
        ) : <p>Du {dateLongue(f.debut)} au {dateLongue(f.fin)}.</p>}
      </section>
      <section aria-labelledby="t-lieu">
        <h3 id="t-lieu">{f.lienVisio ? <Video aria-hidden /> : <MapPin aria-hidden />} Lieu</h3>
        <p>{f.lieu || 'Communiqué prochainement.'}</p>
        {f.lienVisio && <a className="principal" href={f.lienVisio} target="_blank" rel="noopener noreferrer"><Video aria-hidden /> Rejoindre la classe virtuelle <ExternalLink size={18} aria-hidden /></a>}
      </section>
      {f.objectifs.length > 0 && (
        <section aria-labelledby="t-obj">
          <h3 id="t-obj">Ce que vous saurez faire</h3>
          <ul>{f.objectifs.map((o) => <li key={o}>{o}</li>)}</ul>
        </section>
      )}
      <section aria-labelledby="t-docs">
        <h3 id="t-docs"><FileText aria-hidden /> Vos documents</h3>
        {e.documents.length ? e.documents.map((d) => (
          <div key={d.type} className="carte-doc">
            <strong>{d.titre}</strong>
            <BoutonsDocument lien={d.lien} titre={d.titre} />
          </div>
        )) : <p>Vos documents apparaîtront ici dès qu’ils seront prêts.</p>}
      </section>
      {e.contact && (
        <section aria-labelledby="t-contact">
          <h3 id="t-contact"><Phone aria-hidden /> Contacts</h3>
          {e.contact.nom && <p>Votre interlocuteur : <strong>{e.contact.nom}</strong>{e.contact.telephone ? <> · <a href={`tel:${e.contact.telephone.replace(/\s/g, '')}`}>{e.contact.telephone}</a></> : null}{e.contact.email ? <> · <a href={`mailto:${e.contact.email}`}>{e.contact.email}</a></> : null}</p>}
          {e.contact.referentHandicap && <p className="encadre"><Accessibility aria-hidden /> Besoin d’un aménagement (handicap, difficulté de lecture, santé) ? Le référent handicap, <strong>{e.contact.referentHandicap}</strong>{e.contact.referentContact ? ` (${e.contact.referentContact})` : ''}, vous écoute en toute confidentialité.</p>}
        </section>
      )}
      <p className="aide">Lien personnel : ne le transférez pas. Aucun cookie, aucun traceur sur cette page.</p>
    </div>
  )
}

/* ---------- Sessions inter-entreprises et demande d'inscription ---------- */
const VIDE = { nom: '', email: '', telephone: '', entreprise: '', financement: 'entreprise', amenagement: false, message: '', consentement: false, site: '' }
export function Sessions() {
  const [liste, setListe] = useState(null)
  const [erreur, setErreur] = useState('')
  const [choix, setChoix] = useState(null)
  const [f, setF] = useState(VIDE)
  const [envoi, setEnvoi] = useState(false)
  const [msg, setMsg] = useState('')
  const [fini, setFini] = useState('')
  useEffect(() => { appel('/p/api/sessions').then(setListe, (x) => setErreur(x.message)) }, [])
  useEffect(() => { document.title = 'Prochaines sessions de formation' }, [])
  if (erreur) return <Echec texte={erreur} />
  if (!liste) return <Attente />
  if (fini) return <div className="ecran centre"><CheckCircle2 size={72} className="ok" aria-hidden /><h1>{fini}</h1></div>
  const envoyer = async (e) => {
    e.preventDefault()
    setEnvoi(true)
    setMsg('')
    try {
      const r = await appel('/p/api/inscription', { ...f, formation: choix.id })
      setFini(r.message)
    } catch (x) {
      setMsg(x.message)
    } finally {
      setEnvoi(false)
    }
  }
  if (choix)
    return (
      <form className="ecran large" onSubmit={envoyer}>
        <button type="button" className="secondaire" onClick={() => setChoix(null)}>← Toutes les sessions</button>
        <h1>Demande d’inscription</h1>
        <h2>{choix.intitule}</h2>
        <p>Du {dateLongue(choix.debut)} au {dateLongue(choix.fin)}{choix.lieu ? ` · ${choix.lieu}` : ''}</p>
        {choix.listeAttente && <p className="encadre">Session complète : votre demande sera placée sur liste d’attente.</p>}
        <label htmlFor="i-nom">Prénom et nom *</label><input id="i-nom" type="text" autoComplete="name" required minLength={3} maxLength={120} value={f.nom} onChange={(e) => setF({ ...f, nom: e.target.value })} />
        <label htmlFor="i-mail">E-mail *</label><input id="i-mail" type="email" autoComplete="email" required maxLength={200} value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
        <label htmlFor="i-tel">Téléphone</label><input id="i-tel" type="tel" autoComplete="tel" maxLength={30} value={f.telephone} onChange={(e) => setF({ ...f, telephone: e.target.value })} />
        <label htmlFor="i-ent">Entreprise (si votre employeur finance)</label><input id="i-ent" type="text" autoComplete="organization" maxLength={160} value={f.entreprise} onChange={(e) => setF({ ...f, entreprise: e.target.value })} />
        <label htmlFor="i-fin">Qui finance ?</label>
        <select id="i-fin" value={f.financement} onChange={(e) => setF({ ...f, financement: e.target.value })}>
          <option value="entreprise">Mon entreprise</option><option value="opco">L’OPCO de mon entreprise</option><option value="particulier">Moi-même</option><option value="france-travail">France Travail</option><option value="autre">Je ne sais pas encore</option>
        </select>
        <label className="case-grande"><input type="checkbox" checked={f.amenagement} onChange={(e) => setF({ ...f, amenagement: e.target.checked })} /> <span>J’aurai besoin d’un aménagement (accessibilité, rythme, supports…). Le référent handicap me contactera ; inutile de préciser ici.</span></label>
        <label htmlFor="i-msg">Message (facultatif)</label><textarea id="i-msg" rows={3} maxLength={800} value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} />
        <div className="piege" aria-hidden="true"><label htmlFor="i-site">Ne pas remplir</label><input id="i-site" type="text" tabIndex={-1} autoComplete="off" value={f.site} onChange={(e) => setF({ ...f, site: e.target.value })} /></div>
        <label className="case-grande"><input type="checkbox" required checked={f.consentement} onChange={(e) => setF({ ...f, consentement: e.target.checked })} /> <span>J’accepte que ces informations servent uniquement à traiter ma demande d’inscription. *</span></label>
        <p className="aide">Vos données ne sont ni vendues ni transmises. En cas de refus, elles sont effacées sous 3 mois. Vous pouvez demander à tout moment leur consultation, leur correction ou leur effacement (RGPD, art. 15 à 17).</p>
        {msg && <p className="erreur" role="alert">{msg}</p>}
        <button className="principal plein" disabled={envoi}>{envoi ? <Loader2 className="tourne" aria-hidden /> : <Send aria-hidden />} Envoyer ma demande</button>
        <p className="aide">Rien n’est définitif : nous vous recontactons pour confirmer votre inscription et son financement.</p>
      </form>
    )
  return (
    <div className="ecran large">
      <h1>Prochaines sessions de formation</h1>
      {liste.length ? liste.map((s) => (
        <article key={s.id} className="carte-doc">
          <h2>{s.intitule}</h2>
          <p><CalendarDays size={20} aria-hidden /> Du {dateLongue(s.debut)} au {dateLongue(s.fin)}{s.heures ? ` · ${s.heures} heures` : ''}</p>
          <p><MapPin size={20} aria-hidden /> {s.lieu || 'Lieu communiqué prochainement'} · {s.modalite}</p>
          {s.objectifs.length > 0 && <ul>{s.objectifs.slice(0, 5).map((o) => <li key={o}>{o}</li>)}</ul>}
          {s.tarif && <p>Tarif : {Number(s.tarif.montant).toLocaleString('fr-FR')} € HT {({ heure: 'par heure', jour: 'par jour', stagiaire: 'par personne', forfait: '(forfait)' })[s.tarif.unite] || ''} — exonéré de TVA</p>}
          <p className={s.listeAttente ? 'erreur' : 'ok'}>{s.listeAttente ? 'Complet : liste d’attente' : `${s.placesRestantes} place(s) disponible(s)`}</p>
          <button className="principal plein" onClick={() => { setChoix(s); setF(VIDE); scrollTo(0, 0) }}>{s.listeAttente ? 'Rejoindre la liste d’attente' : 'Je m’inscris'}</button>
        </article>
      )) : <p>Aucune session ouverte aux inscriptions pour le moment.</p>}
    </div>
  )
}

/** Barre d'accessibilité des pages publiques (texte plus grand, contraste, lecture). */
export const BarrePublique = BarreAccessibilite
