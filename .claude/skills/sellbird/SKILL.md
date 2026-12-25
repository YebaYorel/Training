---
name: sellbird
description: Prospection commerciale B2B avec Sellbird (trouver des entreprises à La Réunion, identifier le décideur, rédiger les mails, faire valider, suivre les réponses). Utiliser pour prospecter, relancer ou installer Sellbird.
---

# Sellbird pour YEBA FORMATIONS

Application locale (AGPL-3.0) : elle tourne sur le **PC d'Aurélien**, pas dans le cloud (session éphémère).

## Installer sur le PC

```bash
python scripts/installer_sellbird_pc.py
```

Puis, à la main : compléter `persona.email` et `compliance.postal_address`, `sellbird dashboard`,
connecter la boîte d'envoi, `sellbird connect` (ajoute Sellbird à Claude), `sellbird run`.
Il faut un abonnement Claude Pro ou Max (CLI connecté).

## Règles non négociables

- `require_approval: true`. Claude rédige et explique ; Aurélien approuve et envoie.
- 10 envois par jour au maximum au départ, sur un domaine d'envoi distinct et préchauffé.
- LinkedIn, SMS et publication sociale restent désactivés.
- Consulter la table Airtable « Oppositions STOP » et l'ajouter à la liste d'exclusion avant la première campagne.
- Ne pas activer un service payant ou un vérificateur d'adresses sans accord (coût, sous-traitant, lieu d'hébergement).

## Conformité à signaler à chaque usage

- **RGPD** : prospection B2B sur intérêt légitime ; message en lien avec la fonction, source des données
  indiquée, opposition simple, durée de conservation, inscription au registre. Les textes traités par le
  modèle (Claude) et la boîte Gmail sortent de l'UE (chapitre V).
- **IA Act** : risque minimal pour des mails rédigés par IA et relus par un humain ; à réévaluer si un
  agent conversationnel répond seul (art. 50 : annoncer l'IA).
