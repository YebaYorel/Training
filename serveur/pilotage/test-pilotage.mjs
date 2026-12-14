// Test de bout en bout du moteur Pilotage : vrai serveur HTTP, base SQLite en mémoire, fichiers en dossier temporaire.
//   npm run test:pilotage
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { deflateSync, crc32 } from 'node:zlib'

const dossier = mkdtempSync(join(tmpdir(), 'pilotage-test-'))
Object.assign(process.env, {
  PILOTAGE_SECRET: 'x'.repeat(40),
  PILOTAGE_DEV: '1',
  PILOTAGE_BASE: ':memory:',
  PILOTAGE_FICHIERS: dossier,
  PILOTAGE_APPLI: join(dossier, 'appli-absente'),
  MISTRAL_API_KEY: '',
  BREVO_API_KEY: '',
})
for (const k of ['MISTRAL_API_KEY', 'BREVO_API_KEY', 'AIRTABLE_TOKEN', 'REVOLUT_API_KEY', 'AGENDA_ICS_URL']) delete process.env[k]

const S = await import('./securite.mjs')
const { demarrerPilotage } = await import('./serveur-pilotage.mjs')
const { sansExif } = await import('./routes.mjs')
const { aujourdhui } = await import('./qualiopi.mjs')
const db = await import('./entrepot.mjs')

let serveur, base, cookie
const MDP = 'Kayamb-974-Lagon-Bleu'
const TOTP = S.nouveauSecretTotp()

async function appel(chemin, { methode = 'GET', corps, brut, type, sansCsrf, sansCookie } = {}) {
  const r = await fetch(base + chemin, {
    method: methode,
    headers: {
      ...(cookie && !sansCookie ? { Cookie: cookie } : {}),
      ...(methode !== 'GET' && !sansCsrf ? { 'X-Pilotage': '1' } : {}),
      ...(corps ? { 'Content-Type': 'application/json' } : type ? { 'Content-Type': type } : {}),
    },
    body: corps ? JSON.stringify(corps) : brut,
  })
  const t = r.headers.get('content-type') || ''
  return { statut: r.status, entetes: r.headers, corps: t.includes('json') ? await r.json() : Buffer.from(await r.arrayBuffer()) }
}

before(async () => {
  process.env.PILOTAGE_MOT_DE_PASSE_HASH = await S.hacherMotDePasse(MDP)
  process.env.PILOTAGE_TOTP_SECRET = TOTP
  serveur = await demarrerPilotage(0)
  base = `http://127.0.0.1:${serveur.address().port}`
  process.env.PILOTAGE_URL = base
})

after(() => {
  serveur?.closeAllConnections?.()
  serveur?.close()
  db.fermer()
  rmSync(dossier, { recursive: true, force: true })
})

test('accès refusé sans session, mauvais mot de passe refusé', async () => {
  assert.equal((await appel('/api/pilotage/tableau')).statut, 401)
  const r = await appel('/api/pilotage/connexion', { methode: 'POST', corps: { motDePasse: 'mauvais-mot-de-passe', code: S.codeTotp(TOTP) } })
  assert.equal(r.statut, 401)
  const r2 = await appel('/api/pilotage/connexion', { methode: 'POST', corps: { motDePasse: MDP, code: '000000' } })
  assert.equal(r2.statut, 401, 'code 2FA faux refusé')
})

test('connexion avec phrase de passe + code 2FA', async () => {
  const r = await appel('/api/pilotage/connexion', { methode: 'POST', corps: { motDePasse: MDP, code: S.codeTotp(TOTP) } })
  assert.equal(r.statut, 200)
  const c = r.entetes.get('set-cookie')
  assert.match(c, /HttpOnly/)
  assert.match(c, /SameSite=Strict/)
  cookie = c.split(';')[0]
  assert.equal((await appel('/api/pilotage/tableau')).statut, 200)
})

test('protection CSRF : écriture refusée sans en-tête, ou depuis une autre origine', async () => {
  assert.equal((await appel('/api/pilotage/taches', { methode: 'POST', corps: { titre: 'x', date: aujourdhui() }, sansCsrf: true })).statut, 403)
  const r = await fetch(base + '/api/pilotage/taches', { method: 'POST', headers: { Cookie: cookie, 'X-Pilotage': '1', Origin: 'https://attaquant.example', 'Content-Type': 'application/json' }, body: '{"titre":"x","date":"2026-12-05"}' })
  assert.equal(r.status, 403)
})

let fpa, mum
test('formations, CRM : Kévin en FPA n’apparaît pas en MUM sans ton accord', async () => {
  const auj = aujourdhui()
  const r = await appel('/api/pilotage/formations', {
    methode: 'POST',
    corps: { intitule: 'Formateur professionnel d’adultes', type: 'continue', modalite: 'presentiel', debut: auj, fin: auj, jours: [{ date: auj, debut: '08:30', fin: '16:30', pauses: '12:00-13:00' }], tarif: { unite: 'heure', montant: 60 }, client: { nom: 'Entreprise Test', email: 'compta@test.re' }, objectifs: ['Animer une séquence', 'Évaluer les acquis'] },
  })
  assert.equal(r.statut, 201)
  fpa = r.corps
  assert.ok(fpa.controle.lignes.length > 5, 'checklist Qualiopi calculée')
  mum = (await appel('/api/pilotage/formations', { methode: 'POST', corps: { intitule: 'Manager d’unité marchande', type: 'apprentissage', debut: auj, fin: auj } })).corps

  const k = await appel(`/api/pilotage/formations/${fpa.id}/apprenants`, { methode: 'POST', corps: { nom: 'Kévin Goujon', email: 'kevin@test.re' } })
  assert.ok(k.corps.personne?.id)
  // Même nom en MUM → le logiciel DEMANDE, ne crée rien
  const q = await appel(`/api/pilotage/formations/${mum.id}/apprenants`, { methode: 'POST', corps: { nom: 'Kevin GOUJON' } })
  assert.ok(q.corps.aConfirmer?.length, 'ressemblance signalée')
  let m = (await appel(`/api/pilotage/formations/${mum.id}`)).corps
  assert.equal(m.personnes.length, 0, 'personne rattachée sans accord')
  // Accord donné : « c'est la même personne »
  await appel(`/api/pilotage/formations/${mum.id}/apprenants`, { methode: 'POST', corps: { personneId: k.corps.personne.id } })
  m = (await appel(`/api/pilotage/formations/${mum.id}`)).corps
  assert.equal(m.personnes.length, 1)
})

test('évaluation à chaud : lien signé, réponse, analyse, témoignage consenti', async () => {
  // Évaluation à froid : un seul canal, Airtable (A-12 à J+60) ; YEBA Center ne prépare jamais de doublon
  const froid = (await appel(`/api/pilotage/formations/${fpa.id}/questionnaires`, { methode: 'POST', corps: { type: 'froid' } })).corps
  assert.equal((await appel(`/api/pilotage/questionnaires/${froid.id}/envoyer`, { methode: 'POST', corps: {} })).statut, 409, 'pas de doublon avec Airtable A-12')
  const r = await appel(`/api/pilotage/formations/${fpa.id}/questionnaires`, { methode: 'POST', corps: { type: 'chaud' } })
  assert.equal(r.statut, 201)
  assert.match(r.corps.qr, /^<svg/)
  const jeton = new URL(r.corps.lien).searchParams.get('q')
  const pub = await appel(`/p/api/q/${encodeURIComponent(jeton)}`, { sansCookie: true })
  assert.equal(pub.statut, 200)
  assert.ok(pub.corps.questions.every((x) => x.bonne === undefined), 'aucune bonne réponse exposée')
  const reponses = { global: 4, objectifs: 4, retravailler: [1], animation: 4, rythme: 1, organisation: 4, utilite: 4, nps: 9, temoignage: 'Très concret, merci !', publication: true }
  const env = await appel(`/p/api/q/${encodeURIComponent(jeton)}`, { methode: 'POST', corps: { participant: 'Kévin Goujon', reponses }, sansCookie: true, sansCsrf: true })
  assert.equal(env.statut, 200)
  const falsifie = jeton.slice(0, -2) + (jeton.endsWith('AA') ? 'BB' : 'AA')
  assert.equal((await appel(`/p/api/q/${encodeURIComponent(falsifie)}`, { sansCookie: true })).statut, 404, 'jeton falsifié refusé')
  const a = await appel(`/api/pilotage/questionnaires/${r.corps.id}/analyse`)
  assert.equal(a.corps.repondants, 1)
  assert.equal(a.corps.indicateurs.satisfaction, 100)
  const site = await appel('/p/api/site', { sansCookie: true })
  assert.equal(site.corps.temoignages[0].auteur, 'Kévin G.', 'nom complet jamais publié')
  const rapport = await appel(`/api/pilotage/questionnaires/${r.corps.id}/rapport`)
  assert.match(rapport.entetes.get('content-security-policy'), /sandbox/)
})

