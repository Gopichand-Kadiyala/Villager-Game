import Phaser from "phaser";
import { createLevel } from "../gameLogic/levels.js";
import {
    backendApi,
    getLocalProgress,
    getStoredUsername,
    saveLocalProgress,
    setStoredUsername
} from "../api/backendApi.js";
import { soundEngine } from "../audio/soundEngine.js";
import {
    PALETTE,
    FONT_FAMILY,
    ensureGlowTexture,
    drawBackdropGrid,
    createRoundedPanel,
    createButton
} from "../ui/theme.js";
import { preloadGameAssets } from "../ui/assets.js";
import { GAME_WIDTH, GAME_HEIGHT, resetRunRegistry } from "../main.js";

export default class MenuScene extends Phaser.Scene {
    constructor() {
        super("MenuScene");
        this.rulesOverlay = null;
        this.leaderboardOverlay = null;
        this.namePromptEl = null;
        this.startBtn = null;
        this.resetProgressBtn = null;
        this.resumeProgress = { resumeLevel: 1, resumeScore: 0, resumeRouteMode: "min_hops_exit" };
    }

    preload() {
        preloadGameAssets(this);
    }

    create() {
        ensureGlowTexture(this);
        if (this.textures.exists("menu-bg")) {
            this.add.image(GAME_WIDTH / 2, GAME_HEIGHT / 2, "menu-bg").setDisplaySize(GAME_WIDTH, GAME_HEIGHT).setDepth(-25);
            this.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x060d1c, 0.42).setDepth(-20);
        } else {
            drawBackdropGrid(this, GAME_WIDTH, GAME_HEIGHT);
        }

        this.cameras.main.fadeIn(350, 6, 13, 28);

