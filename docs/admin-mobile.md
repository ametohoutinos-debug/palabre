# Administration, réseau et application Android

## Modération

La page `/admin` permet de suspendre/réactiver un compte et de marquer un signalement comme traité. Les actions sont vérifiées côté serveur avec `requireAdmin()`. Un compte suspendu ne peut plus ouvrir de session ni utiliser une session existante. L'administrateur connecté ne peut pas suspendre son propre compte.

Avant le déploiement, exécuter une seule fois sur la base PostgreSQL de Render le script `drizzle/0001_admin_moderation.sql`. Il ajoute les colonnes de suspension et de suivi des signalements. Conserver `PALABRE_ADMIN_IDS` comme variable privée Render.

## Android avec Capacitor

La configuration `capacitor.config.ts` est préparée (le dossier `public` sert de répertoire local minimal ; l’application et ses API sont chargées depuis l’URL HTTPS configurée). Le projet Next.js utilise des routes serveur et une base PostgreSQL : pour cette première enveloppe Android, configurer `PALABRE_WEB_URL` avec l'URL HTTPS publique de PALABRE. Le paquet Android affichera alors l'application hébergée, les API restant sur le serveur.

Dans un environnement de développement avec Android Studio et le SDK Android :
```bash
npm install @capacitor/core @capacitor/cli @capacitor/android
npx cap add android
PALABRE_WEB_URL=https://VOTRE-DOMAINE npx cap sync android
npx cap open android
```
Dans Android Studio, générer un APK de test via Build > Build Bundle(s) / APK(s) > Build APK(s), ou un AAB signé pour Google Play. Ne pas publier un APK avant d'avoir configuré l'URL HTTPS, l'icône, le nom de package et la signature. Ce dépôt contient la configuration Capacitor mais aucun APK compilé.

## Réseau mobile

Le mode économie de données conserve une synchronisation plus espacée et une présence moins fréquente. La synchronisation standard est également ralentie à 5 secondes pour réduire le trafic de fond sur les réseaux mobiles, et à 15 secondes en économie de données. Le service worker ne met jamais les routes API en cache : les messages et données personnelles ne sont donc pas servis depuis un cache partagé.