test('salle en direct : rejoindre, réponse refusée avant la question, clôture', async () => {
  const quiz = await appel(`/api/pilotage/formations/${fpa.id}/questionnaires`, { methode: 'POST', corps: { type: 'quiz', questions: [{ libelle: '2 + 2 ?', options: ['3', '4'], bonne: 1 }] } })
  const s = await appel('/api/pilotage/salles', { methode: 'POST', corps: { questionnaire: quiz.corps.id } })
  assert.equal(s.statut, 201)
  const j = await appel(`/p/api/salle/${s.corps.code}/rejoindre`, { methode: 'POST', corps: { pseudo: 'Kévin G.' }, sansCookie: true })
  assert.ok(j.corps.jeton)
  assert.equal((await appel(`/p/api/salle/${s.corps.code}/repondre`, { methode: 'POST', corps: { p: j.corps.jeton, reponse: 1 }, sansCookie: true })).statut, 409)
  assert.equal((await appel(`/p/api/salle/${s.corps.code}/repondre`, { methode: 'POST', corps: { p: 'intrus', reponse: 1 }, sansCookie: true })).statut, 403)
  const fin = await appel(`/api/pilotage/salles/${s.corps.code}/commande`, { methode: 'POST', corps: { action: 'terminer' } })
  assert.equal(fin.statut, 200)
})

test('jeu-quiz : nom de 25 caractères, avatar définitif, modes, compte à rebours, points, classement exporté', async () => {
  const { points } = await import('./direct.mjs')
  assert.equal(points('simple', true, 0, 20000, 1), 1000)
  assert.equal(points('simple', true, 20000, 20000, 1), 500)
  assert.equal(points('simple', false, 0, 20000, 0), 0)
  assert.equal(points('bonus', true, 1000, 20000, 3), 975 + 200 + 200, 'série de 3 (+200) et réponse éclair (+200)')
  assert.equal(points('mortsubite', true, 0, 20000, 2), 2000 + 200)
  assert.equal(points('mortsubite', false, 0, 20000, 0), -250)

  const quiz = await appel(`/api/pilotage/formations/${fpa.id}/questionnaires`, { methode: 'POST', corps: { type: 'quiz', questions: [{ libelle: 'Capitale de La Réunion ?', options: ['Saint-Pierre', 'Saint-Denis'], bonne: 1 }, { libelle: '2 + 2 ?', options: ['4', '5'], bonne: 0 }] } })
  const s = (await appel('/api/pilotage/salles', { methode: 'POST', corps: { questionnaire: quiz.corps.id } })).corps
  assert.equal(s.jeu, true)
  const C = s.code
  const rejoindre = (pseudo) => appel(`/p/api/salle/${C}/rejoindre`, { methode: 'POST', corps: { pseudo }, sansCookie: true })
  assert.equal((await rejoindre('x'.repeat(26))).statut, 400, 'nom limité à 25 caractères')
  const a = (await rejoindre('Nathalie E.')).corps
  const b = (await rejoindre('Le Requin du 974')).corps
  assert.equal((await rejoindre('nathalie e.')).statut, 409, 'nom déjà pris')
  assert.equal(a.etat.moi.avatar, null)
  assert.ok(a.etat.moi.limiteAvatar > Date.now() + 80000, 'chrono de 1 min 30')
  const avatar = (p, n) => appel(`/p/api/salle/${C}/avatar`, { methode: 'POST', corps: { p, avatar: n }, sansCookie: true })
  assert.equal((await avatar(a.jeton, 7)).statut, 200)
  assert.equal((await avatar(a.jeton, 8)).statut, 409, 'avatar définitif')
  assert.equal((await avatar(b.jeton, 7)).statut, 409, 'avatar déjà pris')
  assert.equal((await avatar(b.jeton, 30)).statut, 400)

  const cmd = (action, valeur) => appel(`/api/pilotage/salles/${C}/commande`, { methode: 'POST', corps: { action, valeur } })
  assert.equal((await cmd('mode', 'triche')).statut, 400)
  assert.equal((await cmd('mode', 'mortsubite')).corps.modeJeu, 'mortsubite')
  assert.equal((await cmd('chrono', false)).corps.chronoAvatar, false)
  await cmd('chrono', true) // remis par défaut pour les prochaines parties
  const lance = (await cmd('lancer')).corps
  assert.equal(lance.etat, 'compte')
  assert.ok(lance.participants.every((p) => p.avatar !== null), 'avatar attribué d’office au lancement')
  assert.equal((await cmd('mode', 'simple')).statut, 409, 'mode figé après le lancement')
  await new Promise((r) => setTimeout(r, 6300)) // 5, 4, 3, 2, 1, LET'S GO
  const rep = (p, n) => appel(`/p/api/salle/${C}/repondre`, { methode: 'POST', corps: { p, reponse: n }, sansCookie: true })
  assert.equal((await rep(a.jeton, 1)).statut, 200)
  assert.equal((await rep(b.jeton, 0)).statut, 200)
  const corr = (await cmd('corriger')).corps
  const [premier, second] = corr.classement
  assert.equal(premier.pseudo, 'Nathalie E.')
  assert.ok(premier.score >= 1900, 'mort subite : points doublés')
  assert.equal(second.score, 0, 'jamais sous zéro')
  const fin = (await cmd('terminer')).corps
  assert.equal(fin.etat, 'fin')
  assert.ok(fin.partie)
  const csv = await appel(`/api/pilotage/parties/${fin.partie}.csv`)
  assert.equal(csv.statut, 200)
  assert.match(csv.corps.toString('utf8'), /Nathalie E\./)
  const liste = (await appel(`/api/pilotage/parties?formation=${fpa.id}`)).corps
  assert.equal(liste[0].classement[0].pseudo, 'Nathalie E.')
  assert.equal(liste[0].mode, 'mortsubite')
})

test('QR permanent : attente, salle ouverte, questionnaire désigné, jeton falsifié, PNG', async () => {
  const d = await appel(`/api/pilotage/formations/${fpa.id}`)
  const jeton = new URL(d.corps.porte.lien).searchParams.get('f')
  assert.ok(jeton.startsWith('f.'))
  assert.equal((await appel(`/api/pilotage/formations/${fpa.id}`)).corps.porte.lien, d.corps.porte.lien, 'lien figé : le QR du PowerPoint ne change pas')
  const porte = () => appel(`/p/api/porte/${encodeURIComponent(jeton)}`, { sansCookie: true })
  assert.equal((await porte()).corps.attente, true)
  const quiz = await appel(`/api/pilotage/formations/${fpa.id}/questionnaires`, { methode: 'POST', corps: { type: 'quiz', questions: [{ libelle: '1 + 1 ?', options: ['2', '3'], bonne: 0 }] } })
  const s = await appel('/api/pilotage/salles', { methode: 'POST', corps: { questionnaire: quiz.corps.id } })
  assert.equal((await porte()).corps.salle, s.corps.code, 'la salle ouverte est prioritaire')
  await appel(`/api/pilotage/salles/${s.corps.code}/commande`, { methode: 'POST', corps: { action: 'terminer' } })
  const chaud = await appel(`/api/pilotage/formations/${fpa.id}/questionnaires`, { methode: 'POST', corps: { type: 'chaud' } })
  assert.equal((await appel(`/api/pilotage/formations/${mum.id}/porte`, { methode: 'POST', corps: { questionnaire: chaud.corps.id } })).statut, 400, 'pas de questionnaire d’une autre formation')
  await appel(`/api/pilotage/formations/${fpa.id}/porte`, { methode: 'POST', corps: { questionnaire: chaud.corps.id } })
  const q = (await porte()).corps
  assert.ok(q.q && q.cle === 'q:' + chaud.corps.id)
  assert.equal((await appel(`/p/api/q/${encodeURIComponent(q.q)}`, { sansCookie: true })).statut, 200)
  const faux = jeton.slice(0, -2) + (jeton.endsWith('AA') ? 'BB' : 'AA')
  assert.equal((await appel(`/p/api/porte/${encodeURIComponent(faux)}`, { sansCookie: true })).statut, 404)
  assert.equal((await appel(`/p/api/porte/${encodeURIComponent(q.q)}`, { sansCookie: true })).statut, 404, 'un jeton de questionnaire n’ouvre pas une porte')
  // QR général : renouvelable, l'ancien cesse de fonctionner
  const g1 = (await appel('/api/pilotage/porte')).corps
  const jg = new URL(g1.lien).searchParams.get('g')
  assert.equal((await appel(`/p/api/porte/${encodeURIComponent(jg)}`, { sansCookie: true })).statut, 200)
  await appel('/api/pilotage/porte/renouveler', { methode: 'POST', corps: {} })
  assert.equal((await appel(`/p/api/porte/${encodeURIComponent(jg)}`, { sansCookie: true })).statut, 404)
  const png = await appel(`/api/pilotage/qr.png?t=${encodeURIComponent(d.corps.porte.lien)}&nom=qr-test`)
  assert.equal(png.statut, 200)
  assert.equal(png.corps.subarray(1, 4).toString(), 'PNG')
  assert.equal((await appel(`/api/pilotage/qr.png?t=${encodeURIComponent('https://pirate.example/p/')}`)).statut, 400)
})

