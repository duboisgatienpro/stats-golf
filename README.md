# Stats Golf – Brigode

App web mobile pour saisir rapidement ses stats de golf, envoyer l'image du bilan au coach et exporter ses parties vers Excel.

- Fonctionne hors ligne une fois ouverte (installable : Safari → Partager → « Sur l'écran d'accueil »).
- Les parties restent sur le téléphone de chaque joueur (aucun serveur, aucun compte).
- Parcours pré-chargés dans `courses.js`.
- Deux formules au départ d'une partie : simple, ou stats avancées (distance et position avant l'approche).
- Coups gagnés / perdus : estimation par tranches de distance ; tables et hypothèses dans `analyse.js`.
- Une partie peut être arrêtée à tout moment : seuls les trous joués comptent (18 trous arrêtés après le 9 = « 9 aller »).
