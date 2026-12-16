# Japon — SvelteKit

Application web SvelteKit + TypeScript + Tailwind CSS (charte shadcn) + MapLibre GL JS + Upstash Redis pour préparer un voyage au Japon à deux (Nell & Thomas).

## Développement local (connecté à l'Upstash Redis de Vercel)

1. Installer les dépendances :
   ```bash
   npm install
   ```
2. Récupérer les variables d'environnement Vercel (dont votre base Upstash) :
   ```bash
   npx vercel env pull .env.local
   ```
3. Lancer le serveur de développement :
   ```bash
   npm run dev
   ```

## Architecture & Optimisation Free Tier

- **Zéro `localStorage`** : l'identité (`Nell` / `Thomas`) est persistée par cookie HTTP (`/api/author`), et les données météo/tourisme sont servies directement depuis les API SvelteKit avec `Cache-Control: no-store`.
- **Stockage Redis découpé (`v2`)** :
  - `japantrip:v2:meta` (~200 octets) : version, date de mise à jour et paramètres du voyage. La synchronisation interroge d'abord ce compteur ; si la version n'a pas changé, aucun transfert complet n'a lieu.
  - `japantrip:v2:activities` & `japantrip:v2:steps` : collections séparées mises à jour de façon granulaire via Redis `pipeline()`.
  - `japantrip:v2:photo:<id>` : photos compressées extraites hors du JSON principal et servies via `/api/photos/<id>` avec cache HTTP immutable (`max-age=31536000`).
- **Météo & données officielles** :
  - `japantrip:official:v2` : observations JMA (Sakura/Momiji) et nuitées JTA/e-Stat mises en cache séparément (7 jours, uniquement si complètes).
  - `japantrip:weather:v2:<start>:<end>` : données Open-Meteo (incluant la hauteur de neige réelle ERA5 `snow_depth`) renvoyées dans un format compact sans redondance.