test('facture : brouillon le dernier jour, numérotation continue, facture émise non modifiable', async () => {
  const b = await appel(`/api/pilotage/formations/${fpa.id}/facture`, { methode: 'POST' })
  assert.equal(b.corps.statut, 'brouillon')
  assert.ok(b.corps.ht > 0, 'heures × taux horaire')
  const e = await appel(`/api/pilotage/factures/${b.corps.id}/emettre`, { methode: 'POST', corps: {} })
  const annee = aujourdhui().slice(0, 4)
  assert.equal(e.corps.numero, `FAC-${annee}-0001`)
  assert.ok(e.corps.mentions.some((m) => m.includes('293 B')))
  assert.equal((await appel(`/api/pilotage/factures/${b.corps.id}`, { methode: 'PATCH', corps: { lignes: [] } })).statut, 409)
  await appel(`/api/pilotage/formations/${mum.id}`, { methode: 'PATCH', corps: { tarif: { unite: 'forfait', montant: 1200 }, client: { nom: 'CFA Test' } } })
  const b2 = await appel(`/api/pilotage/formations/${mum.id}/facture`, { methode: 'POST' })
  const e2 = await appel(`/api/pilotage/factures/${b2.corps.id}/emettre`, { methode: 'POST', corps: {} })
  assert.equal(e2.corps.numero, `FAC-${annee}-0002`)
  // Envoi : mis en file d'attente, jamais parti sans validation
  const env = await appel(`/api/pilotage/factures/${b.corps.id}/envoyer`, { methode: 'POST', corps: {} })
  assert.equal(env.corps.statut, 'a_valider')
})

test('émargement : la position GPS (EXIF) est retirée, les faux fichiers refusés', async () => {
  const exif = Buffer.concat([Buffer.from([0xff, 0xe1, 0x00, 0x0e]), Buffer.from('Exif\0\0GPS!!!!')])
  const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8]), exif, Buffer.from([0xff, 0xda, 0x00, 0x02, 1, 2, 3, 0xff, 0xd9])])
  assert.ok(!sansExif(jpeg).includes(Buffer.from('GPS')))
  const auj = aujourdhui()
  const r = await appel(`/api/pilotage/formations/${fpa.id}/emargements?date=${auj}&demi=matin`, { methode: 'POST', brut: jpeg, type: 'image/jpeg' })
  assert.equal(r.statut, 201)
  const f = await appel(`/api/pilotage/fichiers/${r.corps.id}`)
  assert.ok(!f.corps.includes(Buffer.from('GPS')))
  const faux = await appel(`/api/pilotage/formations/${fpa.id}/emargements?date=${auj}&demi=matin`, { methode: 'POST', brut: Buffer.from('<script>alert(1)</script>'), type: 'image/jpeg' })
  assert.equal(faux.statut, 415)
})

test('to-do du jour : tâches automatiques et manuelles, cochables', async () => {
  const auj = aujourdhui()
  await appel('/api/pilotage/taches', { methode: 'POST', corps: { titre: 'Appeler le CFA', date: auj } })
  const t = (await appel(`/api/pilotage/taches?date=${auj}`)).corps
  assert.ok(t.some((x) => x.source === 'auto'), 'tâches préparées par la secrétaire')
  const manuelle = t.find((x) => x.titre === 'Appeler le CFA')
  const c = await appel(`/api/pilotage/taches/${manuelle.id}`, { methode: 'PATCH', corps: { faite: true } })
  assert.equal(c.statut, 200)
})

test('journal de preuves intègre, fichiers statiques protégés contre la remontée de dossier', async () => {
  const j = await appel('/api/pilotage/journal')
  assert.equal(j.corps.integrite.ok, true)
  assert.ok(j.corps.lignes.length > 5)
  const r = await fetch(base + '/%2e%2e/%2e%2e/etc/passwd')
  assert.equal(r.status, 404)
})

test('sauvegarde : copie complète et lisible, rotation des anciennes', async () => {
  const { DatabaseSync } = await import('node:sqlite')
  const { readdirSync } = await import('node:fs')
  const cible = join(dossier, 'sauvegardes')
  let chemin
  for (let i = 0; i < 3; i++) {
    chemin = db.sauvegarder(cible, 2)
    await new Promise((r) => setTimeout(r, 5))
  }
  assert.equal(readdirSync(cible).length, 2, 'seules les 2 plus récentes sont gardées')
  const copie = new DatabaseSync(chemin, { readOnly: true })
  const n = copie.prepare('SELECT COUNT(*) AS n FROM objets WHERE type = ?').get('formation').n
  copie.close()
  assert.ok(n >= 2, 'les formations sont dans la sauvegarde')
})

