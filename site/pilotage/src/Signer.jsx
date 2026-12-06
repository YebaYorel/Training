import { useState } from 'react'
import { FileSignature, Stamp, PenLine, RefreshCw, CheckCircle2, ExternalLink, Upload, Trash2, Download } from 'lucide-react'
import { api, dateFr, urlFichier } from './api.js'
import { Chargement, Erreur, Loi, useAction, useCharger } from './ui.jsx'

/** Dépôt de l'image de signature manuscrite ou du tampon (PNG fond transparent conseillé, 300 Ko max.). */
function Paraphe({ sorte, etat, onMaj }) {
  const [agir, occupe] = useAction()
  const [v, setV] = useState(0)
  const I = sorte === 'signature' ? PenLine : Stamp
  return (
    <div className="carte">
      <h3><I aria-hidden /> {sorte === 'signature' ? 'Ma signature' : 'Mon tampon'}</h3>
      {etat ? <img className="apercu-paraphe" src={`/api/pilotage/paraphe/${sorte}?v=${v}`} alt={sorte === 'signature' ? 'Aperçu de votre signature' : 'Aperçu de votre tampon'} /> : <p className="vide">Pas encore déposé.</p>}
      {etat && <p className="aide-texte">Déposé le {dateFr(etat.date, { day: 'numeric', month: 'long', year: 'numeric' })} — empreinte {etat.empreinte}</p>}
      <label className="bouton secondaire petit" style={{ display: 'inline-flex' }}>
        <Upload size={16} /> {etat ? 'Remplacer' : 'Déposer'} (PNG ou JPEG)
        <input className="visuellement-cache" type="file" accept="image/png,image/jpeg" disabled={occupe} onChange={async (e) => {
          const f = e.target.files[0]
          if (!f) return
          if (f.size > 300 * 1024) return alert('Image trop lourde (300 Ko maximum).')
          if ((await agir(() => api.deposerParaphe(sorte, f), 'Image enregistrée sur le serveur (UE).'))) { setV(Date.now()); onMaj() }
        }} />
      </label>
      {etat && <button className="bouton discret petit" disabled={occupe} onClick={async () => confirm('Retirer cette image ? Les documents déjà signés ne changent pas.') && (await agir(() => api.retirerParaphe(sorte), 'Image retirée.')) && onMaj()}><Trash2 size={16} /> Retirer</button>}
    </div>
  )
}

/** Signer et tamponner N'IMPORTE QUEL PDF (procédure, contrat de sous-traitance, attestation reçue…). */
function SignerPdf({ pret }) {
  const [agir, occupe] = useAction()
  const [titre, setTitre] = useState('')
  const [page, setPage] = useState('derniere')
  const [resultat, setResultat] = useState(null)
  return (
    <section className="carte">
      <div className="carte-titre"><h2><FileSignature aria-hidden /> Signer et tamponner un PDF</h2><Loi>eIDAS art. 25 : signature simple</Loi></div>
      <p>Déposez un PDF (DOC-14, DOC-25, contrat de sous-traitance…) : votre signature, votre tampon et une mention datée sont apposés en bas à droite de la page choisie. Les empreintes de l’original et du document signé vont au journal de preuves.</p>
      {!pret && <div className="alerte orange">Déposez d’abord votre signature et/ou votre tampon ci-dessus.</div>}
      <div className="grille g2">
        <div className="champ"><label htmlFor="sp-titre">Nom du document</label><input id="sp-titre" type="text" maxLength={160} value={titre} onChange={(e) => setTitre(e.target.value)} placeholder="ex. DOC-14 Procédure réclamations v2" /></div>
        <div className="champ"><label htmlFor="sp-page">Page</label><select id="sp-page" value={page} onChange={(e) => setPage(e.target.value)}><option value="derniere">Dernière page</option><option value="premiere">Première page</option></select></div>
      </div>
      <label className="bouton" style={{ display: 'inline-flex' }} aria-disabled={!pret || occupe}>
        <Upload /> Choisir le PDF à signer
        <input className="visuellement-cache" type="file" accept="application/pdf" disabled={!pret || occupe} onChange={async (e) => {
          const f = e.target.files[0]
          if (!f) return
          const r = await agir(() => api.signerPdf(f, titre || f.name.replace(/\.pdf$/i, ''), page), 'PDF signé et tamponné.')
          if (r) setResultat(r)
          e.target.value = ''
        }} />
      </label>
      {resultat && (
        <div className="alerte vert" style={{ marginTop: 12 }}>
          <CheckCircle2 aria-hidden /> Signé. <a href={urlFichier(resultat.signe)} target="_blank" rel="noopener noreferrer"><Download size={16} /> Ouvrir le PDF signé</a> — empreinte {resultat.empreinteSigne.slice(0, 16)}…
        </div>
      )}
    </section>
  )
}

