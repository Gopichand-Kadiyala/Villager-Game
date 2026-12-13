import express from "express";
import {
    getDbStatus,
    getOrCreatePlayer,
    savePlayerProgress,
    recordRunScore,
    getLeaderboard,
    getPlayerHistory
} from "../db/store.js";

const router = express.Router();

router.get("/health", (_req, res) => {
    res.json({
        ok: true,
        ...getDbStatus()
    });
});

router.post("/players/session", async (req, res) => {
    try {
        const player = await getOrCreatePlayer(req.body?.username);
        const history = await getPlayerHistory(player.username, 10);
        res.json({ player, history });
    } catch (err) {
        res.status(400).json({ error: err.message });
    }
});

router.post("/players/progress", async (req, res) => {
    try {
        const player = await savePlayerProgress(req.body);
        res.json({
            saved: true,
            ...getDbStatus(),
            player
        });
    } catch (err) {
        res.status(400).json({ error: err.message });
    }
});

router.get("/players/:username/history", async (req, res) => {
    try {
        const player = await getOrCreatePlayer(req.params.username);
        const history = await getPlayerHistory(player.username, 10);
        res.json({ player, history });
    } catch (err) {
        res.status(400).json({ error: err.message });
    }
});

router.post("/scores", async (req, res) => {
    try {
        const result = await recordRunScore(req.body);
        res.status(201).json({
            saved: true,
            ...getDbStatus(),
            ...result
        });
    } catch (err) {
        res.status(400).json({ error: err.message });
    }
});

router.get("/leaderboard", async (_req, res) => {
    try {
        const leaderboard = await getLeaderboard(10);
        res.json({
            ...getDbStatus(),
            leaderboard
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

export default router;