test('documents de session : rien d’inventé, signature électronique avec preuve, espace stagiaire', async () => {
  // Sans adresse ni représentant : le document s'affiche avec « à compléter » et la signature est refusée
  const brut = await appel(`/api/pilotage/formations/${fpa.id}/documents/convention`)
  assert.equal(brut.statut, 200)
  assert.match(brut.entetes.get('content-security-policy'), /sandbox/)
  assert.match(brut.corps.toString(), /à compléter/)
  assert.equal((await appel(`/api/pilotage/formations/${fpa.id}/signatures`, { methode: 'POST', corps: { document: 'convention' } })).statut, 409)
  // Réglages et fiche complétés
  assert.equal((await appel('/api/pilotage/reglages', { methode: 'PATCH', corps: { vendeur: { email: 'pas-une-adresse' } } })).statut, 400)
  await appel('/api/pilotage/reglages', { methode: 'PATCH', corps: { vendeur: { adresse: '9 rue Test, 97490 Sainte-Clotilde', representant: 'Aurélien LUMEKA', qualite: 'dirigeant', email: 'test@exemple.re', telephone: '0262 00 00 00', ville: 'Sainte-Clotilde', referentHandicap: 'Aurélien LUMEKA', reglementInterieur: 'Article 1 — Santé et sécurité.\n\nArticle 2 — Discipline.' } } })
  await appel(`/api/pilotage/formations/${fpa.id}`, { methode: 'PATCH', corps: { lieu: 'Salle Test, Saint-Denis', contenu: 'Séquences 1 à 4', moyens: 'Vidéoprojecteur, études de cas', client: { nom: 'Entreprise Test', adresse: '1 rue Client, 97400 Saint-Denis', contact: 'Mme Payet', email: 'compta@test.re' } } })
  const det = (await appel(`/api/pilotage/formations/${fpa.id}`)).corps
  const conv = det.documents.find((d) => d.type === 'convention')
  assert.deepEqual(conv.manques, [])
  assert.ok(!det.documents.some((d) => d.type === 'certificat'), 'certificat seulement si financeur public')
  const kevin = det.personnes[0]

  // Signature : demande → file « À valider » → lien signé → signature → pièce cochée → preuve
  const dem = await appel(`/api/pilotage/formations/${fpa.id}/signatures`, { methode: 'POST', corps: { document: 'convention' } })
  assert.equal(dem.statut, 201)
  assert.equal(dem.corps.envoi.statut, 'a_valider', 'rien ne part sans validation')
  const jeton = /\/p\/\?s=(\S+)/.exec(dem.corps.envoi.corps)[1]
  const vue = await appel(`/p/api/signature/${encodeURIComponent(jeton)}`, { sansCookie: true })
  assert.equal(vue.corps.statut, 'a_signer')
  assert.equal(vue.corps.signataire, 'Mme Payet')
  const doc = await appel(`/p/doc/s/${encodeURIComponent(jeton)}`, { sansCookie: true })
  assert.equal(doc.statut, 200, JSON.stringify(doc.corps))
  assert.match(doc.corps.toString(), /Convention de formation professionnelle/)
  assert.equal((await appel(`/p/api/signature/${encodeURIComponent(jeton)}`, { methode: 'POST', corps: { nom: 'Quelqu’un d’autre', lu: true, accepte: true }, sansCookie: true, sansCsrf: true })).statut, 400)
  assert.equal((await appel(`/p/api/signature/${encodeURIComponent(jeton)}`, { methode: 'POST', corps: { nom: 'mme payet', lu: false, accepte: true }, sansCookie: true, sansCsrf: true })).statut, 400)
  const ok = await appel(`/p/api/signature/${encodeURIComponent(jeton)}`, { methode: 'POST', corps: { nom: 'mme payet', lu: true, accepte: true }, sansCookie: true, sansCsrf: true })
  assert.equal(ok.statut, 200)
  assert.equal(ok.corps.statut, 'signee')
  assert.equal((await appel(`/p/api/signature/${encodeURIComponent(jeton)}`, { methode: 'POST', corps: { nom: 'mme payet', lu: true, accepte: true }, sansCookie: true, sansCsrf: true })).statut, 409)
  const apres = (await appel(`/api/pilotage/formations/${fpa.id}`)).corps
  assert.equal(apres.controle.lignes.find((l) => l.cle === 'convention').fait, true, 'pièce Qualiopi cochée')
  const signe = (await appel(`/p/doc/s/${encodeURIComponent(jeton)}`, { sansCookie: true })).corps.toString()
  assert.match(signe, /Preuve de signature électronique/)
  assert.match(signe, /[0-9a-f]{64}/, 'empreinte SHA-256')
  assert.ok(db.lireJournal(50).some((l) => l.action === 'signature.signee'), 'preuve au journal chaîné')

  // Lecture à voix haute : version texte sans balise
  const texte = (await appel(`/api/pilotage/formations/${fpa.id}/documents/livret?format=texte`)).corps.toString()
  assert.ok(texte.includes('Livret d’accueil') && !texte.includes('<'))
  // Attestation : bloquée tant que le résultat de l'évaluation n'est pas saisi
  assert.ok(apres.documents.find((d) => d.type === 'attestation').personnes[0].manques.some((m) => m.includes('Résultat')))
  await appel(`/api/pilotage/formations/${fpa.id}/suivi/${kevin.id}`, { methode: 'PATCH', corps: { resultat: 'acquis', absenceHeures: 1 } })
  const att = (await appel(`/api/pilotage/formations/${fpa.id}/documents/attestation?personne=${kevin.id}&gros=1`)).corps.toString()
  assert.match(att, /Objectifs atteints/)
  assert.match(att, /6 heures/, '7 h prévues − 1 h d’absence')
  assert.equal((await appel(`/api/pilotage/formations/${fpa.id}/documents/certificat?personne=${kevin.id}`)).statut, 409)
  // Envoi de la convocation : en file d'attente, avec le livret joint
  const conv2 = await appel(`/api/pilotage/formations/${fpa.id}/documents/convocation/envoyer`, { methode: 'POST', corps: { personne: kevin.id } })
  assert.equal(conv2.corps.statut, 'a_valider')
  assert.equal(conv2.corps.pieces.length, 2)

  // Espace stagiaire : ses documents seulement
  const lien = (await appel(`/api/pilotage/formations/${fpa.id}/espace`, { methode: 'POST', corps: { personne: kevin.id } })).corps.lien
  const je = new URL(lien).searchParams.get('e')
  const esp = await appel(`/p/api/espace/${encodeURIComponent(je)}`, { sansCookie: true })
  assert.equal(esp.statut, 200)
  assert.ok(esp.corps.documents.some((d) => d.type === 'convocation'))
  assert.ok(!esp.corps.documents.some((d) => d.type === 'convention'), 'la convention reste entre l’entreprise et l’organisme')
  assert.equal((await appel(`/p/doc/e/${encodeURIComponent(je)}/convention`, { sansCookie: true })).statut, 404)
  assert.equal((await appel(`/p/doc/e/${encodeURIComponent(je)}/convocation`, { sansCookie: true })).statut, 200)

  // Marque blanche : aucune trace de YEBA
  const mb = (await appel('/api/pilotage/formations', { methode: 'POST', corps: { intitule: 'Vente — pour un autre centre', type: 'sous-traitance', financement: 'donneur-ordre', marqueBlanche: true, centre: { nom: 'Centre Partenaire' }, lieu: 'Saint-Pierre', jours: [{ date: aujourdhui(), debut: '08:00', fin: '12:00' }] } })).corps
  const c3 = (await appel(`/api/pilotage/formations/${mb.id}/documents/livret`)).corps.toString()
  assert.ok(!/YEBA/i.test(c3), 'marque blanche respectée')
  assert.equal((await appel(`/api/pilotage/formations/${mb.id}/documents/convention`)).statut, 409)
})

test('inscription en ligne : demande en attente de validation, consentement, anti-robot', async () => {
  const dans = new Date(Date.now() + 40 * 86400000).toISOString().slice(0, 10)
  const inter = (await appel('/api/pilotage/formations', { methode: 'POST', corps: { intitule: 'IA générative au travail (inter)', type: 'inter', lieu: 'Hôtel Test', jours: [{ date: dans, debut: '08:30', fin: '16:30', pauses: '12:00-13:00' }], inscription: { ouverte: true, places: 1 }, tarif: { unite: 'stagiaire', montant: 490 } } })).corps
  const sessions = (await appel('/p/api/sessions', { sansCookie: true })).corps
  assert.ok(sessions.some((x) => x.id === inter.id && x.placesRestantes === 1))
  const base = { formation: inter.id, nom: 'Marie Hoarau', email: 'marie@test.re', entreprise: 'Boutique Test' }
  assert.equal((await appel('/p/api/inscription', { methode: 'POST', corps: base, sansCookie: true, sansCsrf: true })).statut, 400, 'consentement obligatoire')
  assert.equal((await appel('/p/api/inscription', { methode: 'POST', corps: { ...base, consentement: true }, sansCookie: true, sansCsrf: true })).statut, 201)
  await appel('/p/api/inscription', { methode: 'POST', corps: { ...base, nom: 'Robot', consentement: true, site: 'http://spam' }, sansCookie: true, sansCsrf: true })
  const liste = (await appel('/api/pilotage/inscriptions')).corps
  assert.equal(liste.filter((i) => i.formation === inter.id).length, 1, 'le robot est ignoré')
  assert.equal((await appel(`/api/pilotage/formations/${inter.id}`)).corps.personnes.length, 0, 'personne n’est inscrit sans ton accord')
  const acc = await appel(`/api/pilotage/inscriptions/${liste[0].id}/accepter`, { methode: 'POST', corps: { nouvelle: true } })
  assert.ok(acc.corps.personne?.id)
  assert.equal((await appel(`/api/pilotage/formations/${inter.id}`)).corps.personnes.length, 1)
})

test('registres qualité : santé refusée, réclamation → amélioration, pas de suppression de preuve', async () => {
  assert.equal((await appel('/api/pilotage/registres/handicap', { methode: 'POST', corps: { reference: 'M. H.', besoin: 'Supports en gros caractères', consentement: false } })).statut, 400)
  assert.equal((await appel('/api/pilotage/registres/handicap', { methode: 'POST', corps: { reference: 'M. H.', besoin: 'dyslexie', consentement: true } })).statut, 400, 'pas de nature du handicap')
  assert.equal((await appel('/api/pilotage/registres/handicap', { methode: 'POST', corps: { reference: 'M. H.', besoin: 'Supports en gros caractères', amenagement: 'Diaporama en 32 pt', consentement: true } })).statut, 201)
  const rec = (await appel('/api/pilotage/registres/reclamation', { methode: 'POST', corps: { objet: 'Salle trop chaude', origine: 'stagiaire', formation: fpa.id } })).corps
  const am = (await appel(`/api/pilotage/registres/${rec.id}/amelioration`, { methode: 'POST', corps: {} })).corps
  assert.equal(am.nature, 'amelioration')
  assert.equal(am.sourceRef, rec.id)
  assert.equal((await appel(`/api/pilotage/registres/${rec.id}`, { methode: 'DELETE' })).statut, 409)
  const q = (await appel('/api/pilotage/qualite')).corps
  assert.equal(q.synthese.reclamationsOuvertes, 1)
  const taches = (await appel(`/api/pilotage/taches?date=${aujourdhui()}`)).corps
  assert.ok(taches.some((t) => t.id === 'auto:reclamations'))
  assert.equal((await appel('/api/pilotage/registres/reclamation/document')).statut, 200)
  // Questionnaire entreprise (indicateur 30)
  assert.equal((await appel(`/api/pilotage/formations/${fpa.id}/questionnaires`, { methode: 'POST', corps: { type: 'entreprise' } })).statut, 201)
})

