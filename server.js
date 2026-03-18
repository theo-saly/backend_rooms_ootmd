import { Server } from 'socket.io';
import { v4 as uuidv4 } from 'uuid';

const PORT = process.env.PORT || 8081;

// Configuration CORS pour la production
const allowedOrigins = process.env.ALLOWED_ORIGINS 
  ? process.env.ALLOWED_ORIGINS.split(',')
  : '*';

const io = new Server(PORT, {
  cors: {
    origin: allowedOrigins,
    methods: ['GET', 'POST']
  }
});

// Stockage en mémoire des rooms et joueurs
const rooms = new Map();
const players = new Map();
const voteTimers = new Map();

// Générer un code de room unique
function generateRoomCode() {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let code;
  do {
    code = '';
    for (let i = 0; i < 6; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
  } while (Array.from(rooms.values()).some(room => room.code === code));
  
  return code;
}

// Démarrer un vote avec timer
function startVote(room, choices, duration = 15) {
  room.votes.clear();
  room.voteStartTime = Date.now();
  room.voteDuration = duration;

  // Informer tous les joueurs
  io.to(room.id).emit('vote_started', {
    choices,
    duration
  });

  // Timer pour terminer le vote automatiquement
  const timerId = setTimeout(() => {
    endVote(room);
  }, duration * 1000);

  voteTimers.set(room.id, timerId);
}

// Terminer un vote et déterminer le gagnant
function endVote(room) {
  // Annuler le timer s'il existe
  const timerId = voteTimers.get(room.id);
  if (timerId) {
    clearTimeout(timerId);
    voteTimers.delete(room.id);
  }

  const voteCounts = {};
  room.votes.forEach(vote => {
    voteCounts[vote.choice] = (voteCounts[vote.choice] || 0) + 1;
  });

  let winner = null;
  let maxVotes = 0;
  const tied = [];

  Object.entries(voteCounts).forEach(([choice, count]) => {
    if (count > maxVotes) {
      maxVotes = count;
      winner = choice;
      tied.length = 0;
      tied.push(choice);
    } else if (count === maxVotes && count > 0) {
      tied.push(choice);
    }
  });

  // En cas d'égalité ou aucun vote, choix aléatoire
  const isTie = tied.length > 1;
  if (isTie || !winner) {
    // Si personne n'a voté, on prend la première option disponible
    const choices = room.currentChoices || [];
    const options = tied.length > 0 ? tied : choices;
    winner = options[Math.floor(Math.random() * options.length)];
  }

  io.to(room.id).emit('vote_ended', {
    winner,
    votes: voteCounts,
    isTie
  });

  // Changer de scène après un court délai
  setTimeout(() => {
    room.currentScene = winner;
    room.votes.clear();
    io.to(room.id).emit('scene_changed', { scene: winner });
  }, 1000);
}

io.on('connection', (socket) => {
  console.log('✅ Client connecté:', socket.id);

  // Créer une room
  socket.on('create_room', ({ username, maxPlayers }) => {
    try {
      const roomId = uuidv4();
      const playerId = uuidv4();
      const code = generateRoomCode();

      const player = {
        id: playerId,
        username: username || 'Joueur',
        isHost: true,
        isReady: true,
        socketId: socket.id
      };

      const room = {
        id: roomId,
        code,
        hostId: playerId,
        players: [player],
        maxPlayers: maxPlayers || 6,
        status: 'waiting',
        currentScene: 'scene1',
        createdAt: new Date(),
        votes: new Map(),
        currentChoices: []
      };

      rooms.set(roomId, room);
      players.set(socket.id, { roomId, playerId });
      socket.join(roomId);

      console.log(`📦 Room créée: ${code} (${roomId})`);
      socket.emit('room_created', { room, playerId });
    } catch (error) {
      console.error('Erreur lors de la création de la room:', error);
      socket.emit('error', { message: 'Erreur lors de la création de la room' });
    }
  });

  // Rejoindre une room
  socket.on('join_room', ({ code, username }) => {
    try {
      const room = Array.from(rooms.values()).find(r => r.code === code.toUpperCase());
      
      if (!room) {
        socket.emit('error', { message: 'Room introuvable' });
        return;
      }

      if (room.players.length >= room.maxPlayers) {
        socket.emit('error', { message: 'Room pleine' });
        return;
      }

      if (room.status !== 'waiting') {
        socket.emit('error', { message: 'Partie déjà en cours' });
        return;
      }

      const playerId = uuidv4();
      const player = {
        id: playerId,
        username: username || 'Joueur',
        isHost: false,
        isReady: false,
        socketId: socket.id
      };

      room.players.push(player);
      players.set(socket.id, { roomId: room.id, playerId });
      socket.join(room.id);

      console.log(`👤 ${username} a rejoint la room ${room.code}`);
      socket.emit('room_joined', { room, playerId });
      socket.to(room.id).emit('player_joined', { player });
    } catch (error) {
      console.error('Erreur lors de la connexion à la room:', error);
      socket.emit('error', { message: 'Erreur lors de la connexion' });
    }
  });

  // Quitter une room
  socket.on('leave_room', ({ roomId }) => {
    handlePlayerLeave(socket.id);
  });

  // Marquer comme prêt
  socket.on('player_ready', ({ isReady }) => {
    const playerData = players.get(socket.id);
    if (!playerData) return;

    const room = rooms.get(playerData.roomId);
    if (!room) return;

    const player = room.players.find(p => p.id === playerData.playerId);
    if (player) {
      player.isReady = isReady;
      console.log(`${player.username} est ${isReady ? 'prêt' : 'pas prêt'}`);
      io.to(room.id).emit('player_ready', { 
        playerId: player.id, 
        isReady 
      });
    }
  });

  // Démarrer la partie
  socket.on('start_game', () => {
    const playerData = players.get(socket.id);
    if (!playerData) return;

    const room = rooms.get(playerData.roomId);
    if (!room || room.hostId !== playerData.playerId) {
      socket.emit('error', { message: 'Seul le host peut démarrer la partie' });
      return;
    }

    // Vérifier que tous les joueurs sont prêts
    const allReady = room.players.every(p => p.isReady);
    if (!allReady) {
      socket.emit('error', { message: 'Tous les joueurs doivent être prêts' });
      return;
    }

    room.status = 'playing';
    console.log(`🎬 Partie démarrée dans la room ${room.code}`);
    io.to(room.id).emit('game_started', { initialScene: 'scene1' });
  });

  // Démarrer un vote (host seulement)
  socket.on('start_vote', ({ choices, duration }) => {
    const playerData = players.get(socket.id);
    if (!playerData) return;

    const room = rooms.get(playerData.roomId);
    if (!room || room.status !== 'playing') return;

    // Vérifier que c'est le host
    if (room.hostId !== playerData.playerId) {
      socket.emit('error', { message: 'Seul le host peut démarrer un vote' });
      return;
    }

    console.log(`🗳️  Vote démarré dans la room ${room.code} - ${choices.length} choix`);
    room.currentChoices = choices;
    startVote(room, choices, duration || 15);
  });

  // Voter pour un choix
  socket.on('cast_vote', ({ choice }) => {
    const playerData = players.get(socket.id);
    if (!playerData) return;

    const room = rooms.get(playerData.roomId);
    if (!room || room.status !== 'playing') return;

    // Enregistrer le vote
    room.votes.set(playerData.playerId, {
      playerId: playerData.playerId,
      choice,
      timestamp: new Date()
    });

    // Calculer les compteurs
    const voteCounts = {};
    room.votes.forEach(vote => {
      voteCounts[vote.choice] = (voteCounts[vote.choice] || 0) + 1;
    });

    const player = room.players.find(p => p.id === playerData.playerId);
    console.log(`🗳️  ${player?.username} a voté pour ${choice}`);

    // Mettre à jour l'état du vote
    io.to(room.id).emit('vote_state_updated', {
      totalPlayers: room.players.length,
      votes: Array.from(room.votes.values()),
      voteCounts,
      timeRemaining: Math.max(0, room.voteDuration - (Date.now() - room.voteStartTime) / 1000)
    });

    // Si tous les joueurs ont voté, terminer immédiatement
    if (room.votes.size === room.players.length) {
      console.log(`✅ Tous les joueurs ont voté dans la room ${room.code}`);
      endVote(room);
    }
  });

  // Gérer la déconnexion
  socket.on('disconnect', () => {
    console.log('❌ Client déconnecté:', socket.id);
    handlePlayerLeave(socket.id);
  });
});

// Fonction pour gérer le départ d'un joueur
function handlePlayerLeave(socketId) {
  const playerData = players.get(socketId);
  if (!playerData) return;

  const room = rooms.get(playerData.roomId);
  if (!room) return;

  const player = room.players.find(p => p.id === playerData.playerId);
  const playerName = player?.username || 'Joueur';

  // Retirer le joueur de la room
  room.players = room.players.filter(p => p.id !== playerData.playerId);
  
  // Retirer son vote s'il existe
  room.votes.delete(playerData.playerId);

  console.log(`👋 ${playerName} a quitté la room ${room.code}`);

  if (room.players.length === 0) {
    // Supprimer la room si elle est vide
    const timerId = voteTimers.get(room.id);
    if (timerId) {
      clearTimeout(timerId);
      voteTimers.delete(room.id);
    }
    rooms.delete(room.id);
    console.log(`🗑️  Room ${room.code} supprimée (vide)`);
  } else {
    // Transférer le rôle de host si nécessaire
    if (room.hostId === playerData.playerId) {
      const newHost = room.players[0];
      newHost.isHost = true;
      room.hostId = newHost.id;
      console.log(`👑 ${newHost.username} est maintenant le host`);
    }
    
    io.to(room.id).emit('player_left', { playerId: playerData.playerId });
  }

  players.delete(socketId);
}

// Nettoyer les rooms vides toutes les heures
setInterval(() => {
  const now = Date.now();
  rooms.forEach((room, roomId) => {
    // Supprimer les rooms vides de plus d'1 heure
    if (room.players.length === 0 && (now - room.createdAt.getTime()) > 3600000) {
      rooms.delete(roomId);
      console.log(`🗑️  Room ${room.code} supprimée (expirée)`);
    }
  });
}, 3600000); // Toutes les heures

console.log(`🚀 Serveur WebSocket démarré sur le port ${PORT}`);
console.log(`📡 En attente de connexions...`);
