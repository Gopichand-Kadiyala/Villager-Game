import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import mongoose from "mongoose";
import { Player } from "../models/Player.js";
import { GameHistory } from "../models/GameHistory.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FALLBACK_DIR = path.join(__dirname, "..", "data");
const FALLBACK_FILE = path.join(FALLBACK_DIR, "fallback-db.json");

let mongoConnected = false;

function readFallbackData() {
    try {
        if (!fs.existsSync(FALLBACK_FILE)) {
            return { players: [], history: [] };
        }
        const raw = fs.readFileSync(FALLBACK_FILE, "utf8");
        const parsed = JSON.parse(raw);
        return {
            players: Array.isArray(parsed.players) ? parsed.players : [],
            history: Array.isArray(parsed.history) ? parsed.history : []
        };
    } catch {
        return { players: [], history: [] };
    }
}

function writeFallbackData(data) {
    try {
        fs.mkdirSync(FALLBACK_DIR, { recursive: true });
        fs.writeFileSync(FALLBACK_FILE, JSON.stringify(data, null, 2), "utf8");
    } catch (err) {
        console.warn("Could not write fallback store:", err.message);
    }
}

function defaultPlayer(username) {
    return {
        username,
        bestScore: 0,
        highestLevel: 1,
        resumeLevel: 1,
        resumeScore: 0,
        resumeRouteMode: "min_hops_exit",
        gamesPlayed: 0,
        gamesWon: 0,
        totalVillainsCaught: 0,
        totalInnocentsEliminated: 0,
        totalCleanDeliveries: 0,
        lastPlayedAt: new Date().toISOString()
    };
}

export async function connectDatabase(uri) {
    if (!uri) {
        mongoConnected = false;
        return { connected: false, mode: "local-json" };
    }

    try {
        await mongoose.connect(uri, { serverSelectionTimeoutMS: 2500 });
        mongoConnected = true;
        console.log("Connected to MongoDB:", uri);
        return { connected: true, mode: "mongodb" };
    } catch (err) {
        mongoConnected = false;
        console.warn("MongoDB unavailable, using local JSON fallback store:", err.message);
        return { connected: false, mode: "local-json" };
    }
}

export function getDbStatus() {
    return {
        mongoConnected,
        mode: mongoConnected ? "mongodb" : "local-json"
    };
}

export async function getOrCreatePlayer(rawUsername) {
    const username = String(rawUsername || "").trim().slice(0, 24);
    if (username.length < 2) {
        throw new Error("Username must be at least 2 characters.");
    }

    if (mongoConnected) {
        let player = await Player.findOne({ username }).lean();
        if (!player) {
            const created = await Player.create({ username });
            player = created.toObject();
        }
        return player;
    }

    const db = readFallbackData();
    let player = db.players.find(
        p => p.username.toLowerCase() === username.toLowerCase()
    );

    if (!player) {
        player = defaultPlayer(username);
        db.players.push(player);
        writeFallbackData(db);
    }

    return player;
}

export async function savePlayerProgress(entry) {
    const username = String(entry?.username || "").trim().slice(0, 24);
    if (username.length < 2) {
        throw new Error("Username must be at least 2 characters.");
    }

    const resumeLevel = Math.max(1, Math.floor(Number(entry.resumeLevel) || 1));
    const resumeScore = Math.max(0, Math.floor(Number(entry.resumeScore) || 0));
    const resumeRouteMode =
        entry.resumeRouteMode === "n_minus_1" ? "n_minus_1" : "min_hops_exit";

    if (mongoConnected) {
        const existing = await getOrCreatePlayer(username);
        return Player.findOneAndUpdate(
            { username: existing.username },
            {
                $set: {
                    resumeLevel,
                    resumeScore,
                    resumeRouteMode,
                    lastPlayedAt: new Date()
                },
                $max: {
                    highestLevel: resumeLevel,
                    bestScore: resumeScore
                }
            },
            { new: true }
        ).lean();
    }

    const db = readFallbackData();
    let player = db.players.find(
        p => p.username.toLowerCase() === username.toLowerCase()
    );

    if (!player) {
        player = defaultPlayer(username);
        db.players.push(player);
    }

    player.resumeLevel = resumeLevel;
    player.resumeScore = resumeScore;
    player.resumeRouteMode = resumeRouteMode;
    player.highestLevel = Math.max(player.highestLevel || 1, resumeLevel);
    player.bestScore = Math.max(player.bestScore || 0, resumeScore);
    player.lastPlayedAt = new Date().toISOString();
    writeFallbackData(db);

    return player;
}