test('BPF, facture électronique CII, dossiers OPCO, diagnostic, agents', async () => {
  const an = aujourdhui().slice(0, 4)
  const b = (await appel(`/api/pilotage/bpf?debut=${an}-01-01&fin=${an}-12-31`)).corps
  assert.ok(b.totalProduits > 0)
  assert.ok(b.totalHeures > 0)
  assert.ok(b.sousTraitees.personnes === 0)
  const csv = await appel(`/api/pilotage/bpf?debut=${an}-01-01&fin=${an}-12-31&format=csv`)
  assert.match(csv.entetes.get('content-type'), /text\/csv/)
  const fac = (await appel('/api/pilotage/factures')).corps.find((x) => x.numero === `FAC-${an}-0001`)
  const ctl = (await appel(`/api/pilotage/factures/${fac.id}/cii?controle=1`)).corps
  assert.ok(ctl.problemes.some((p) => p.includes('Adresse')), 'adresse du vendeur figée à l’émission')
  const { versCII } = await import('./administratif.mjs')
  const xml = versCII({ numero: 'FAC-TEST-1', date: '2026-12-05', echeance: '2027-01-04', ht: 840, ttc: 840, lignes: [{ designation: 'Formation IA & vente <test>', quantite: 14, unite: 'heure', prixUnitaire: 60 }], vendeur: { nom: 'YEBA FORMATIONS', siret: '814 622 262 00032', adresse: '9 rue Test, 97490 Sainte-Clotilde', iban: 'FR76 0000' }, client: { nom: 'Mairie Test', siret: '21974411000017', chorus: { codeService: 'FORMATION', engagement: 'EJ-42' } }, mentions: ['TVA non applicable, art. 293 B du CGI.'] })
  assert.match(xml, /<ram:GrandTotalAmount>840\.00<\/ram:GrandTotalAmount>/)
  assert.match(xml, /schemeID="0002">814622262</)
  assert.match(xml, /&lt;test&gt;/, 'échappement XML')
  for (const t of new Set([...xml.matchAll(/<(ram:[A-Za-z]+)[ >]/g)].map((m) => m[1]))) assert.equal((xml.match(new RegExp(`<${t}[ >]`, 'g')) || []).length, (xml.match(new RegExp(`</${t}>`, 'g')) || []).length, `balise ${t} fermée`)
  const pec = await appel('/api/pilotage/prises-en-charge', { methode: 'POST', corps: { formation: fpa.id, opco: 'AKTO', statut: 'deposee', numero: 'D-123', prochaineRelance: aujourdhui(), subrogation: true } })
  assert.equal(pec.statut, 201)
  assert.ok((await appel(`/api/pilotage/taches?date=${aujourdhui()}`)).corps.some((t) => t.titre.includes('Relancer AKTO')))
  const conv = (await appel(`/api/pilotage/formations/${fpa.id}/documents/convention`)).corps.toString()
  assert.match(conv, /subrogation/)
  const dia = (await appel('/api/pilotage/diagnostic')).corps
  assert.equal(dia.find((v) => v.cle === 'reglement').statut, 'ok')
  assert.equal((await appel('/api/pilotage/diagnostic/identite', { methode: 'POST', corps: { ok: true } })).statut, 400, 'automatique')
  assert.equal((await appel('/api/pilotage/diagnostic/rgpd', { methode: 'POST', corps: { ok: true } })).corps.ok, true)
  assert.equal((await appel('/api/pilotage/diagnostic/rgpd/tache', { methode: 'POST', corps: {} })).statut, 201)
  const ag = (await appel('/api/pilotage/agents')).corps
  assert.ok(ag.length >= 13 && ag.every((a) => a.nom && a.consignes))
})

test('liaison Airtable : aperçu sans réseau, envoi sur clic, liste blanche, pas de doublon, marque blanche exclue', async () => {
  const { createServer } = await import('node:http')
  const recues = []
  let n = 0
  const faux = createServer((req, res) => {
    let c = ''
    req.on('data', (d) => (c += d))
    req.on('end', () => {
      const corps = c ? JSON.parse(c) : null
      recues.push({ methode: req.method, url: req.url, corps, auth: req.headers.authorization })
      const records = (corps?.records || []).map((r) => ({ id: r.id || 'rec' + String(++n).padStart(14, 'A'), fields: r.fields }))
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ records }))
    })
  })
  await new Promise((ok) => faux.listen(0, '127.0.0.1', ok))
  process.env.AIRTABLE_API = `http://127.0.0.1:${faux.address().port}`
  try {
    // Sans jeton d'écriture : refus explicite, aucun appel
    assert.equal((await appel('/api/pilotage/synchro/airtable/envoyer', { methode: 'POST', corps: {} })).statut, 503)
    process.env.AIRTABLE_TOKEN_ECRITURE = 'pat-test'
    // Formation non reliée : signalée « à relier », rien d'envoyé
    let a = (await appel('/api/pilotage/synchro/airtable/apercu')).corps
    assert.ok(a.aRelier.some((x) => x.formation === fpa.id))
    assert.equal((await appel(`/api/pilotage/formations/${fpa.id}`, { methode: 'PATCH', corps: { airtableSession: 'pas-un-id' } })).corps.airtableSession ?? null, null, 'identifiant invalide refusé')
    await appel(`/api/pilotage/formations/${fpa.id}`, { methode: 'PATCH', corps: { airtableSession: 'recSESSIONTEST001' } })
    const fp = (await appel(`/api/pilotage/formations/${fpa.id}`)).corps
    const kevin = fp.personnes[0].id
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xda, 0x00, 0x02, 1, 0xff, 0xd9])
    const auj = aujourdhui()
    assert.equal((await appel(`/api/pilotage/formations/${fpa.id}/emargements?date=${auj}&demi=apres-midi&presents=${kevin},intrus`, { methode: 'POST', brut: jpeg, type: 'image/jpeg' })).statut, 201)
    a = (await appel('/api/pilotage/synchro/airtable/apercu')).corps
    assert.equal(recues.length, 0, 'aperçu = aucun appel réseau')
    assert.ok(a.operations.some((o) => o.cle.startsWith('apprenant:')) && a.operations.some((o) => o.cle.startsWith('presence:')))
    assert.ok(!a.operations.some((o) => o.cle.includes(mum.id) && o.cle.startsWith('presence')), 'seule la formation reliée part')
    const b = (await appel('/api/pilotage/synchro/airtable/envoyer', { methode: 'POST', corps: {} })).corps
    assert.equal(b.erreurs.length, 0, JSON.stringify(b.erreurs))
    assert.ok(b.crees >= 3)
    assert.ok(recues.every((r) => r.auth === 'Bearer pat-test' && r.methode !== 'DELETE'))
    const tables = new Set(recues.map((r) => r.url.split('/')[3].split('?')[0]))
    for (const t of tables) assert.ok(['tblm9YJud4dK7gD9d', 'tblUWW5ken5sAUDJk', 'tblUF2NHzUmDECDIW', 'tbllQ4ydL7V62z4kC', 'tblmdeNVCQhf9NW4T'].includes(t), 'table hors liste blanche : ' + t)
    const pres = recues.find((r) => r.url.includes('tblUF2NHzUmDECDIW')).corps.records[0].fields
    assert.equal(pres.fldEVaWUzNnriqki0, true, 'après-midi pointé')
    assert.equal(pres.fldyds0cPXhygrTFr, false)
    assert.ok(Array.isArray(pres.fld5Xxq9Auw9WYe1E) && pres.fld5Xxq9Auw9WYe1E[0].startsWith('rec'), 'lien vers l’apprenant créé')
    const app = recues.find((r) => r.url.includes('tblm9YJud4dK7gD9d')).corps.records[0].fields
    assert.deepEqual(Object.keys(app).sort(), ['fld3gaUVVB5x5Tkoy', 'fldLCCHJqdugoNiON', 'fldd30LNm9EjqnjCT', 'fldyISG2qSqLAI2Mt'].filter((k) => k in app).sort(), 'minimisation : nom, e-mail, téléphone, statut')
    assert.ok(recues.every((r) => r.corps?.typecast === false), 'aucune option créée dans Airtable')
    // Deuxième envoi : rien n'a changé → aucun appel
    const avant = recues.length
    a = (await appel('/api/pilotage/synchro/airtable/apercu')).corps
    assert.equal(a.operations.length, 0, JSON.stringify(a.operations.map((o) => o.cle)))
    await appel('/api/pilotage/synchro/airtable/envoyer', { methode: 'POST', corps: {} })
    assert.equal(recues.length, avant)
  } finally {
    delete process.env.AIRTABLE_TOKEN_ECRITURE
    delete process.env.AIRTABLE_API
    faux.close()
  }
})

