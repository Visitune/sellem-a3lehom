# Sellem a3lehom — bouton quotidien pour la famille

Un bouton quotidien ultra simple (« Labes, ça va ») installable sur le téléphone
d'un proche, qui enregistre le signe du jour et permet de le partager à la famille
sur **WhatsApp** ou par **e-mail**. Pensé pour un utilisateur âgé : un seul geste,
une icône sur l'écran d'accueil, et un mode « ultra-simple » sans navigation.

## Fonctionnement

- **Règle du signe** : heure limite fixe chaque jour, ou délai libre entre deux signes (12 h → 7 jours).
- **Envoi** : WhatsApp (`wa.me`, groupe ou contact direct), e-mail (`mailto:`), ou simple enregistrement local.
- **Mode ultra-simple** : masque tous les onglets, ne laisse que le grand bouton. Activé automatiquement via le lien partagé.
- **Lien de configuration partageable** (`?cfg=…`) : on configure une fois sur son téléphone, on envoie le lien à la famille, le téléphone du proche s'auto-paramètre.
- **Hors ligne** : tout fonctionne sans réseau, les signes restent enregistrés localement (`localStorage`).

## Développement

Prérequis : Node.js ≥ 20.

```bash
npm install
npm run dev      # http://localhost:3000
npm run lint     # vérification TypeScript
npm test         # tests unitaires (Vitest)
npm run build    # build de production + service worker PWA (dist/)
```

## Déploiement

Le site est 100 % statique : n'importe quel hébergeur statique convient
(Netlify, Vercel, GitHub Pages…).

### Netlify / Vercel

- Build command : `npm run build`
- Publish directory : `dist`

### GitHub Pages (sous-chemin)

Si le site est servi sous un sous-chemin (`https://user.github.io/mon-projet/`),
définissez `base` dans `vite.config.ts` :

```ts
base: '/mon-projet/',
```

## Alertes automatiques à la famille (e-mail)

Voir [`server/README.md`](server/README.md) : une fonction serverless avec cron
vérifie chaque jour si le signe a été fait et envoie un e-mail à la famille
(via Resend) en cas de dépassement.

## Structure

```
src/
  App.tsx                 # état global, navigation, rappels
  components/             # vues et composants partagés
  lib/storage.ts          # logique pure (statuts, messages, réglages)
  hooks/usePWAInstall.ts  # installation PWA + statut réseau
server/                   # fonction serverless d'alerte (hors bundle)
```

## Notes

- Historique limité à 120 entrées sur l'appareil.
- En cas de danger immédiat en Tunisie : **190** (SAMU), **198**, ou **112**.
- Ce projet ne remplace pas un service d'urgence.