export async function recordRunScore(entry) {
    const username = String(entry?.username || "").trim().slice(0, 24);
    if (username.length < 2) {
        throw new Error("Username must be at least 2 characters.");
    }

    const routeMode = entry.routeMode === "n_minus_1" ? "n_minus_1" : "min_hops_exit";
    const levelReached = Math.max(1, Number(entry.levelReached) || 1);
    const score = Math.max(0, Number(entry.score) || 0);
    const levelScore = Math.max(0, Number(entry.levelScore) || 0);
    const villainsCaught = Math.max(0, Number(entry.villainsCaught) || 0);
    const innocentsEliminated = Math.max(0, Number(entry.innocentsEliminated) || 0);
    const cleanDeliveries = Math.max(0, Number(entry.cleanDeliveries) || 0);
    const won = Boolean(entry.won);
    const endReason = String(entry.endReason || "").slice(0, 240);

    // If won, checkpoint advances to levelReached + 1 with full score; if lost, resume at levelReached
    const nextResumeLevel = won ? levelReached + 1 : levelReached;
    const nextResumeScore = won ? score : Math.max(0, score - levelScore);
    const peakLevel = won ? Math.max(levelReached + 1, levelReached) : levelReached;

    if (mongoConnected) {
        const player = await getOrCreatePlayer(username);
        const updatedPlayer = await Player.findOneAndUpdate(
            { username: player.username },
            {
                $inc: {
                    gamesPlayed: 1,
                    gamesWon: won ? 1 : 0,
                    totalVillainsCaught: villainsCaught,
                    totalInnocentsEliminated: innocentsEliminated,
                    totalCleanDeliveries: cleanDeliveries
                },
                $max: {
                    bestScore: score,
                    highestLevel: peakLevel
                },
                $set: {
                    resumeLevel: nextResumeLevel,
                    resumeScore: nextResumeScore,
                    resumeRouteMode: routeMode,
                    lastPlayedAt: new Date()
                }
            },
            { new: true }
        ).lean();

        const history = await GameHistory.create({
            username: player.username,
            routeMode,
            levelReached,
            score,
            villainsCaught,
            innocentsEliminated,
            cleanDeliveries,
            won,
            endReason
        });

        return { player: updatedPlayer, history: history.toObject() };
    }

    const db = readFallbackData();
    let player = db.players.find(
        p => p.username.toLowerCase() === username.toLowerCase()
    );

    if (!player) {
        player = defaultPlayer(username);
        db.players.push(player);
    }

    player.gamesPlayed += 1;
    player.gamesWon += won ? 1 : 0;
    player.totalVillainsCaught += villainsCaught;
    player.totalInnocentsEliminated += innocentsEliminated;
    player.totalCleanDeliveries += cleanDeliveries;
    player.bestScore = Math.max(player.bestScore || 0, score);
    player.highestLevel = Math.max(player.highestLevel || 1, peakLevel);
    player.resumeLevel = nextResumeLevel;
    player.resumeScore = nextResumeScore;
    player.resumeRouteMode = routeMode;
    player.lastPlayedAt = new Date().toISOString();

    const historyRecord = {
        _id: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        username: player.username,
        routeMode,
        levelReached,
        score,
        villainsCaught,
        innocentsEliminated,
        cleanDeliveries,
        won,
        endReason,
        createdAt: new Date().toISOString()
    };

    db.history.unshift(historyRecord);
    db.history = db.history.slice(0, 200);
    writeFallbackData(db);

    return { player, history: historyRecord };
}

export async function getLeaderboard(limit = 10) {
    if (mongoConnected) {
        return Player.find({})
            .sort({ bestScore: -1, highestLevel: -1, gamesWon: -1 })
            .limit(limit)
            .lean();
    }

    const db = readFallbackData();
    return [...db.players]
        .sort((a, b) => (b.bestScore - a.bestScore) || (b.highestLevel - a.highestLevel))
        .slice(0, limit);
}

export async function getPlayerHistory(username, limit = 10) {
    if (mongoConnected) {
        return GameHistory.find({ username })
            .sort({ createdAt: -1 })
            .limit(limit)
            .lean();
    }

    const db = readFallbackData();
    return db.history
        .filter(h => h.username.toLowerCase() === String(username).toLowerCase())
        .slice(0, limit);
}