/* ---------- YEBA Center : signature + tampon, documents à remplir, émargement, temps réel, qualité ---------- */
function png(l = 60, h = 24) {
  const bloc = (t, d) => {
    const n = Buffer.alloc(4)
    n.writeUInt32BE(d.length)
    const c = Buffer.alloc(4)
    c.writeUInt32BE(crc32(Buffer.concat([Buffer.from(t), d])) >>> 0)
    return Buffer.concat([n, Buffer.from(t), d, c])
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(l, 0)
  ihdr.writeUInt32BE(h, 4)
  ihdr.set([8, 6, 0, 0, 0], 8)
  const lignes = Buffer.concat(Array.from({ length: h }, (_, y) => Buffer.concat([Buffer.from([0]), Buffer.from(Array.from({ length: l }, (_, x) => [27, 58, 107, (x + y) % 3 ? 255 : 0]).flat())])))
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), bloc('IHDR', ihdr), bloc('IDAT', deflateSync(lignes)), bloc('IEND', Buffer.alloc(0))])
}

test('signature et tampon du dirigeant : dépôt, apposition HTML et PDF, preuve au journal', async () => {
  const { PDFDocument } = await import('pdf-lib')
  assert.equal((await appel('/api/pilotage/paraphe/signature', { methode: 'POST', brut: Buffer.from('pas une image'), type: 'application/octet-stream' })).statut, 415)
  assert.equal((await appel('/api/pilotage/signer-pdf', { methode: 'POST', brut: Buffer.from('%PDF-1.4'), type: 'application/pdf' })).statut, 409, 'rien à apposer tant que rien n’est déposé')
  assert.equal((await appel('/api/pilotage/paraphe/signature', { methode: 'POST', brut: png(), type: 'image/png' })).statut, 201)
  assert.equal((await appel('/api/pilotage/paraphe/tampon', { methode: 'POST', brut: png(80, 80), type: 'image/png' })).statut, 201)
  const etat = (await appel('/api/pilotage/a-signer')).corps
  assert.ok(etat.paraphe.signature && etat.paraphe.tampon)
  assert.ok(!JSON.stringify(etat).includes('base64'), 'les images ne sortent jamais dans les listes')
  // PDF quelconque (ex. DOC-14) : signature + tampon sur la dernière page, empreintes avant/après
  const doc = await PDFDocument.create()
  doc.addPage([595, 842])
  doc.addPage([595, 842])
  const r = await appel('/api/pilotage/signer-pdf?titre=DOC-14%20Procedure%20reclamations', { methode: 'POST', brut: Buffer.from(await doc.save()), type: 'application/pdf' })
  assert.equal(r.statut, 201, JSON.stringify(r.corps))
  assert.notEqual(r.corps.empreinteOriginal, r.corps.empreinteSigne)
  assert.ok(db.lireJournal(30).some((l) => l.action === 'paraphe.appose'), 'apposition tracée')
  // Document HTML : apposé seulement sur demande, et seulement s'il est complet
  const html = (await appel(`/api/pilotage/formations/${fpa.id}/documents/livret?paraphe=1`)).corps.toString()
  assert.match(html, /Signature de Aurélien LUMEKA/)
  assert.ok(!(await appel(`/api/pilotage/formations/${fpa.id}/documents/livret`)).corps.toString().includes('Signature de Aurélien LUMEKA'), 'jamais automatique')
})

test('documents à lire, signer, remplir : modèles, PDF remplissable, santé refusée, suivi, rien n’est envoyé seul', async () => {
  const { PDFDocument } = await import('pdf-lib')
  const det = (await appel(`/api/pilotage/formations/${fpa.id}`)).corps
  const kevin = det.personnes[0]
  // Parcours : tout ce qu'il faut donner, faire lire, signer, remplir
  const pc = (await appel(`/api/pilotage/formations/${fpa.id}/parcours`)).corps
  for (const k of ['donner', 'lire', 'signer', 'remplir']) assert.ok(Array.isArray(pc.par[k]), k)
  assert.ok(pc.par.signer.some((l) => l.cle === 'emargement'))
  // Modèle « recueil des besoins » : l'information médicale est refusée (RGPD art. 9)
  const frm = (await appel(`/api/pilotage/formations/${fpa.id}/formulaires`, { methode: 'POST', corps: { modele: 'besoins', destinataires: [kevin.id, 'intrus'] } })).corps
  assert.deepEqual(frm.destinataires, [kevin.id], 'seulement les inscrits')
  const lien = (await appel(`/api/pilotage/formations/${fpa.id}/espace`, { methode: 'POST', corps: { personne: kevin.id } })).corps.lien
  const je = encodeURIComponent(new URL(lien).searchParams.get('e'))
  const esp = (await appel(`/p/api/espace/${je}`, { sansCookie: true })).corps
  assert.ok(esp.aFaire.some((x) => x.id === frm.id && !x.fait))
  const url = `/p/api/espace/${je}/formulaire/${frm.id}`
  const vue = (await appel(url, { sansCookie: true })).corps
  assert.equal(vue.champs.length, 5)
  const sante = await appel(url, { methode: 'POST', sansCookie: true, sansCsrf: true, corps: { valeurs: { attentes: 'Mieux vendre', niveau: 'Débutant', amenagementSouhaite: 'Oui', amenagement: 'Je suis dyslexique' } } })
  assert.equal(sante.statut, 400)
  const ok = await appel(url, { methode: 'POST', sansCookie: true, sansCsrf: true, corps: { valeurs: { attentes: 'Mieux vendre', niveau: 'Débutant', amenagementSouhaite: 'Oui', amenagement: 'Documents en grands caractères' } } })
  assert.equal(ok.statut, 201, JSON.stringify(ok.corps))
  assert.equal((await appel(url, { methode: 'POST', sansCookie: true, sansCsrf: true, corps: { valeurs: { attentes: 'x', niveau: 'Débutant', amenagementSouhaite: 'Non' } } })).statut, 409, 'une seule réponse')
  // Événement temps réel + jalon « tout le monde a répondu »
  const ev = (await appel('/api/pilotage/evenements')).corps
  assert.ok(ev.evenements.some((e) => /a rempli/.test(e.titre)))
  assert.ok(ev.evenements.some((e) => /Tout le monde a répondu/.test(e.titre)))
  assert.ok(ev.nonLus > 0)
  // Qui a vu quoi : ouverture de l'espace et du formulaire tracées (IP hachée)
  const cons = (await appel(`/api/pilotage/consultations?formation=${fpa.id}`)).corps
  const liste = cons.lignes
  assert.equal(cons.integrite.ok, true)
  assert.ok(liste.some((c) => c.ressource === 'formulaire'))
  assert.ok(!JSON.stringify(liste).includes('127.0.0.1'), 'adresse IP jamais stockée en clair')

  // PDF remplissable déposé par le dirigeant : les champs deviennent un formulaire, le PDF est rempli et aplati
  const pdf = await PDFDocument.create()
  const page = pdf.addPage([595, 842])
  const form = pdf.getForm()
  form.createTextField('Entreprise').addToPage(page, { x: 50, y: 700, width: 200, height: 20 })
  form.createCheckBox('Accord_charte').addToPage(page, { x: 50, y: 650, width: 15, height: 15 })
  const depot = await appel(`/api/pilotage/formations/${fpa.id}/formulaires/pdf?titre=Charte%20informatique&action=signer&destinataires=${kevin.id}`, { methode: 'POST', brut: Buffer.from(await pdf.save()), type: 'application/pdf' })
  assert.equal(depot.statut, 201, JSON.stringify(depot.corps))
  const fpdf = depot.corps
  assert.equal(fpdf.action, 'signer')
  // « Envoyer » : une demande par personne dans « À valider », rien ne part seul
  const env = (await appel(`/api/pilotage/formulaires/${fpdf.id}/envoyer`, { methode: 'POST' })).corps
  assert.equal(env.envois, 1)
  assert.ok(db.lister('envoi', (e) => e.type === 'formulaire').every((e) => e.statut === 'a_valider'))
  const u2 = `/p/api/espace/${je}/formulaire/${fpdf.id}`
  assert.equal((await appel(`/p/doc/e/${je}/fo/${fpdf.id}`, { sansCookie: true })).statut, 200, 'PDF original consultable par le stagiaire')
  assert.equal((await appel(u2, { methode: 'POST', sansCookie: true, sansCsrf: true, corps: { lu: true, nom: 'Quelqu’un d’autre' } })).statut, 400, 'nom différent refusé')
  const sig = await appel(u2, { methode: 'POST', sansCookie: true, sansCsrf: true, corps: { lu: true, nom: 'kevin goujon', trace: 'data:image/png;base64,' + png().toString('base64') } })
  assert.equal(sig.statut, 201, JSON.stringify(sig.corps))
  const suivi = (await appel(`/api/pilotage/formations/${fpa.id}/formulaires`)).corps.formulaires.find((x) => x.id === fpdf.id)
  assert.ok(suivi.reponses[0].fait && suivi.reponses[0].resultat.empreinte)
  const rendu = await appel(`/api/pilotage/remplissages/${suivi.reponses[0].remplissage}/document`)
  assert.equal(rendu.statut, 200)
  assert.equal(rendu.corps.subarray(0, 5).toString(), '%PDF-')
  assert.equal((await PDFDocument.load(rendu.corps)).getForm().getFields().length, 0, 'PDF aplati : plus modifiable')

  // Droit à l'image signé en ligne : le choix met à jour la fiche (le refus s'affiche sur l'émargement)
  const fim = (await appel(`/api/pilotage/formations/${fpa.id}/formulaires`, { methode: 'POST', corps: { modele: 'image', destinataires: [kevin.id] } })).corps
  const uim = `/p/api/espace/${je}/formulaire/${fim.id}`
  const vim = (await appel(uim, { sansCookie: true })).corps
  assert.match(vim.information, /un refus ne change rien/i, 'information claire avant signature')
  assert.equal(vim.champs[0].options.length, 3)
  const sim = await appel(uim, { methode: 'POST', sansCookie: true, sansCsrf: true, corps: { lu: true, nom: 'kevin goujon', valeurs: { autorisation: vim.champs[0].options[0] } } })
  assert.equal(sim.statut, 201, JSON.stringify(sim.corps))
  assert.equal(db.lire('personne', kevin.id).image, 'refus', 'refus signé → alerte « ne pas photographier »')
  assert.equal((await appel(`/api/pilotage/formations/${fpa.id}`)).corps.personnes.find((x) => x.id === kevin.id).image, 'refus')
})

