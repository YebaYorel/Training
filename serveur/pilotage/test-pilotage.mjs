// Test de bout en bout du moteur Pilotage : vrai serveur HTTP, base SQLite en mémoire, fichiers en dossier temporaire.
//   npm run test:pilotage
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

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
  const r = await appel(`/api/pilotage/formations/${fpa.id}/questionnaires`, { methode: 'POST', corps: { type: 'chaud' } })
  assert.equal(r.statut, 201)
  assert.match(r.corps.qr, /^<svg/)
  const jeton = new URL(r.corps.lien).searchParams.get('q')
  const pub = await appel(`/p/api/q/${encodeURIComponent(jeton)}`, { sansCookie: true })
  assert.equal(pub.statut, 200)
  assert.ok(pub.corps.questions.every((x) => x.bonne === undefined), 'aucune bonne réponse exposée')
  const reponses = { global: 4, objectif_0: 4, objectif_1: 3, animation: 4, rythme: 1, supports: 4, organisation: 4, utilite: 4, nps: 9, temoignage: 'Très concret, merci !', publication: true }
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

test('déconnexion : la session ne vaut plus rien', async () => {
  await appel('/api/pilotage/deconnexion', { methode: 'POST' })
  assert.equal((await appel('/api/pilotage/tableau')).statut, 401)
})