        this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
            this._cleanupNamePrompt();
        });

        // Ambient floating lantern sparks
        this.add.particles(0, 0, "glow-dot", {
            x: { min: 40, max: GAME_WIDTH - 40 },
            y: { min: 40, max: GAME_HEIGHT - 40 },
            scale: { start: 0.25, end: 0 },
            alpha: { start: 0.55, end: 0 },
            tint: [PALETTE.cyan, PALETTE.amber, PALETTE.emerald],
            speedY: { min: -28, max: -8 },
            speedX: { min: -10, max: 10 },
            lifespan: 3400,
            frequency: 190,
            blendMode: "ADD"
        });

        // Expanding ripple rings behind the title emblem
        const emblemX = GAME_WIDTH / 2;
        const emblemY = 195;

        this.time.addEvent({
            delay: 950,
            loop: true,
            callback: () => this._spawnMenuRipple(emblemX, emblemY)
        });
        this._spawnMenuRipple(emblemX, emblemY);

        // Title emblem
        this.add
            .text(emblemX, 118, "SOCIAL NETWORK DEDUCTION", {
                fontFamily: FONT_FAMILY,
                fontSize: "13px",
                fontStyle: "bold",
                letterSpacing: 4,
                color: PALETTE.textCyan
            })
            .setOrigin(0.5);

        const titleText = this.add
            .text(emblemX, 178, "RIPPLE FACTOR", {
                fontFamily: FONT_FAMILY,
                fontSize: "64px",
                fontStyle: "bold",
                color: "#f8fafc",
                stroke: "#0c4a6e",
                strokeThickness: 6
            })
            .setOrigin(0.5);

        this.tweens.add({
            targets: titleText,
            y: 184,
            duration: 2100,
            yoyo: true,
            repeat: -1,
            ease: "Sine.easeInOut"
        });

        this.add
            .text(
                emblemX,
                245,
                "Every villager wears a visible trait. Only one traitor secretly twists your words.",
                {
                    fontFamily: FONT_FAMILY,
                    fontSize: "19px",
                    color: "#cbd5e1"
                }
            )
            .setOrigin(0.5);

        // Visual mini-example card flanked by Boy (Sender) and Girl (Receiver)
        createRoundedPanel(this, emblemX, 330, 740, 88, {
            fill: PALETTE.bgPanel,
            alpha: 0.92,
            stroke: PALETTE.cyan,
            strokeWidth: 1.4,
            radius: 14
        });

        if (this.textures.exists("hero-sender")) {
            const hero = this.add.image(emblemX - 430, 326, "hero-sender").setDisplaySize(108, 108);
            this.tweens.add({ targets: hero, y: 332, duration: 1800, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
        }
        if (this.textures.exists("girl-receiver")) {
            const girl = this.add.image(emblemX + 430, 326, "girl-receiver").setDisplaySize(108, 108);
            this.tweens.add({ targets: girl, y: 332, duration: 1800, delay: 400, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
        }

        this.add
            .text(emblemX - 210, 316, "SENT", {
                fontFamily: FONT_FAMILY,
                fontSize: "11px",
                fontStyle: "bold",
                color: PALETTE.textCyan
            })
            .setOrigin(0.5);
        this.add
            .text(emblemX - 210, 342, '"Free bread at noon"', {
                fontFamily: FONT_FAMILY,
                fontSize: "17px",
                fontStyle: "bold",
                color: "#f8fafc"
            })
            .setOrigin(0.5);

        this.add
            .text(emblemX, 330, "──  Forgetful Traitor  ──▶", {
                fontFamily: FONT_FAMILY,
                fontSize: "14px",
                fontStyle: "bold",
                color: PALETTE.textGold
            })
            .setOrigin(0.5);

        this.add
            .text(emblemX + 220, 316, "ARRIVED CLUE", {
                fontFamily: FONT_FAMILY,
                fontSize: "11px",
                fontStyle: "bold",
                color: PALETTE.textRed
            })
            .setOrigin(0.5);
        this.add
            .text(emblemX + 220, 342, '"Free bread at"', {
                fontFamily: FONT_FAMILY,
                fontSize: "17px",
                fontStyle: "bold",
                color: PALETTE.textRed
            })
            .setOrigin(0.5);

        const activeUser = this.registry.get("username") || getStoredUsername();
        this.registry.set("username", activeUser);
        this.resumeProgress = getLocalProgress(activeUser);

        // Main menu buttons
        this.startBtn = createButton(this, emblemX, 428, 300, 54, "Start Campaign", {
            fill: 0x0284c7,
            hoverFill: 0x0ea5e9,
            stroke: PALETTE.cyanBright,
            fontSize: "20px",
            onClick: () => this._startCampaign(false)
        });

        this.resetProgressBtn = createButton(
            this,
            emblemX + 225,
            428,
            120,
            46,
            "New Lv.1",
            {
                fill: 0x17253d,
                hoverFill: 0x334155,
                stroke: PALETTE.borderSoft,
                fontSize: "14px",
                onClick: () => this._resetSavedProgressAndStart()
            }
        );
        this._syncResumeButton();

        const currentMode = this.registry.get("routeModePref") || "min_hops_exit";
        const modeDescText = this.add
            .text(
                emblemX,
                554,
                currentMode === "min_hops_exit"
                    ? "Branching Campaign: 2–3 choices per villager, Safe ✓ tracking & 1–4 traitors!"
                    : "Classic N−1 Challenge: Cover N−1 villagers & skip 1 suspect (1 clean send)",
                {
                    fontFamily: FONT_FAMILY,
                    fontSize: "13px",
                    color: PALETTE.textGold
                }
            )
            .setOrigin(0.5);

        const modeBtn = createButton(
            this,
            emblemX,
            504,
            300,
            40,
            currentMode === "min_hops_exit"
                ? "Mode: Branching Deduction ★"
                : "Mode: Classic N−1 Challenge",
            {
                fill: currentMode === "min_hops_exit" ? 0x0f766e : 0x17253d,
                hoverFill: currentMode === "min_hops_exit" ? 0x0d9488 : 0x1e3252,
                stroke: currentMode === "min_hops_exit" ? PALETTE.emerald : PALETTE.cyan,
                fontSize: "14px",
                onClick: () => {
                    const prev = this.registry.get("routeModePref") || "min_hops_exit";
                    const next = prev === "min_hops_exit" ? "n_minus_1" : "min_hops_exit";
                    this.registry.set("routeModePref", next);
                    modeBtn.setLabel(
                        next === "min_hops_exit"
                            ? "Mode: Branching Deduction ★"
                            : "Mode: Classic N−1 Challenge"
                    );
                    modeBtn.setColors({
                        fill: next === "min_hops_exit" ? 0x0f766e : 0x17253d,
                        hoverFill: next === "min_hops_exit" ? 0x0d9488 : 0x1e3252,
                        stroke: next === "min_hops_exit" ? PALETTE.emerald : PALETTE.cyan
                    });
                    modeDescText.setText(
                        next === "min_hops_exit"
                            ? "Branching Campaign: 2–3 choices per villager, Safe ✓ tracking & 1–4 traitors!"
                            : "Classic N−1 Challenge: Cover N−1 villagers & skip 1 suspect (1 clean send)"
                    );
                }
            }
        );

        this.playerBtn = createButton(
            this,
            GAME_WIDTH - 150,
            40,
            250,
            36,
            `Player: ${activeUser}`,
            {
                fill: 0x13223b,
                hoverFill: 0x1e3252,
                stroke: PALETTE.cyan,
                fontSize: "13px",
                onClick: () => this._openNamePrompt()
            }
        );

        this.dbBadge = this.add
            .text(30, 40, "Checking server...", {
                fontFamily: FONT_FAMILY,
                fontSize: "12px",
                color: PALETTE.textMuted
            })
            .setOrigin(0, 0.5);

        this._syncBackendSession(activeUser);

        createButton(this, emblemX - 210, 604, 190, 42, "How to Play", {
            fill: 0x17253d,
            hoverFill: 0x1e3252,
            stroke: PALETTE.borderSoft,
            fontSize: "15px",
            onClick: () => this._openRulesOverlay()
        });

        createButton(this, emblemX, 604, 190, 42, "Leaderboard", {
            fill: 0x17253d,
            hoverFill: 0x1e3252,
            stroke: PALETTE.amber,
            fontSize: "15px",
            onClick: () => this._openLeaderboardOverlay()
        });

        const muted = Boolean(this.registry.get("muted"));
        const muteBtn = createButton(
            this,
            emblemX + 210,
            604,
            190,
            42,
            muted ? "Sound: OFF" : "Sound: ON",
            {
                fill: 0x17253d,
                hoverFill: 0x1e3252,
                stroke: PALETTE.borderSoft,
                fontSize: "15px",
                onClick: () => {
                    const nextMuted = !soundEngine.isMuted();
                    soundEngine.setMuted(nextMuted);
                    this.registry.set("muted", nextMuted);
                    muteBtn.setLabel(nextMuted ? "Sound: OFF" : "Sound: ON");
                    if (!nextMuted) soundEngine.playClick();
                }
            }
        );

        this.add
            .text(emblemX, 666, "10 Levels • 6 to 24 Villagers • 35 Unique Traits", {
                fontFamily: FONT_FAMILY,
                fontSize: "14px",
                color: PALETTE.textMuted
            })
            .setOrigin(0.5);
    }

    _spawnMenuRipple(x, y) {
        if (!this.scene.isActive()) return;
        const ring = this.add.circle(x, y, 42, PALETTE.cyan, 0).setStrokeStyle(2, PALETTE.cyan, 0.36);
        ring.setDepth(-5);
        this.tweens.add({
            targets: ring,
            scale: 7.2,
            alpha: 0,
            duration: 3200,
            ease: "Cubic.easeOut",
            onComplete: () => ring.destroy()
        });
    }

    _syncBackendSession(username) {
        backendApi
            .getHealth()
            .then(health => {
                if (!this.scene.isActive() || !this.dbBadge?.scene) return;
                if (health.mongoConnected) {
                    this.dbBadge.setText("● MongoDB Connected").setColor(PALETTE.textGreen);
                } else {
                    this.dbBadge.setText("● Server Online (Local DB)").setColor(PALETTE.textGold);
                }
                return backendApi.ensureSession(username);
            })
            .then(res => {
                if (!res?.player || !this.scene.isActive()) return;
                const local = getLocalProgress(username);
                const srvLevel = Math.max(1, Number(res.player.resumeLevel) || 1);
                const srvScore = Math.max(0, Number(res.player.resumeScore) || 0);

                // Prefer server saved checkpoint when server has recorded progress or leads local
                if (srvLevel > 1 || (res.player.gamesPlayed || 0) > 0 || local.resumeLevel <= 1) {
                    this.resumeProgress = {
                        resumeLevel: srvLevel,
                        resumeScore: srvScore,
                        resumeRouteMode: res.player.resumeRouteMode || local.resumeRouteMode
                    };
                    saveLocalProgress(username, this.resumeProgress);
                } else {
                    this.resumeProgress = local;
                    backendApi
                        .saveProgress({ username, ...local })
                        .catch(() => {});
                }
                this._syncResumeButton();
            })
            .catch(() => {
                if (!this.scene.isActive() || !this.dbBadge?.scene) return;
                this.dbBadge.setText("● Offline Mode (Local Best)").setColor(PALETTE.textMuted);
            });
    }

    _syncResumeButton() {
        if (!this.startBtn) return;
        const lv = Math.max(1, this.resumeProgress?.resumeLevel || 1);
        if (lv > 1) {
            this.startBtn.setLabel(`Continue: Level ${lv}`);
            if (this.resetProgressBtn) this.resetProgressBtn.setVisible(true);
        } else {
            this.startBtn.setLabel("Start Campaign");
            if (this.resetProgressBtn) this.resetProgressBtn.setVisible(false);
        }
    }

    _resetSavedProgressAndStart() {
        const username = this.registry.get("username") || getStoredUsername();
        const routeMode = this.registry.get("routeModePref") || "min_hops_exit";
        const fresh = { resumeLevel: 1, resumeScore: 0, resumeRouteMode: routeMode };
        this.resumeProgress = fresh;
        saveLocalProgress(username, fresh);
        backendApi.saveProgress({ username, ...fresh }).catch(() => {});
        this._startCampaign(true);
    }

    _startCampaign(forceLevelOne = false) {
        resetRunRegistry(this.registry);
        const routeMode = this.registry.get("routeModePref") || "min_hops_exit";
        const startLv = forceLevelOne ? 1 : Math.max(1, this.resumeProgress?.resumeLevel || 1);
        const startScore = forceLevelOne ? 0 : Math.max(0, this.resumeProgress?.resumeScore || 0);
        const levelState = createLevel(startLv, {
            routeMode,
            startingScore: startScore
        });
        this.registry.set("level", startLv);
        this.registry.set("levelState", levelState);

        this.cameras.main.fadeOut(240, 6, 13, 28);
        this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
            this.scene.start("VillageScene");
        });
    }

    _openRulesOverlay() {
        if (this.rulesOverlay) return;

        const container = this.add.container(0, 0).setDepth(50);
        const backdrop = this.add
            .rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x020617, 0.84)
            .setInteractive();

        const panel = createRoundedPanel(this, GAME_WIDTH / 2, GAME_HEIGHT / 2, 760, 490, {
            fill: 0x0c1629,
            stroke: PALETTE.cyan,
            strokeWidth: 2,
            radius: 18
        });

        const title = this.add
            .text(GAME_WIDTH / 2, 152, "How to Play Ripple Factor", {
                fontFamily: FONT_FAMILY,
                fontSize: "28px",
                fontStyle: "bold",
                color: "#f8fafc"
            })
            .setOrigin(0.5);

        const steps = [
            "1. Every villager shows a trait, but ONLY the hidden Traitor (never Honest) mutates messages passing through them.",
            "2. Branching Deduction (Default): Each villager suggests 2–3 next hops. Guide the love letter across enough hops to any green EXIT ♥ villager to deliver safely!",
            "3. Clean sends mark everyone on that route SAFE ✓ and rotate exits. Corrupted sends open Investigation with a DIFF SPOTLIGHT—eliminate the traitor (+1 Send, healed links)!",
            "4. Later levels bring deeper branches and 2–4 traitors one after another. Want a pure single-chain puzzle? Toggle Classic N−1 Challenge on the Menu."
        ];

        const stepTexts = steps.map((line, i) =>
            this.add
                .text(300, 215 + i * 74, line, {
                    fontFamily: FONT_FAMILY,
                    fontSize: "15px",
                    color: "#e2e8f0",
                    wordWrap: { width: 680 },
                    lineSpacing: 5
                })
                .setOrigin(0, 0.5)
        );

        const closeBtn = createButton(this, GAME_WIDTH / 2, 540, 180, 44, "Got It", {
            fill: 0x0284c7,
            hoverFill: 0x0ea5e9,
            onClick: () => {
                container.destroy();
                this.rulesOverlay = null;
            }
        });

        container.add([backdrop, panel, title, ...stepTexts, closeBtn]);
        this.rulesOverlay = container;
    }

    _openNamePrompt() {
        if (this.namePromptEl) return;

        const current = this.registry.get("username") || getStoredUsername();
        const wrap = document.createElement("div");
        wrap.style.cssText =
            "position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(2,6,23,0.78);z-index:9999;";

        const card = document.createElement("div");
        card.style.cssText =
            "background:#0f172a;border:2px solid #38bdf8;border-radius:16px;padding:24px;width:360px;color:#f8fafc;font-family:Inter,system-ui,sans-serif;box-shadow:0 20px 50px rgba(0,0,0,0.65);";
        card.innerHTML = `
            <h3 style="margin:0 0 8px;font-size:19px;">Player Name</h3>
            <p style="margin:0 0 14px;font-size:13px;color:#94a3b8;">Saved to MongoDB leaderboard & match history.</p>
            <input id="rf-name-input" type="text" maxlength="24" value="${current.replace(/"/g, "&quot;")}"
                style="width:100%;padding:10px 12px;border-radius:10px;border:1px solid #334155;background:#020617;color:#f8fafc;font-size:15px;box-sizing:border-box;margin-bottom:14px;" />
            <div style="display:flex;gap:10px;justify-content:flex-end;">
                <button id="rf-cancel-btn" style="padding:8px 16px;border-radius:8px;border:1px solid #334155;background:#1e293b;color:#e2e8f0;cursor:pointer;">Cancel</button>
                <button id="rf-save-btn" style="padding:8px 16px;border-radius:8px;border:none;background:#0284c7;color:#f8fafc;cursor:pointer;font-weight:bold;">Save</button>
            </div>
        `;

        wrap.appendChild(card);
        document.body.appendChild(wrap);
        this.namePromptEl = wrap;

        const stopEvent = e => e.stopPropagation();
        ["pointerdown", "mousedown", "mouseup", "click", "touchstart"].forEach(evt => {
            wrap.addEventListener(evt, stopEvent);
        });
        ["keydown", "keyup", "keypress"].forEach(evt => {
            wrap.addEventListener(evt, stopEvent);
        });

        const input = card.querySelector("#rf-name-input");
        const cancelBtn = card.querySelector("#rf-cancel-btn");
        const saveBtn = card.querySelector("#rf-save-btn");

        setTimeout(() => {
            if (input) {
                input.focus();
                input.select();
            }
        }, 30);

        const commit = () => {
            const clean = String(input?.value || "").trim().slice(0, 24);
            if (clean.length >= 2) {
                setStoredUsername(clean);
                this.registry.set("username", clean);
                if (this.playerBtn) this.playerBtn.setLabel(`Player: ${clean}`);
                this.resumeProgress = getLocalProgress(clean);
                this._syncResumeButton();
                this._syncBackendSession(clean);
            }
            this._cleanupNamePrompt();
        };

        cancelBtn.onclick = () => this._cleanupNamePrompt();
        saveBtn.onclick = commit;
        input.onkeydown = e => {
            if (e.key === "Enter") commit();
            if (e.key === "Escape") this._cleanupNamePrompt();
        };
    }

    _cleanupNamePrompt() {
        if (this.namePromptEl) {
            this.namePromptEl.remove();
            this.namePromptEl = null;
        }
    }

    _openLeaderboardOverlay() {
        if (this.leaderboardOverlay) {
            this.leaderboardOverlay.destroy();
            this.leaderboardOverlay = null;
        }

        const container = this.add.container(0, 0).setDepth(55);
        const backdrop = this.add
            .rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x020617, 0.86)
            .setInteractive();

        const panel = createRoundedPanel(this, GAME_WIDTH / 2, GAME_HEIGHT / 2, 820, 520, {
            fill: 0x0c1629,
            stroke: PALETTE.amber,
            strokeWidth: 2,
            radius: 18
        });

        const title = this.add
            .text(270, 142, "Town Leaderboard", {
                fontFamily: FONT_FAMILY,
                fontSize: "26px",
                fontStyle: "bold",
                color: PALETTE.textGold
            })
            .setOrigin(0, 0.5);

        const statusTxt = this.add
            .text(GAME_WIDTH / 2, 340, "Loading leaderboard...", {
                fontFamily: FONT_FAMILY,
                fontSize: "16px",
                color: PALETTE.textMuted
            })
            .setOrigin(0.5);

        const closeBtn = createButton(this, 960, 142, 110, 36, "Close", {
            fill: 0x17253d,
            hoverFill: 0x334155,
            onClick: () => {
                container.destroy();
                this.leaderboardOverlay = null;
            }
        });

        container.add([backdrop, panel, title, statusTxt, closeBtn]);
        this.leaderboardOverlay = container;

        backendApi
            .getLeaderboard()
            .then(res => {
                if (!this.scene.isActive() || !this.leaderboardOverlay) return;
                statusTxt.destroy();

                const rows = res.leaderboard || [];
                if (rows.length === 0) {
                    const empty = this.add
                        .text(
                            GAME_WIDTH / 2,
                            340,
                            "No scores recorded yet—complete a level to claim #1!",
                            { fontFamily: FONT_FAMILY, fontSize: "16px", color: PALETTE.textMuted }
                        )
                        .setOrigin(0.5);
                    container.add(empty);
                    return;
                }

                const hdr = this.add
                    .text(280, 198, "#     Messenger                  Best Score     Max Lv     Traitors", {
                        fontFamily: FONT_FAMILY,
                        fontSize: "13px",
                        fontStyle: "bold",
                        color: PALETTE.textCyan
                    })
                    .setOrigin(0, 0.5);
                container.add(hdr);

                rows.slice(0, 9).forEach((row, idx) => {
                    const ry = 236 + idx * 34;
                    const rankTxt = this.add
                        .text(280, ry, `${idx + 1}.`, {
                            fontFamily: FONT_FAMILY,
                            fontSize: "14px",
                            fontStyle: "bold",
                            color: idx === 0 ? PALETTE.textGold : "#cbd5e1"
                        })
                        .setOrigin(0, 0.5);
                    const nameTxt = this.add
                        .text(320, ry, String(row.username), {
                            fontFamily: FONT_FAMILY,
                            fontSize: "14px",
                            fontStyle: "bold",
                            color: "#f8fafc"
                        })
                        .setOrigin(0, 0.5);
                    const scoreTxt = this.add
                        .text(560, ry, `${row.bestScore}`, {
                            fontFamily: FONT_FAMILY,
                            fontSize: "14px",
                            fontStyle: "bold",
                            color: PALETTE.textGreen
                        })
                        .setOrigin(0, 0.5);
                    const lvTxt = this.add
                        .text(690, ry, `Lv.${row.highestLevel}`, {
                            fontFamily: FONT_FAMILY,
                            fontSize: "14px",
                            color: "#e2e8f0"
                        })
                        .setOrigin(0, 0.5);
                    const trTxt = this.add
                        .text(800, ry, `${row.totalVillainsCaught}`, {
                            fontFamily: FONT_FAMILY,
                            fontSize: "14px",
                            color: PALETTE.textGold
                        })
                        .setOrigin(0, 0.5);

                    container.add([rankTxt, nameTxt, scoreTxt, lvTxt, trTxt]);
                });
            })
            .catch(() => {
                if (!this.scene.isActive() || !this.leaderboardOverlay) return;
                statusTxt.setText(
                    "Backend server offline.\nRun `npm.cmd run server` to enable leaderboard & MongoDB history."
                );
                statusTxt.setAlign("center");
            });
    }
}