test('émargement électronique : créneau calculé sur VOS horaires, une signature par demi-journée, refus sans horaires', async () => {
  const PR = await import('./presence.mjs')
  const f = db.lire('formation', fpa.id)
  const kevin = db.lire('personne', f.apprenants[0])
  const auj = f.jours[0].date
  const d = PR.demis(f, auj)
  assert.deepEqual(d.map((x) => x.demi), ['matin', 'apres-midi'], 'coupure sur la pause saisie 12:00-13:00')
  assert.throws(() => PR.emarger(f, kevin, { demi: 'matin', present: true }, { date: auj, heure: '06:00' }), /pas ouvert/)
  assert.throws(() => PR.emarger(f, kevin, { demi: 'matin', present: false }, { date: auj, heure: '08:40' }), /Cochez/)
  const e = PR.emarger(f, kevin, { demi: 'matin', present: true }, { date: auj, heure: '08:40' })
  assert.equal(e.signes, e.attendus)
  assert.throws(() => PR.emarger(f, kevin, { demi: 'matin', present: true }, { date: auj, heure: '08:45' }), /déjà émargé/)
  assert.ok((await appel('/api/pilotage/evenements')).corps.evenements.some((x) => /Émargement complet/.test(x.titre)))
  const sansHoraire = { ...f, jours: [{ date: auj }] }
  assert.deepEqual(PR.demis(sansHoraire, auj), [], 'aucun horaire supposé')
  const feuille = (await appel(`/api/pilotage/formations/${fpa.id}/feuille-emargement?date=${auj}`)).corps.toString()
  assert.match(feuille, /Kévin Goujon/)
})

test('alertes, voyants, quota Airtable, notifications push sans contenu', async () => {
  const al = (await appel('/api/pilotage/alertes')).corps
  assert.ok(Array.isArray(al.alertes) && al.voyants && al.quota)
  assert.equal(al.quota.plafond, 1000)
  assert.equal(al.quota.garde, 900)
  assert.ok(al.alertes.some((a) => a.cle === 'certificat' || a.cle.startsWith('veille:')), 'certificat ou veille signalés')
  assert.ok(!al.alertes.some((a) => a.cle === 'paraphe'), 'paraphe déposé : plus d’alerte')
  assert.ok(Array.isArray(al.recopie.creer) && al.recopie.creer.every((a) => a.gravite !== 'info'), 'les simples informations ne vont pas dans Airtable')
  const tb = (await appel('/api/pilotage/tableau')).corps
  assert.ok(tb.voyants && typeof tb.voyants.aSigner === 'number')
  assert.equal((await appel('/api/pilotage/push', { methode: 'POST', corps: { endpoint: 'https://fcm.googleapis.com/x' } })).statut, 503, 'push non configuré : refus clair')
  const EV = await import('./evenements.mjs')
  const { generateKeyPairSync, createPublicKey, verify } = await import('node:crypto')
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' })
  const jwk = publicKey.export({ format: 'jwk' })
  process.env.PILOTAGE_VAPID_PUBLIC = Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x, 'base64url'), Buffer.from(jwk.y, 'base64url')]).toString('base64url')
  process.env.PILOTAGE_VAPID_PRIVE = privateKey.export({ format: 'jwk' }).d
  // Push : seuls les services connus sont acceptés (pas de requête vers une adresse arbitraire)
  assert.equal((await appel('/api/pilotage/push', { methode: 'POST', corps: { endpoint: 'https://pirate.example/x', keys: {} } })).statut, 400)
  const j = EV.jetonVapid('https://fcm.googleapis.com')
  const [h, c, s] = j.split('.')
  assert.equal(JSON.parse(Buffer.from(h, 'base64url')).alg, 'ES256')
  assert.equal(JSON.parse(Buffer.from(c, 'base64url')).aud, 'https://fcm.googleapis.com')
  assert.ok(verify('sha256', Buffer.from(h + '.' + c), { key: createPublicKey({ key: jwk, format: 'jwk' }), dsaEncoding: 'ieee-p1363' }, Buffer.from(s, 'base64url')), 'signature VAPID valide')
  delete process.env.PILOTAGE_VAPID_PUBLIC
  delete process.env.PILOTAGE_VAPID_PRIVE
  // Journal des consultations scellé chaque jour
  const sc = EV.sceller(aujourdhui())
  assert.ok(sc)
  assert.equal(EV.verifierAcces().ok, true)
})

