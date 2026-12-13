import Phaser from "phaser";
import { createLevel, TOTAL_CAMPAIGN_LEVELS } from "../gameLogic/levels.js";
import { calculateAccuracy } from "../gameLogic/scoring.js";
import {
    backendApi,
    getStoredUsername,
    saveLocalBestScore,
    saveLocalProgress
} from "../api/backendApi.js";
import { soundEngine } from "../audio/soundEngine.js";
import {
    PALETTE,
    FONT_FAMILY,
    ensureGlowTexture,
    drawBackdropGrid,
    createRoundedPanel,
    createButton,
    getTraitInfo
} from "../ui/theme.js";
import { preloadGameAssets } from "../ui/assets.js";
import { GAME_WIDTH, GAME_HEIGHT, resetRunRegistry } from "../main.js";

export default class ResultScene extends Phaser.Scene {
    constructor() {
        super("ResultScene");
    }

    preload() {
        preloadGameAssets(this);
    }

    create() {
        ensureGlowTexture(this);
        if (this.textures.exists("menu-bg")) {
            this.add.image(GAME_WIDTH / 2, GAME_HEIGHT / 2, "menu-bg").setDisplaySize(GAME_WIDTH, GAME_HEIGHT).setAlpha(0.28).setDepth(-25);
        } else {
            drawBackdropGrid(this, GAME_WIDTH, GAME_HEIGHT);
        }
        this.cameras.main.fadeIn(260, 6, 13, 28);

        const state = this.registry.get("levelState");
        if (!state) {
            this.scene.start("MenuScene");
            return;
        }

        const won = state.status === "won";
        if (won) {
            soundEngine.playLevelWin();
            this.add.particles(0, 0, "glow-dot", {
                x: { min: 140, max: GAME_WIDTH - 140 },
                y: -10,
                speedY: { min: 70, max: 170 },
                speedX: { min: -40, max: 40 },
                scale: { start: 0.48, end: 0 },
                tint: [PALETTE.emerald, PALETTE.amber, PALETTE.cyan],
                lifespan: 3400,
                frequency: 90,
                blendMode: "ADD"
            });
        } else {
            soundEngine.playGameOver();
        }

        const cardBorder = won ? PALETTE.emerald : PALETTE.crimson;
        createRoundedPanel(this, GAME_WIDTH / 2, GAME_HEIGHT / 2, 740, 520, {
            fill: 0x0c1629,
            stroke: cardBorder,
            strokeWidth: 2,
            radius: 20
        });

        const badgeText = won
            ? state.level >= TOTAL_CAMPAIGN_LEVELS
                ? "CAMPAIGN VICTORY!"
                : `LEVEL ${state.level} CLEARED`
            : "MISSION FAILED";

        this.add
            .text(GAME_WIDTH / 2, 150, badgeText, {
                fontFamily: FONT_FAMILY,
                fontSize: "14px",
                fontStyle: "bold",
                letterSpacing: 3,
                color: won ? PALETTE.textGreen : PALETTE.textRed
            })
            .setOrigin(0.5);

        this.add
            .text(
                GAME_WIDTH / 2,
                196,
                won ? state.config.label : "The Town Fell Silent",
                {
                    fontFamily: FONT_FAMILY,
                    fontSize: "36px",
                    fontStyle: "bold",
                    color: "#f8fafc"
                }
            )
            .setOrigin(0.5);

        this.add
            .text(GAME_WIDTH / 2, 246, state.endReason || "", {
                fontFamily: FONT_FAMILY,
                fontSize: "16px",
                color: "#cbd5e1",
                wordWrap: { width: 640 },
                align: "center"
            })
            .setOrigin(0.5);

        // Reveal final hidden or banished traitor
        const hiddenVillain = state.villainId
            ? state.villagers.find(v => v.id === state.villainId)
            : null;
        const shownVillain = hiddenVillain || (won ? state.banishedVillain : null);
        if (won) {
            if (this.textures.exists("hero-sender")) {
                this.add.image(155, 410, "hero-sender").setDisplaySize(160, 160);
            }
            if (this.textures.exists("girl-receiver")) {
                this.add.image(GAME_WIDTH - 155, 410, "girl-receiver").setDisplaySize(160, 160);
            }
            if (this.textures.exists("icon-trophy")) {
                const trophy = this.add.image(GAME_WIDTH / 2, 102, "icon-trophy").setDisplaySize(64, 64);
                this.tweens.add({ targets: trophy, y: 96, duration: 1400, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
            }
        }

        if (shownVillain) {
            const info = getTraitInfo(shownVillain.trait);
            const isBanishedWin = !hiddenVillain && won && Boolean(state.banishedVillain);
            const skippedWin = Boolean(hiddenVillain) && won && state.routeMode === "n_minus_1";
            const dodgedWin = Boolean(hiddenVillain) && won && state.routeMode === "min_hops_exit";
            const emeraldBanner = skippedWin || isBanishedWin || dodgedWin;
            createRoundedPanel(this, GAME_WIDTH / 2, 306, 560, 48, {
                fill: emeraldBanner ? 0x06291e : 0x260f16,
                stroke: emeraldBanner ? PALETTE.emerald : PALETTE.crimson,
                strokeWidth: 1.2,
                radius: 10
            });
            if (this.textures.exists("villain-revealed")) {
                this.add.image(GAME_WIDTH / 2 - 235, 306, "villain-revealed").setDisplaySize(44, 44);
            }
            this.add
                .text(
                    GAME_WIDTH / 2 + 12,
                    306,
                    skippedWin
                        ? `Skipped Villain Revealed: ${shownVillain.name} (${info.label})`
                        : dodgedWin
                          ? `Dodged Traitor: ${shownVillain.name} (${info.label})`
                          : isBanishedWin
                            ? `Banished Traitor: ${shownVillain.name} (${info.label})`
                            : `Active Traitor: ${shownVillain.name} (${info.label})`,
                    {
                        fontFamily: FONT_FAMILY,
                        fontSize: "15px",
                        fontStyle: "bold",
                        color: emeraldBanner ? PALETTE.textGreen : PALETTE.textRed
                    }
                )
                .setOrigin(0.5);
        }

        // Animated score tally + stats grid
        const accuracy = calculateAccuracy({
            villainsCaught: state.villainsCaught,
            innocentsEliminated: state.innocentsEliminated
        });

        const statBoxes = [
            { label: "Total Score", value: state.score, animateScore: true, color: PALETTE.textGold },
            { label: "Clean Messages", value: `${state.cleanDeliveries}/${state.targetCleanDeliveries}`, color: PALETTE.textGreen },
            { label: "Traitors Caught", value: `${state.villainsCaught}`, color: PALETTE.textCyan },
            { label: "Accuracy", value: `${accuracy}%`, color: "#f8fafc" }
        ];

        statBoxes.forEach((box, idx) => {
            const bx = 385 + idx * 170;
            const by = 404;
            createRoundedPanel(this, bx, by, 152, 86, {
                fill: 0x091120,
                stroke: 0x334155,
                strokeWidth: 1,
                radius: 12
            });

            this.add
                .text(bx, by - 20, box.label.toUpperCase(), {
                    fontFamily: FONT_FAMILY,
                    fontSize: "11px",
                    fontStyle: "bold",
                    color: PALETTE.textMuted
                })
                .setOrigin(0.5);

            const valText = this.add
                .text(bx, by + 12, box.animateScore ? "0" : String(box.value), {
                    fontFamily: FONT_FAMILY,
                    fontSize: "24px",
                    fontStyle: "bold",
                    color: box.color
                })
                .setOrigin(0.5);

            if (box.animateScore && state.score > 0) {
                const counter = { val: 0 };
                this.tweens.add({
                    targets: counter,
                    val: state.score,
                    duration: 750,
                    ease: "Cubic.easeOut",
                    onUpdate: () => valText.setText(String(Math.round(counter.val)))
                });
            }
        });

        const saveStatus = this.add
            .text(GAME_WIDTH / 2, 580, "Saving score...", {
                fontFamily: FONT_FAMILY,
                fontSize: "13px",
                color: PALETTE.textMuted
            })
            .setOrigin(0.5);

        const username = this.registry.get("username") || getStoredUsername();
        const nextCheckpoint = won
            ? {
                  resumeLevel: state.level + 1,
                  resumeScore: state.score,
                  resumeRouteMode: state.routeMode
              }
            : {
                  resumeLevel: state.level,
                  resumeScore: Math.max(0, state.score - state.levelScore),
                  resumeRouteMode: state.routeMode
              };
        saveLocalProgress(username, nextCheckpoint);

        saveLocalBestScore(state.score);
        if (!state._scoreSaved) {
            state._scoreSaved = true;
            backendApi
                .submitScore({
                    username,
                    routeMode: state.routeMode,
                    levelReached: state.level,
                    score: state.score,
                    levelScore: state.levelScore,
                    villainsCaught: state.villainsCaught,
                    innocentsEliminated: state.innocentsEliminated,
                    cleanDeliveries: state.cleanDeliveries,
                    won,
                    endReason: state.endReason || ""
                })
                .then(res => {
                    if (!this.scene.isActive() || !saveStatus?.scene) return;
                    const label = res.mongoConnected
                        ? `Saved to MongoDB Leaderboard (${username}) ✓`
                        : `Saved to Server Leaderboard (${username}) ✓`;
                    saveStatus.setText(label).setColor(PALETTE.textGreen);
                })
                .catch(() => {
                    if (!this.scene.isActive() || !saveStatus?.scene) return;
                    saveStatus
                        .setText("Saved locally (start backend server to sync Leaderboard)")
                        .setColor(PALETTE.textMuted);
                });
        } else {
            saveStatus.setText("Score already recorded ✓").setColor(PALETTE.textGreen);
        }

        // Action buttons
        if (won) {
            createButton(
                this,
                GAME_WIDTH / 2 - 140,
                522,
                250,
                50,
                `Next: Level ${state.level + 1}`,
                {
                    fill: 0x059669,
                    hoverFill: 0x10b981,
                    stroke: PALETTE.emerald,
                    fontSize: "17px",
                    onClick: () => {
                        const next = createLevel(state.level + 1, {
                            startingScore: state.score,
                            routeMode: state.routeMode
                        });
                        this.registry.set("level", state.level + 1);
                        this.registry.set("levelState", next);
                        this.scene.start("VillageScene");
                    }
                }
            );

            createButton(this, GAME_WIDTH / 2 + 140, 522, 220, 50, "Main Menu", {
                fill: 0x17253d,
                hoverFill: 0x1e3252,
                stroke: PALETTE.borderSoft,
                fontSize: "16px",
                onClick: () => this.scene.start("MenuScene")
            });
        } else {
            createButton(this, GAME_WIDTH / 2 - 140, 522, 240, 50, "Retry Level", {
                fill: 0x0284c7,
                hoverFill: 0x0ea5e9,
                stroke: PALETTE.cyan,
                fontSize: "16px",
                onClick: () => {
                    const retry = createLevel(state.level, {
                        startingScore: Math.max(0, state.score - state.levelScore),
                        routeMode: state.routeMode
                    });
                    this.registry.set("levelState", retry);
                    this.scene.start("VillageScene");
                }
            });

            createButton(this, GAME_WIDTH / 2 + 140, 522, 220, 50, "Restart Campaign", {
                fill: 0x17253d,
                hoverFill: 0x1e3252,
                stroke: PALETTE.borderSoft,
                fontSize: "16px",
                onClick: () => {
                    resetRunRegistry(this.registry);
                    const routeMode = this.registry.get("routeModePref") || "min_hops_exit";
                    const resetCheckpoint = { resumeLevel: 1, resumeScore: 0, resumeRouteMode: routeMode };
                    saveLocalProgress(username, resetCheckpoint);
                    backendApi.saveProgress({ username, ...resetCheckpoint }).catch(() => {});
                    const fresh = createLevel(1, { routeMode });
                    this.registry.set("levelState", fresh);
                    this.scene.start("VillageScene");
                }
            });
        }
    }
}
