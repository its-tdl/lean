import { initializeApp, getApps } from "firebase/app";
import {
  getFirestore,
  collection,
  doc,
  setDoc,
  getDoc,
  getDocs,
  updateDoc,
  onSnapshot,
  query,
  orderBy,
  serverTimestamp,
  arrayUnion,
  increment,
  writeBatch,
} from "firebase/firestore";

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApps()[0];
const db = getFirestore(app);

// ─── GAME SESSION ───────────────────────────────────────────

export async function createGameSession(hostName) {
  console.log("Trying to write to Firestore...");

  try {
    const gameId = "TEST123";

    const gameRef = doc(db, "games", gameId);

    await setDoc(gameRef, {
      gameId,
      test: "working",
      createdAt: new Date(),
    });

    console.log("WRITE SUCCESS");

    return gameId;
  } catch (err) {
    console.error("WRITE FAILED:", err);
    throw err;
  }
}

export function subscribeToGame(gameId, callback) {
  return onSnapshot(doc(db, "games", gameId), (snap) => {
    if (snap.exists()) callback({ id: snap.id, ...snap.data() });
  });
}

export async function getGame(gameId) {
  const snap = await getDoc(doc(db, "games", gameId));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

export async function updateGame(gameId, data) {
  await updateDoc(doc(db, "games", gameId), data);
}

// ─── TEAMS ──────────────────────────────────────────────────

export async function createTeam(gameId, teamName) {
  const teamId = Math.random().toString(36).substring(2, 8);
  const teamRef = doc(db, "games", gameId, "teams", teamId);
  await setDoc(teamRef, {
    teamId,
    teamName,
    players: [],
    totalScore: 0,
    rounds: {},
  });
  return teamId;
}

export function subscribeToTeams(gameId, callback) {
  const q = query(collection(db, "games", gameId, "teams"));
  return onSnapshot(q, (snap) => {
    const teams = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    callback(teams);
  });
}

export async function getTeam(gameId, teamId) {
  const snap = await getDoc(doc(db, "games", gameId, "teams", teamId));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

export async function updateTeam(gameId, teamId, data) {
  await updateDoc(doc(db, "games", gameId, "teams", teamId), data);
}

// ─── PLAYERS ────────────────────────────────────────────────

const ROLES = ["Supplier", "Manufacturing", "Transport", "Sales"];

export async function joinTeam(gameId, teamId, playerName) {
  const team = await getTeam(gameId, teamId);
  if (!team) throw new Error("Team not found");
  if (team.players.length >= 4) throw new Error("Team is full");

  const role = ROLES[team.players.length];
  const playerId = Math.random().toString(36).substring(2, 8);
  const player = {
    playerId,
    name: playerName,
    role,
    level: 1,
    capital: 100,
    invested: false,
    currentInvestment: 0,
  };

  await updateDoc(doc(db, "games", gameId, "teams", teamId), {
    players: arrayUnion(player),
  });

  return { playerId, role };
}

export function subscribeToTeam(gameId, teamId, callback) {
  return onSnapshot(doc(db, "games", gameId, "teams", teamId), (snap) => {
    if (snap.exists()) callback({ id: snap.id, ...snap.data() });
  });
}

// ─── INVESTMENTS ────────────────────────────────────────────

export async function submitInvestment(gameId, teamId, playerId, amount) {
  const team = await getTeam(gameId, teamId);
  const players = team.players.map((p) => {
    if (p.playerId === playerId) {
      const maxInvest = p.capital;
      const clamped = Math.min(Math.max(0, amount), maxInvest);
      return { ...p, currentInvestment: clamped, invested: true };
    }
    return p;
  });
  await updateTeam(gameId, teamId, { players });
}

// ─── ROUND MANAGEMENT ──────────────────────────────────────

export async function startGame(gameId) {
  await updateGame(gameId, {
    status: "playing",
    currentRound: 1,
    roundDeadline: Date.now() + 90000,
  });
}

export async function advanceRound(gameId) {
  const game = await getGame(gameId);
  const nextRound = game.currentRound + 1;

  if (nextRound > game.totalRounds) {
    await updateGame(gameId, { status: "finished" });
    return;
  }

  // Reset investments for all teams
  const teamsSnap = await getDocs(collection(db, "games", gameId, "teams"));
  const batch = writeBatch(db);

  teamsSnap.forEach((teamDoc) => {
    const team = teamDoc.data();
    const players = team.players.map((p) => ({
      ...p,
      invested: false,
      currentInvestment: 0,
    }));
    batch.update(teamDoc.ref, { players });
  });

  await batch.commit();

  await updateGame(gameId, {
    currentRound: nextRound,
    roundDeadline: Date.now() + 90000,
  });
}

export async function processRound(gameId) {
  const game = await getGame(gameId);
  const round = game.currentRound;
  const demand = game.demandSequence[round - 1];

  const teamsSnap = await getDocs(collection(db, "games", gameId, "teams"));
  const batch = writeBatch(db);

  teamsSnap.forEach((teamDoc) => {
    const team = teamDoc.data();
    const { processInvestments, calculateRound } = require("./gameEngine");

    const updatedPlayers = processInvestments(team.players);
    const result = calculateRound(updatedPlayers, demand);

    const rounds = { ...team.rounds };
    rounds[`round_${round}`] = {
      demand,
      ...result,
      playerStates: updatedPlayers.map((p) => ({
        name: p.name,
        role: p.role,
        level: p.level,
        capital: p.capital,
        invested: p.currentInvestment,
      })),
    };

    batch.update(teamDoc.ref, {
      players: updatedPlayers.map((p) => ({
        ...p,
        invested: false,
        currentInvestment: 0,
      })),
      rounds,
      totalScore: (team.totalScore || 0) + result.roundScore,
    });
  });

  await batch.commit();
}

// ─── HELPERS ────────────────────────────────────────────────

function generateDemandSequence(count) {
  const demands = [];
  for (let i = 0; i < count; i++) {
    demands.push(Math.floor(40 + Math.random() * 60)); // 40-99
  }
  return demands;
}

export {
  db,
  doc,
  collection,
  onSnapshot,
  getDocs,
  ROLES,
};
console.log("Firebase Project ID:", process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID);