export default function Signer({ aller }) {
  const s = useCharger(() => api.aSigner())
  const [agir, occupe] = useAction()
  if (s.charge && !s.donnees) return <Chargement />
  if (s.erreur) return <Erreur texte={s.erreur} />
  const { officiels, paraphe, enAttente } = s.donnees
  const pret = !!(paraphe.signature || paraphe.tampon)
  return (
    <>
      <div className="entete"><div><h1>À signer</h1><div className="filet-or" /><p>Vos documents officiels à valider, vos signatures attendues de la part des clients et stagiaires, et votre signature + tampon à apposer où vous le décidez.</p></div><Loi>Qualiopi ind. 32 · eIDAS</Loi></div>

      <section className="carte">
        <div className="carte-titre"><h2>Documents officiels « À valider par le dirigeant »</h2>
          <button className="bouton secondaire petit" disabled={occupe} onClick={async () => (await agir(() => api.rafraichirOfficiels(), (r) => `${r.liste.length} document(s) à valider dans Airtable (1 appel).`)) && s.recharger()}><RefreshCw size={16} /> Actualiser depuis Airtable</button>
        </div>
        <p className="aide-texte">{officiels.date ? `Liste lue le ${new Date(officiels.date).toLocaleString('fr-FR', { timeZone: 'Indian/Reunion', dateStyle: 'short', timeStyle: 'short' })}.` : 'Jamais lue : cliquez sur « Actualiser ».'} Tant que vous ne validez pas, la version précédente reste en vigueur.</p>
        {!officiels.liste.length ? <p className="vide">Aucun document en attente.</p> : (
          <ul className="liste-registre">{officiels.liste.map((d) => (
            <li key={d.rec}>
              <div><strong>{d.ref} — {d.titre}</strong><div className="meta"><span>version {d.version || '?'}</span>{d.pdf && <a href={d.pdf} target="_blank" rel="noopener noreferrer"><ExternalLink size={14} /> PDF (Drive)</a>}</div></div>
              <button className="bouton petit" disabled={occupe} onClick={async () => confirm(`Valider ${d.ref} ? Il passera « En vigueur » dans Airtable. Pensez à signer et tamponner le PDF ci-dessous et à le reverser dans le Drive.`) && (await agir(() => api.validerOfficiel(d.rec), `${d.ref} est en vigueur.`)) && s.recharger()}><CheckCircle2 size={16} /> Je valide</button>
            </li>
          ))}</ul>
        )}
      </section>

      <section className="carte">
        <h2>Ma signature et mon tampon</h2>
        <p className="aide-texte">Stockés uniquement sur votre serveur (UE), jamais dans Airtable ni dans GitHub. Apposés seulement quand VOUS le demandez, depuis votre session protégée par la double authentification.</p>
        <div className="grille g2">
          <Paraphe sorte="signature" etat={paraphe.signature} onMaj={s.recharger} />
          <Paraphe sorte="tampon" etat={paraphe.tampon} onMaj={s.recharger} />
        </div>
        <p className="aide-texte">Sur les documents de session (attestation, certificat de réalisation, convocation, feuille d’émargement…) : bouton « Signer et tamponner » dans l’onglet Documents de la formation.</p>
      </section>

      <SignerPdf pret={pret} />

      <section className="carte">
        <h2>Signatures attendues (clients et stagiaires)</h2>
        {!enAttente.length ? <p className="vide">Aucune signature en attente.</p> : (
          <ul className="liste-registre">{enAttente.map((x) => (
            <li key={x.id}><div><strong>{x.titre}</strong><div className="meta"><span>{x.signataire}</span><span>demandée le {dateFr(x.depuis)}</span></div></div>
              {x.formation && <button className="bouton discret petit" onClick={() => aller('formations', `${x.formation}:documents`)}>Ouvrir</button>}</li>
          ))}</ul>
        )}
      </section>
    </>
  )
}
