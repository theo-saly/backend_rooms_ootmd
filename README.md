# Backend Multijoueur - Serveur WebSocket

Ce dossier contient le serveur backend Node.js pour gérer le mode multijoueur du film interactif.

## Installation

```bash
cd backend
npm install
```

## Démarrage

### Mode production
```bash
npm start
```

### Mode développement (avec auto-reload)
```bash
npm run dev
```

Le serveur démarre par défaut sur le port **8080**.

## Configuration

Vous pouvez changer le port via une variable d'environnement :
```bash
PORT=3001 npm start
```

## Fonctionnalités

- ✅ Création de salles avec codes uniques
- ✅ Système de lobby avec gestion du host
- ✅ Synchronisation des joueurs en temps réel
- ✅ Système de vote à la majorité
- ✅ Gestion des égalités (choix aléatoire)
- ✅ Transfert automatique du rôle de host
- ✅ Nettoyage automatique des salles vides

## Structure

```
backend/
├── server.js       # Serveur WebSocket principal
├── package.json    # Dépendances et scripts
└── README.md       # Ce fichier
```

## Logs

Le serveur affiche des logs pour chaque événement :
- 🚀 Démarrage du serveur
- ✅ Connexion d'un client
- 📦 Création d'une room
- 👤 Joueur rejoint/quitte
- 🗳️  Vote d'un joueur
- 🎬 Partie démarrée
- ❌ Déconnexion

## Déploiement en Production (Gratuit)

### Option 1 : Render (Recommandé) ⭐

**Avantages :** 750h gratuites/mois, SSL automatique, déploiement facile

1. Créez un compte sur [render.com](https://render.com)
2. Créez un nouveau **Web Service**
3. Connectez votre repository Git
4. Configuration :
   - **Build Command** : `npm install`
   - **Start Command** : `npm start`
   - **Environment** : Node
5. Variables d'environnement (optionnel) :
   ```
   ALLOWED_ORIGINS=https://votre-frontend.com
   ```
6. Cliquez sur "Create Web Service"

Votre backend sera accessible à : `https://votre-app.onrender.com`

⚠️ **Note** : Les instances gratuites s'endorment après 15 minutes d'inactivité. La première requête après le réveil peut prendre 30 secondes.

---

### Option 2 : Railway

**Avantages :** 5$/mois gratuit, configuration automatique

1. Créez un compte sur [railway.app](https://railway.app)
2. Cliquez sur "New Project" → "Deploy from GitHub repo"
3. Sélectionnez votre repository et le dossier `backend`
4. Railway configure tout automatiquement
5. Ajoutez des variables d'environnement si nécessaire

URL générée automatiquement : `https://votre-app.up.railway.app`

---

### Option 3 : Fly.io

**Avantages :** Excellent support WebSocket, gratuit jusqu'à 3 machines

1. Installez Fly CLI :
   ```bash
   curl -L https://fly.io/install.sh | sh
   ```

2. Créez un compte :
   ```bash
   fly auth signup
   ```

3. Dans le dossier `backend` :
   ```bash
   fly launch
   ```

4. Répondez aux questions :
   - App name : `votre-app-backend`
   - Region : Choisissez la plus proche
   - PostgreSQL : Non
   - Redis : Non

5. Déployez :
   ```bash
   fly deploy
   ```

URL : `https://votre-app-backend.fly.dev`

---

### Configuration Frontend

Après le déploiement, créez un fichier `.env` à la racine du frontend :

```env
# Production
VITE_WS_URL=https://votre-backend.onrender.com

# Développement (commentez en prod)
# VITE_WS_URL=http://localhost:8081
```

---

### Sécurisation pour la Production

1. **Limitez les origines CORS** (variables d'environnement sur Render/Railway/Fly.io) :
   ```
   ALLOWED_ORIGINS=https://votre-frontend.vercel.app,https://votre-frontend.netlify.app
   ```

2. **Utilisez HTTPS** : Toutes ces plateformes fournissent SSL gratuit

3. **Rate limiting** (optionnel) : Ajoutez une limitation des connexions

---

### Monitoring

Pour surveiller votre backend gratuit :

- **Render** : Dashboard avec logs en temps réel
- **Railway** : Logs et métriques intégrés
- **Fly.io** : `fly logs` dans le terminal

---

## Déploiement traditionnel

Pour déployer sur votre propre serveur, vous pouvez utiliser :

### PM2 (Process Manager)
```bash
npm install -g pm2
pm2 start server.js --name "ootmd-multiplayer"
pm2 save
pm2 startup
```

### DigitalOcean / AWS / VPS
1. Créez une instance Ubuntu
2. Installez Node.js :
   ```bash
   curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
   sudo apt-get install -y nodejs
   ```
3. Clonez votre repository
4. Installez les dépendances : `npm install`
5. Utilisez PM2 ou systemd pour lancer le serveur
6. Configurez Nginx en reverse proxy (optionnel)

---

## Dépannage Production

### Le serveur ne répond pas
- Vérifiez les logs sur votre plateforme
- Assurez-vous que le port est configuré correctement (`process.env.PORT`)

### WebSocket ne se connecte pas
- Vérifiez que l'URL commence par `https://` (pas `wss://` avec Socket.IO)
- Vérifiez la configuration CORS
- Testez avec `*` pour le CORS avant de restreindre

### Performance lente
- Les plans gratuits ont des ressources limitées
- Considérez un upgrade si vous avez beaucoup d'utilisateurs simultanés
