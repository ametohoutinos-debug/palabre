# Administration et préparation mobile PALABRE

## Tableau de bord administrateur

L'API `/api/admin` et la page `/admin` sont protégées côté serveur. L'accès est refusé par défaut.

1. Dans les variables d'environnement du service Render, ajouter `PALABRE_ADMIN_IDS`.
2. Renseigner un ou plusieurs UUID de profils autorisés, séparés par des virgules.
3. Redéployer le service.
4. Ouvrir `/admin` avec un compte dont l'UUID figure dans cette variable.

Pour retrouver un UUID, consulter la colonne `id` de la table PostgreSQL `profiles` pour le compte administrateur prévu. Ne jamais mettre cette liste dans le code frontend ni dans une variable publique `NEXT_PUBLIC_*`.

Le tableau présente des compteurs et les 100 signalements les plus récents. Il n'affiche pas le contenu des conversations. Les actions de suspension/réactivation de comptes et la résolution des signalements ne sont pas encore implémentées.

## Android et iOS

PALABRE est préparé comme application web installable (PWA) :
- manifeste avec affichage autonome et icônes ;
- métadonnées Apple Web App ;
- zone d'affichage compatible avec les encoches et barres système ;
- service worker et cache hors ligne déjà présents.

Sur Android, ouvrir PALABRE dans Chrome puis choisir « Installer l'application » ou « Ajouter à l'écran d'accueil ».
Sur iPhone/iPad, ouvrir PALABRE dans Safari, utiliser Partager puis « Sur l'écran d'accueil ».

Cette préparation PWA ne constitue pas encore des paquets natifs APK/AAB ou IPA. La publication sur Google Play et l'App Store demandera une étape Capacitor, les identifiants de signature et les comptes développeur correspondants.

## Connexions faibles

L'économie de données existante ralentit la synchronisation et la présence. Elle s'active désormais automatiquement sur les connexions 2G/Save-Data lorsque l'utilisateur n'a pas encore défini son choix. L'utilisateur conserve la possibilité de régler manuellement cette option.
