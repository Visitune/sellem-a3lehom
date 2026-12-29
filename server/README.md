# Serveur d'alerte automatique (Vercel + Resend)

Ce dossier contient les fonctions serverless qui préviennent **par e-mail** la
famille lorsque le signe quotidien manque.

```
api/checkin.ts      # POST  — la PWA transmet le dernier signe (protégé par CHECKIN_SECRET)
api/alert-cron.ts   # GET   — cron horaire : vérifie le retard, envoie l'e-mail (protégé par CRON_SECRET)
server/lib/         # logique pure + stockage Blob + envoi Resend
vercel.json         # planning du cron (toutes les heures, 08h15–22h15 UTC)
```

## Principe

1. À chaque appui sur le bouton (et à chaque sauvegarde des réglages), la PWA
   appelle `POST /api/checkin` avec le dernier horodatage et la configuration
   (heure limite, e-mails, fuseau horaire).
2. L'état est stocké dans **Vercel Blob** (un seul fichier JSON).
3. Le cron horaire appelle `GET /api/alert-cron` : si le signe est en retard et
   qu'aucun alerte n'a été envoyée aujourd'hui (heure locale de la famille),
   un e-mail part via **Resend**.
4. Au plus **un e-mail par famille et par jour** ; un échec d'envoi est
   réessayé au tick suivant (l'état n'est marqué « envoyé » qu'après succès).

## Déploiement pas à pas (Vercel)

1. **Pousser le projet** sur un dépôt GitHub puis l'importer dans
   [vercel.com/new](https://vercel.com/new) (framework : Vite, build
   `npm run build`, output `dist` — détecté automatiquement).

2. **Créer un stockage Blob** : dashboard Vercel → projet → *Storage* →
   *Create Database* → *Blob*. Cela définit automatiquement
   `BLOB_READ_WRITE_TOKEN`.

3. **Définir les variables d'environnement** (Settings → Environment
   Variables) :

   | Variable | Rôle |
   |---|---|
   | `CHECKIN_SECRET` | Mot de passe partagé entre la PWA et `/api/checkin`. Générez-le : `openssl rand -hex 24` |
   | `CRON_SECRET` | Secret interne Vercel Cron. Générez-le de la même façon |
   | `RESEND_API_KEY` | Clé API Resend (`re_…`) |
   | `ALERT_FROM` | Expéditeur vérifié, ex. `Sellem a3lehom <alertes@votre-domaine.tn>` |

4. **Resend** : créez un compte sur [resend.com](https://resend.com)
   (gratuit jusqu'à 3 000 e-mails/mois et 100/jour), validez votre domaine
   (ou utilisez provisoirement `onboarding@resend.dev`, qui n'envoie qu'à
   l'adresse e-mail de votre compte Resend), puis générez la clé API.

5. **Redéployer** (les variables d'environnement ne s'appliquent qu'aux
   déploiements suivants).

6. **Côté PWA** : *Réglages* → *Alerte automatique à la famille* → activez le
   bascule et renseignez la même valeur que `CHECKIN_SECRET`. Sauvegardez.

## Vérification

> **Note** : les fonctions `api/` ne sont pas servies par `npm run dev` (Vite
> ne gère pas les serverless functions) — elles répondent une fois déployées
> sur Vercel, ou via `npx vercel dev`.

```bash
# 1. Le cron répond (doit renvoyer 401 sans le bon secret) :
curl -i https://votre-app.vercel.app/api/alert-cron

# 2. Déclencher manuellement avec le bon secret :
curl -i -H "Authorization: Bearer VOTRE_CRON_SECRET" \
  https://votre-app.vercel.app/api/alert-cron

# 3. Simuler un signe :
curl -i -X POST https://votre-app.vercel.app/api/checkin \
  -H "Content-Type: application/json" \
  -H "x-checkin-secret: VOTRE_CHECKIN_SECRET" \
  -d '{"scheduleMode":"daily","dailyDeadline":"12:00","familyEmails":"a@x.fr","personName":"el 7ajj","timezoneOffsetMin":-60}'
```

Ensuite, avec une heure limite dépassée et un `lastCheckInAt` absent, l'appel
n°2 doit renvoyer `{"ok":true,"alerted":"…"}` et l'e-mail arrive.

## Limites connues

- **Vercel Blob uniquement** : ce déploiement ne fonctionne pas tel quel sur
  Netlify (remplacer `server/lib/blobStore.ts` par un autre stockage).
- Plan Hobby Vercel : fréquence cron minimale horaire — le planning
  `15 8-22 * * *` (UTC) couvre 09h15–23h15 heure de Tunisie.
- Un seul état par déploiement : une installation = une famille.
- `ALERT_FROM` doit impérativement être un expéditeur **vérifié** chez Resend,
  sinon l'API renvoie une erreur 422.

## Tests

```bash
npm test          # inclut server/lib/alertLogic.test.ts (28 tests)
npm run lint      # vérifie aussi api/ et server/
```