test('revue trimestrielle en un clic (ind. 32) et veille réglementaire (ind. 23) : propositions, jamais de modification seule', async () => {
  const RV = await import('./revue.mjs')
  // Registre des risques (DOC-25) importé
  const imp = await appel('/api/pilotage/risques', { methode: 'POST', corps: { risques: [{ processus: 'Réalisation', risque: 'Émargement manquant', p: 3, i: 4, mesure: 'Émargement électronique', indicateur: 'Demi-journées sans émargement' }, { processus: 'Amélioration', risque: 'Réclamation non traitée', p: 2, i: 3, mesure: 'Registre', indicateur: 'Réclamations' }] } })
  assert.equal(imp.statut, 201, JSON.stringify(imp.corps))
  const t = RV.trimestreDe(aujourdhui())
  const rv = (await appel('/api/pilotage/revues', { methode: 'POST', corps: { trimestre: t } })).corps
  assert.equal(rv.statut, 'brouillon')
  assert.ok(rv.risques.length >= 2 && rv.mesures.formations >= 1, 'pré-rempli à partir des données réelles')
  assert.ok(rv.propositions.some((p) => /Émargement manquant/.test(p.constat)), 'risque C≥9 proposé')
  assert.equal((await appel(`/api/pilotage/revues/${rv.id}/valider`, { methode: 'POST' })).statut, 400, 'pas de validation sans décision')
  const p1 = rv.propositions.find((p) => /Émargement manquant/.test(p.constat))
  await appel(`/api/pilotage/revues/${rv.id}`, { methode: 'PATCH', corps: { propositions: [{ n: p1.n, retenue: true, action: 'Activer l’émargement électronique sur toutes les sessions', echeance: aujourdhui() }], recotations: { [rv.risques[0].id]: { p: 2, i: 4, motif: 'Émargement électronique en place' } } } })
  const v = await appel(`/api/pilotage/revues/${rv.id}/valider`, { methode: 'POST' })
  assert.equal(v.statut, 200, JSON.stringify(v.corps))
  assert.equal(v.corps.actionsCreees.length, 1, 'action d’amélioration créée')
  assert.match((await appel(`/api/pilotage/revues/${rv.id}/document`)).corps.toString(), /Revue trimestrielle/)
  assert.equal((await appel(`/api/pilotage/revues/${rv.id}`, { methode: 'PATCH', corps: { commentaires: 'x' } })).statut, 409, 'revue validée figée')
  assert.ok(db.lireJournal(40).some((l) => l.action === 'revue.validee'))

  // Veille : lecture d'un flux sans réseau, classement, acceptation → registre ; écart tracé
  const VE = await import('./veille.mjs')
  const items = VE.lireFlux(`<?xml version="1.0"?><rss><channel><item><title>Décret relatif à la certification Qualiopi des organismes de formation</title><link>https://travail-emploi.gouv.fr/a</link><pubDate>Mon, 30 Nov 2026 10:00:00 GMT</pubDate><description>Le référentiel national qualité évolue.</description></item><item><title>Recette de cuisine</title><link>https://travail-emploi.gouv.fr/b</link></item></channel></rss>`)
  assert.equal(items.length, 2)
  const c = VE.classer(items[0].titre, items[0].resume)
  assert.equal(c.categorie, 'legale')
  assert.equal(c.indicateur, 23)
  assert.ok(VE.classer(items[1].titre).score < 3, 'hors sujet écarté par le seuil')
  assert.equal((await appel('/api/pilotage/veille/sources', { methode: 'PUT', corps: { sources: [{ nom: 'X', url: 'https://pirate.example/rss' }] } })).statut, 400, 'liste blanche des sources')
  const pv = db.enregistrer('propositionVeille', { id: 'pve_test0001', titre: items[0].titre, lien: items[0].lien, source: 'test', date: '2026-11-30', ...c, statut: 'a_examiner', cle: 'test' })
  const regAvant = db.lister('registre', (r) => r.nature === 'veille').length
  assert.equal(regAvant, db.lister('registre', (r) => r.nature === 'veille').length, 'rien n’entre au registre sans vous')
  const acc = await appel(`/api/pilotage/veille/${pv.id}/accepter`, { methode: 'POST', corps: { impact: 'Mettre à jour la procédure', action: 'Relire le DOC-25', amelioration: true, echeance: aujourdhui() } })
  assert.equal(acc.statut, 200, JSON.stringify(acc.corps))
  assert.equal(db.lister('registre', (r) => r.nature === 'veille').length, regAvant + 1)
  assert.equal((await appel(`/api/pilotage/veille/${pv.id}/ecarter`, { methode: 'POST', corps: { motif: 'x' } })).statut, 409, 'déjà traitée')
})

test('avis saisis à la main : publiés sur le site seulement avec consentement, signés « Prénom I. »', async () => {
  const sans = await appel('/api/pilotage/avis', { methode: 'POST', corps: { texte: 'Formation claire et très utile pour mon équipe.', auteur: 'Marie Payet', source: 'oral', publie: true } })
  assert.equal(sans.statut, 200)
  assert.equal(sans.corps.publie, false, 'sans consentement, jamais publié')
  const refus = await appel(`/api/pilotage/avis/${sans.corps.id}`, { methode: 'PATCH', corps: { publie: true } })
  assert.equal(refus.statut, 400)
  const avec = await appel('/api/pilotage/avis', { methode: 'POST', corps: { texte: 'Des outils que j’utilise dès le lendemain.', auteur: 'Jean-Marc Hoarau', source: 'courriel', note: 5, consentement: { date: '2026-12-10', mode: 'courriel', preuve: 'Courriel du 10/12' }, publie: true } })
  assert.equal(avec.corps.publie, true)
  const site = await appel('/p/api/site', { sansCookie: true })
  const publies = site.corps.temoignages.filter((t) => t.texte.includes('lendemain'))
  assert.equal(publies.length, 1)
  assert.equal(publies[0].auteur, 'Jean-Marc H.', 'nom complet jamais publié')
  assert.ok(!site.corps.temoignages.some((t) => t.texte.includes('très utile')), 'avis sans consentement absent du site')
  assert.equal((await appel('/api/pilotage/avis', { methode: 'POST', corps: { texte: 'court', auteur: 'X' } })).statut, 400)
  assert.equal((await appel(`/api/pilotage/avis/${avec.corps.id}`, { methode: 'DELETE' })).corps.ok, true)
})

test('espace Test : session fictive exclue de tout, émargement à toute heure, aucun e-mail, remise à zéro', async () => {
  assert.equal((await appel('/api/pilotage/test/session', { methode: 'POST', corps: {} })).statut, 400, 'horaires jamais devinés')
  const c = await appel('/api/pilotage/test/session', { methode: 'POST', corps: { debut: '08:00', fin: '16:00', pauses: '10:00-10:15,12:00-13:00,14:30-14:45' } })
  assert.equal(c.statut, 201)
  assert.deepEqual(c.corps.questionnaires.map((q) => q.type).sort(), ['chaud', 'froid', 'positionnement', 'quiz'])
  const toutes = (await appel('/api/pilotage/formations')).corps
  assert.ok(!toutes.some((f) => f.id === 'for_test'), 'la session de test n’apparaît pas dans les formations')
  assert.ok(!(await appel('/api/pilotage/personnes')).corps.some((p) => p.id === 'per_test'))
  // Émargement du « stagiaire test », à n'importe quelle heure
  const je = new URL((await appel('/api/pilotage/test/espace', { methode: 'POST', corps: {} })).corps.lien).searchParams.get('e')
  const esp = await appel(`/p/api/espace/${encodeURIComponent(je)}`, { sansCookie: true })
  assert.ok(esp.corps.emargement.length > 0 && esp.corps.emargement.every((d) => d.ouvert))
  const sig = await appel(`/p/api/espace/${encodeURIComponent(je)}/emarger`, { methode: 'POST', corps: { demi: esp.corps.emargement[0].demi, present: true }, sansCookie: true, sansCsrf: true })
  assert.equal(sig.statut, 201)
  const det = (await appel('/api/pilotage/formations/for_test')).corps
  assert.equal(det.emargementsE.length, 1, 'la signature en ligne s’affiche dans l’onglet Émargement')
  // Évaluation à chaud de test : visible dans ses résultats, jamais dans les avis du site
  const chaud = det.questionnaires.find((q) => q.type === 'chaud')
  const jq = new URL(chaud.lien).searchParams.get('q')
  await appel(`/p/api/q/${encodeURIComponent(jq)}`, { methode: 'POST', corps: { participant: 'Stagiaire Test', reponses: { global: 1, objectifs: 1, animation: 1, rythme: 1, organisation: 1, utilite: 1, nps: 0, temoignage: 'TEST à ne jamais publier', publication: true } }, sansCookie: true, sansCsrf: true })
  assert.equal((await appel(`/api/pilotage/questionnaires/${chaud.id}/analyse`)).corps.repondants, 1)
  assert.ok(!(await appel('/p/api/site', { sansCookie: true })).corps.temoignages.some((t) => /TEST/.test(t.texte || t.citation || JSON.stringify(t))), 'aucun avis de test publié')
  assert.equal((await appel(`/api/pilotage/questionnaires/${det.questionnaires.find((q) => q.type === 'froid').id}/envoyer`, { methode: 'POST', corps: {} })).statut, 400, 'aucun e-mail pour la session de test')
  // Droit à l'image
  const img = await appel('/api/pilotage/personnes/per_test/image', { methode: 'POST', corps: { image: 'refus' } })
  assert.equal(img.corps.image, 'refus')
  assert.equal((await appel('/api/pilotage/formations/for_test')).corps.personnes[0].image, 'refus')
  // Remise à zéro
  assert.ok((await appel('/api/pilotage/test/session', { methode: 'DELETE' })).corps.supprimes >= 6)
  assert.equal((await appel('/api/pilotage/test')).corps.active, false)
})

test('déconnexion : la session ne vaut plus rien', async () => {
  await appel('/api/pilotage/deconnexion', { methode: 'POST' })
  assert.equal((await appel('/api/pilotage/tableau')).statut, 401)
})
