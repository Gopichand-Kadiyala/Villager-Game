import Phaser from "phaser";
import { transmitMessage } from "../gameLogic/transmission.js";
import { rotateExits } from "../gameLogic/levels.js";
import { pickMessage } from "../gameLogic/message.js";
import { calculateCleanDeliveryScore, calculateLevelClearBonus } from "../gameLogic/scoring.js";
import { soundEngine } from "../audio/soundEngine.js";
import {
    PALETTE,
    FONT_FAMILY,
    ensureGlowTexture,
    drawBackdropGrid,
    createRoundedPanel,
    computeVillageLayout,
    getTraitInfo
} from "../ui/theme.js";
import { preloadGameAssets, ensureLoveLetterTexture, getVillagerTextureKey } from "../ui/assets.js";
import { GAME_WIDTH, GAME_HEIGHT } from "../main.js";

const SENDER_POS = { x: 118, y: 368 };
const RECEIVER_POS = { x: 1162, y: 368 };

function computeArcControlPoint(fromPt, toPt) {
    const midX = (fromPt.x + toPt.x) * 0.5;
    const midY = (fromPt.y + toPt.y) * 0.5;
    const dist = Phaser.Math.Distance.Between(fromPt.x, fromPt.y, toPt.x, toPt.y);
    const lift = Phaser.Math.Clamp(dist * 0.24, 24, 62);
    return new Phaser.Math.Vector2(midX, midY - lift);
}

export default class TransmissionScene extends Phaser.Scene {
    constructor() {
        super("TransmissionScene");
    }

    init(data) {
        this.route = Array.isArray(data?.route) ? data.route : [];
    }

    preload() {
        preloadGameAssets(this);
    }

    create() {
        ensureGlowTexture(this);
        ensureLoveLetterTexture(this);
        if (this.textures.exists("village-bg")) {
            this.add
                .image(GAME_WIDTH / 2, GAME_HEIGHT / 2, "village-bg")
                .setDisplaySize(GAME_WIDTH, GAME_HEIGHT)
                .setDepth(-25);
        } else {
            drawBackdropGrid(this, GAME_WIDTH, GAME_HEIGHT);
        }
        this.cameras.main.fadeIn(160, 6, 13, 28);

        const state = this.registry.get("levelState");
        if (!state || this.route.length === 0) {
            this.scene.start("VillageScene");
            return;
        }

        const positions = computeVillageLayout(state.villagers, 640, 368);
        const byId = new Map(state.villagers.map(v => [v.id, v]));
        const routeSet = new Set(this.route);

        this._buildEnvironmentProps();
        this._buildHeader(state);

        // Planned path curves (soft guide) & lit traveled path graphics
        const guideGraphics = this.add.graphics().setDepth(2);
        const activeGraphics = this.add.graphics().setDepth(3);

        const waypoints = [SENDER_POS];
        for (const id of this.route) {
            const p = positions.get(id);
            if (p) waypoints.push(p);
        }
        waypoints.push(RECEIVER_POS);

        const curves = [];
        for (let i = 0; i < waypoints.length - 1; i++) {
            const p0 = new Phaser.Math.Vector2(waypoints[i].x, waypoints[i].y);
            const p2 = new Phaser.Math.Vector2(waypoints[i + 1].x, waypoints[i + 1].y);
            const p1 = computeArcControlPoint(p0, p2);
            const curve = new Phaser.Curves.QuadraticBezier(p0, p1, p2);
            curves.push(curve);

            guideGraphics.lineStyle(2.5, 0xfef3c7, 0.42);
            curve.draw(guideGraphics, 24);
        }

        // Gateways (Boy & Girl) matching VillageScene cleanly
        const senderContainer = this._buildSenderGateway();
        const { receiverContainer, receiverCircle } = this._buildReceiverGateway();

        // Villagers (clean grass shadow discs + avatars + labels; dim non-route villagers gently)
        const nodeMap = new Map();
        const n = state.villagers.length;
        const radius = n > 26 ? 17 : n > 14 ? 21 : 25;

        state.villagers.forEach((v, idx) => {
            const p = positions.get(v.id);
            if (!p) return;
            const onRoute = routeSet.has(v.id);
            const alpha = v.isEliminated ? 0.16 : onRoute ? 1 : 0.36;

            const container = this.add.container(p.x, p.y).setDepth(5).setAlpha(alpha);
            const shadow = this.add.ellipse(0, radius - 2, radius * 1.45, radius * 0.55, 0x051b0e, 0.38);
            const halo = this.add.circle(0, 0, radius + 8, PALETTE.cyanBright, onRoute ? 0.16 : 0);
            const ring = this.add
                .circle(0, 0, radius + 2, 0x000000, 0)
                .setStrokeStyle(onRoute ? 2.5 : 1.5, onRoute ? 0x38bdf8 : 0xffffff, onRoute ? 0.8 : 0.25);

            const spriteKey = v.spriteKey || getVillagerTextureKey(idx);
            const avatar = this.textures.exists(spriteKey)
                ? this.add.image(0, -1, spriteKey).setDisplaySize(radius * 2.15, radius * 2.15)
                : this.add
                      .text(0, 0, v.name.slice(0, 2).toUpperCase(), {
                          fontFamily: FONT_FAMILY,
                          fontSize: n > 26 ? "10px" : "13px",
                          fontStyle: "bold",
                          color: "#f8fafc"
                      })
                      .setOrigin(0.5);

            const nameTxt = this.add
                .text(0, radius + 14, v.name, {
                    fontFamily: FONT_FAMILY,
                    fontSize: n > 26 ? "10px" : "12px",
                    fontStyle: "bold",
                    color: "#f8fafc",
                    backgroundColor: "#07101d",
                    padding: { x: 5, y: 1 }
                })
                .setOrigin(0.5);

            const traitTxt = this.add
                .text(0, radius + 30, getTraitInfo(v.trait).label, {
                    fontFamily: FONT_FAMILY,
                    fontSize: n > 26 ? "9px" : "11px",
                    color: PALETTE.textGold,
                    backgroundColor: "#0f172a",
                    padding: { x: 5, y: 1 }
                })
                .setOrigin(0.5);

            container.add([shadow, halo, ring, avatar, nameTxt, traitTxt]);
            nodeMap.set(v.id, { container, halo, ring, pos: p });
        });

        // Compute outcome now (kept hidden until arrival at Receiver!)
        const tx = transmitMessage(
            state.villagers,
            this.route,
            state.currentMessage,
            state.villainId,
            state
        );

        // Animated sealed love letter + soft golden-sky trail
        const letterGlow = this.add
            .circle(SENDER_POS.x, SENDER_POS.y, 24, PALETTE.amber, 0.32)
            .setDepth(9);
        const letterSprite = this.textures.exists("love-letter")
            ? this.add.image(SENDER_POS.x, SENDER_POS.y, "love-letter").setDisplaySize(38, 30).setDepth(10)
            : this.add.circle(SENDER_POS.x, SENDER_POS.y, 10, PALETTE.amber, 1).setDepth(10);

        const trail = this.add
            .particles(0, 0, "glow-dot", {
                speed: { min: 6, max: 22 },
                scale: { start: 0.42, end: 0 },
                alpha: { start: 0.85, end: 0 },
                tint: [0xfde68a, 0x38bdf8, 0xfda4af],
                lifespan: 420,
                frequency: 24,
                blendMode: "ADD"
            })
            .setDepth(8);
        trail.startFollow(letterSprite);

        // Sender toss animation
        this._bounceContainer(senderContainer, 1.12);
        this._spawnRipple(SENDER_POS.x, SENDER_POS.y, PALETTE.cyanBright);

        const totalHops = curves.length;
        const hopDuration = Phaser.Math.Clamp(
            Math.round(2400 / Math.max(1, totalHops)),
            135,
            390
        );

        let stepIdx = 0;
        const stepForward = () => {
            if (stepIdx >= curves.length) {
                trail.stop();
                letterSprite.destroy();
                letterGlow.destroy();
                this._handleArrival(state, tx, byId, receiverContainer, receiverCircle);
                return;
            }

            const curve = curves[stepIdx];
            const isVillagerHop = stepIdx < this.route.length;
            const hopNumber = stepIdx;
            const targetName = isVillagerHop
                ? byId.get(this.route[hopNumber])?.name || "Villager"
                : "Receiver (Girl)";
            const fromName =
                stepIdx === 0
                    ? "Sender (Boy)"
                    : byId.get(this.route[stepIdx - 1])?.name || "Villager";

            this.hopProgressText.setText(
                isVillagerHop
                    ? `Passing from ${fromName} → ${targetName} (${hopNumber + 1}/${this.route.length})`
                    : `${fromName} → Delivering letter to Receiver (Girl)...`
            );

            stepIdx += 1;

            const tweenState = { t: 0 };
            const pt = new Phaser.Math.Vector2();
            const tan = new Phaser.Math.Vector2();

            this.tweens.add({
                targets: tweenState,
                t: 1,
                duration: hopDuration,
                ease: "Sine.easeInOut",
                onUpdate: () => {
                    curve.getPoint(tweenState.t, pt);
                    curve.getTangent(tweenState.t, tan);

                    letterSprite.setPosition(pt.x, pt.y);
                    letterGlow.setPosition(pt.x, pt.y);

                    const arcPop = Math.sin(tweenState.t * Math.PI);
                    const scale = 1 + arcPop * 0.28;
                    letterSprite.setScale(scale);
                    letterGlow.setScale(0.95 + arcPop * 0.35);
                    letterSprite.setAngle(Phaser.Math.Clamp(tan.y * 18, -14, 14));
                },
                onComplete: () => {
                    // Light up completed curved path segment
                    activeGraphics.lineStyle(3.5, PALETTE.cyanBright, 0.92);
                    curve.draw(activeGraphics, 24);

                    if (isVillagerHop) {
                        soundEngine.playHop(hopNumber);
                        const node = nodeMap.get(this.route[hopNumber]);
                        if (node) {
                            this._spawnRipple(node.pos.x, node.pos.y, PALETTE.cyanBright);
                            this._bounceContainer(node.container, 1.16);
                            node.halo.setFillStyle(PALETTE.emerald, 0.35);
                            node.ring.setStrokeStyle(3, 0x4ade80, 1);
                        }
                    }

                    stepForward();
                }
            });
        };

        stepForward();
    }

    _buildHeader(state) {
        createRoundedPanel(this, GAME_WIDTH / 2, 52, GAME_WIDTH - 48, 72, {
            fill: 0x0b1528,
            stroke: PALETTE.cyan,
            strokeWidth: 1.5,
            radius: 14
        }).setDepth(12);

        this.statusTitle = this.add
            .text(GAME_WIDTH / 2, 31, "PASSING SEALED LOVE LETTER...", {
                fontFamily: FONT_FAMILY,
                fontSize: "12px",
                fontStyle: "bold",
                letterSpacing: 2,
                color: PALETTE.textCyan
            })
            .setOrigin(0.5)
            .setDepth(13);

        this.add
            .text(GAME_WIDTH / 2, 53, `"${state.currentMessage}"`, {
                fontFamily: FONT_FAMILY,
                fontSize: "19px",
                fontStyle: "bold",
                color: "#f8fafc"
            })
            .setOrigin(0.5)
            .setDepth(13);

        this.hopProgressText = this.add
            .text(GAME_WIDTH / 2, 76, "Sender (Boy) seals the letter...", {
                fontFamily: FONT_FAMILY,
                fontSize: "12px",
                fontStyle: "bold",
                color: PALETTE.textGold
            })
            .setOrigin(0.5)
            .setDepth(13);
    }

    _buildEnvironmentProps() {
        if (this.textures.exists("prop-hut")) {
            this.add.image(82, 232, "prop-hut").setDisplaySize(134, 134).setDepth(-4);
            this.add.image(1198, 232, "prop-hut").setDisplaySize(134, 134).setFlipX(true).setDepth(-4);
        }

        if (this.textures.exists("prop-postbox")) {
            this.add.image(186, 434, "prop-postbox").setDisplaySize(68, 68).setDepth(-3);
            this.add.circle(196, 446, 18, PALETTE.amber, 0.24).setDepth(-4);
        }

        if (this.textures.exists("prop-rosebush")) {
            this.add.image(1096, 440, "prop-rosebush").setDisplaySize(72, 72).setDepth(-3);
            this.add.image(1214, 488, "prop-rosebush").setDisplaySize(64, 64).setFlipX(true).setDepth(-3);
            this.add.image(66, 472, "prop-rosebush").setDisplaySize(60, 60).setDepth(-3);
        }

        if (this.textures.exists("prop-tree")) {
            this.add.image(78, 542, "prop-tree").setDisplaySize(128, 128).setDepth(-4);
            this.add.image(1202, 542, "prop-tree").setDisplaySize(128, 128).setFlipX(true).setDepth(-4);
        }
    }

    _buildSenderGateway() {
        const container = this.add.container(SENDER_POS.x, SENDER_POS.y).setDepth(5);
        const circle = this.add.circle(0, 0, 35, 0x0c192c, 0.88).setStrokeStyle(3, PALETTE.cyan);
        const sprite = this.textures.exists("hero-sender")
            ? this.add.image(0, -2, "hero-sender").setDisplaySize(66, 66)
            : this.add
                  .text(0, 0, "SEND", {
                      fontFamily: FONT_FAMILY,
                      fontSize: "13px",
                      fontStyle: "bold",
                      color: "#e0f2fe"
                  })
                  .setOrigin(0.5);
        const label = this.add
            .text(0, 48, "Sender (Boy)", {
                fontFamily: FONT_FAMILY,
                fontSize: "13px",
                fontStyle: "bold",
                color: PALETTE.textCyan,
                backgroundColor: "#081220",
                padding: { x: 6, y: 2 }
            })
            .setOrigin(0.5);

        container.add([circle, sprite, label]);
        return container;
    }

    _buildReceiverGateway() {
        const receiverContainer = this.add.container(RECEIVER_POS.x, RECEIVER_POS.y).setDepth(5);
        const receiverCircle = this.add
            .circle(0, 0, 35, 0x08251d, 0.88)
            .setStrokeStyle(3, PALETTE.emerald);
        const sprite = this.textures.exists("girl-receiver")
            ? this.add.image(0, -2, "girl-receiver").setDisplaySize(66, 66)
            : this.add
                  .text(0, 0, "RECV", {
                      fontFamily: FONT_FAMILY,
                      fontSize: "13px",
                      fontStyle: "bold",
                      color: "#d1fae5"
                  })
                  .setOrigin(0.5);
        const label = this.add
            .text(0, 48, "Receiver (Girl)", {
                fontFamily: FONT_FAMILY,
                fontSize: "13px",
                fontStyle: "bold",
                color: PALETTE.textGreen,
                backgroundColor: "#081220",
                padding: { x: 6, y: 2 }
            })
            .setOrigin(0.5);

        receiverContainer.add([receiverCircle, sprite, label]);
        return { receiverContainer, receiverCircle };
    }

    _bounceContainer(container, peakScale = 1.15) {
        if (!container) return;
        this.tweens.add({
            targets: container,
            scale: peakScale,
            duration: 120,
            yoyo: true,
            ease: "Back.easeOut"
        });
    }

    _showReactionBubble(x, y, text, color, bgColor) {
        const bubble = this.add
            .text(x, y - 54, text, {
                fontFamily: FONT_FAMILY,
                fontSize: "14px",
                fontStyle: "bold",
                color,
                backgroundColor: bgColor,
                padding: { x: 10, y: 5 }
            })
            .setOrigin(0.5)
            .setScale(0.5)
            .setDepth(16);

        this.tweens.add({
            targets: bubble,
            scale: 1,
            y: y - 66,
            duration: 240,
            ease: "Back.easeOut"
        });
    }

    _spawnRipple(x, y, color) {
        const ring = this.add.circle(x, y, 16, color, 0).setStrokeStyle(3, color, 0.95).setDepth(7);
        this.tweens.add({
            targets: ring,
            scale: 3.1,
            alpha: 0,
            duration: 540,
            ease: "Cubic.easeOut",
            onComplete: () => ring.destroy()
        });
    }

    _handleArrival(state, tx, byId, receiverContainer, receiverCircle) {
        state.sendsLeft = Math.max(0, state.sendsLeft - 1);
        state.canAccuse = true;

        const clueEntry = {
            sendNumber: state.clueHistory.length + 1,
            route: [...this.route],
            routeNames: this.route.map(id => byId.get(id)?.name || id),
            skippedVillagerIds: [...(tx.skippedVillagerIds || [])],
            skippedNames: (tx.skippedVillagerIds || []).map(id => byId.get(id)?.name || id),
            originalMessage: tx.originalMessage,
            receivedMessage: tx.arrivedMessage,
            corrupted: tx.corrupted
        };
        state.clueHistory.unshift(clueEntry);

        const currentVillain = state.villagers.find(v => v.id === state.villainId);
        const nextMsg = pickMessage({
            previousMessage: tx.originalMessage,
            villainTrait: currentVillain?.trait || null
        });

        if (!tx.corrupted) {
            soundEngine.playCleanArrival();
            this._bounceContainer(receiverContainer, 1.2);
            this._spawnRipple(RECEIVER_POS.x, RECEIVER_POS.y, PALETTE.emerald);
            receiverCircle.setStrokeStyle(4, 0x4ade80);
            this._showReactionBubble(
                RECEIVER_POS.x - 16,
                RECEIVER_POS.y,
                "Got your letter! ♥",
                "#dcfce7",
                "#064e3b"
            );

            const burst = this.add
                .particles(RECEIVER_POS.x, RECEIVER_POS.y, "glow-dot", {
                    speed: { min: 60, max: 190 },
                    scale: { start: 0.65, end: 0 },
                    tint: [PALETTE.emerald, PALETTE.amber, 0xfda4af],
                    lifespan: 680,
                    quantity: 26,
                    emitting: false,
                    blendMode: "ADD"
                })
                .setDepth(12);
            burst.explode(26);

            const pts = calculateCleanDeliveryScore({
                level: state.level,
                sendsLeft: state.sendsLeft,
                hopCount: this.route.length
            });

            state.cleanDeliveries += 1;
            state.score += pts;
            state.levelScore += pts;
            this.registry.set(
                "totalCleanDeliveries",
                (this.registry.get("totalCleanDeliveries") || 0) + 1
            );

            this.statusTitle.setText(`CLEAN DELIVERY! +${pts} PTS`).setColor(PALETTE.textGreen);
            this.hopProgressText.setText("Delivered safely to Receiver (Girl)!").setColor("#bbf7d0");

            let skipHint = "";
            if (state.routeMode === "min_hops_exit") {
                const safeSet = new Set(state.safeVillagerIds || []);
                let newlyCleared = 0;
                for (const id of this.route) {
                    if (!safeSet.has(id)) {
                        safeSet.add(id);
                        newlyCleared += 1;
                    }
                }
                state.safeVillagerIds = [...safeSet];

                if (state.cleanDeliveries < state.targetCleanDeliveries) {
                    state.receiverAcceptsFrom = rotateExits(
                        state.villagers,
                        state.receiverAcceptsFrom,
                        state
                    );
                    skipHint =
                        newlyCleared > 0
                            ? `\n${newlyCleared} villager(s) verified SAFE ✓ — Receiver exits rotated!`
                            : "\nReceiver exits rotated for the next dispatch!";
                } else {
                    skipHint = "\nFinal love letter delivered safely!";
                }
            } else if (currentVillain && !currentVillain.isEliminated) {
                skipHint = `\nCongrats! ${currentVillain.name} was the traitor — you skipped them!`;
            } else {
                skipHint = "\nTraitor banished — the town delivered your letter safely!";
            }

            const banner = this.add
                .text(GAME_WIDTH / 2, 608, `Arrived intact: "${tx.arrivedMessage}"${skipHint}`, {
                    fontFamily: FONT_FAMILY,
                    fontSize: "20px",
                    fontStyle: "bold",
                    color: PALETTE.textGreen,
                    backgroundColor: "#052e16",
                    align: "center",
                    padding: { x: 18, y: 10 }
                })
                .setOrigin(0.5)
                .setScale(0.8)
                .setDepth(15);

            this.tweens.add({ targets: banner, scale: 1, duration: 220, ease: "Back.easeOut" });

            this.time.delayedCall(1550, () => {
                if (state.cleanDeliveries >= state.targetCleanDeliveries) {
                    const bonus = calculateLevelClearBonus({
                        level: state.level,
                        sendsLeft: state.sendsLeft,
                        livesLeft: state.lives
                    });
                    state.score += bonus;
                    state.levelScore += bonus;
                    state.status = "won";
                    if (state.routeMode === "n_minus_1") {
                        if (currentVillain && !currentVillain.isEliminated) {
                            const traitInfo = getTraitInfo(currentVillain.trait);
                            state.endReason = `Congrats! ${currentVillain.name} (${traitInfo.label}) was the traitor — you skipped them! (+${bonus} bonus)`;
                        } else if (state.banishedVillain) {
                            const traitInfo = getTraitInfo(state.banishedVillain.trait);
                            state.endReason = `Traitor ${state.banishedVillain.name} (${traitInfo.label}) banished and letter delivered safely! (+${bonus} bonus)`;
                        } else {
                            state.endReason = `Delivered safely to Receiver! (+${bonus} clear bonus)`;
                        }
                    } else if (currentVillain && !currentVillain.isEliminated) {
                        const traitInfo = getTraitInfo(currentVillain.trait);
                        state.endReason = `Delivered ${state.targetCleanDeliveries} clean messages while dodging ${currentVillain.name} (${traitInfo.label})! (+${bonus} clear bonus)`;
                    } else {
                        state.endReason = `Town cleared & all ${state.targetCleanDeliveries} clean love letters delivered! (+${bonus} clear bonus)`;
                    }
                    this.registry.set("levelState", state);
                    this.scene.start("ResultScene");
                } else if (state.sendsLeft <= 0) {
                    state.status = "lost";
                    state.endReason = `Out of sends before completing ${state.targetCleanDeliveries} clean deliveries.`;
                    this.registry.set("levelState", state);
                    this.scene.start("ResultScene");
                } else {
                    state.currentMessage = nextMsg;
                    this.registry.set("levelState", state);
                    this.scene.start("VillageScene");
                }
            });
            return;
        }

        // Corrupted arrival
        soundEngine.playCorruptedArrival();
        this.cameras.main.shake(240, 0.007);
        this._bounceContainer(receiverContainer, 1.1);
        this._spawnRipple(RECEIVER_POS.x, RECEIVER_POS.y, PALETTE.crimson);
        receiverCircle.setStrokeStyle(4, PALETTE.crimson);
        this._showReactionBubble(
            RECEIVER_POS.x - 16,
            RECEIVER_POS.y,
            "Wait... what?!",
            "#fee2e2",
            "#7f1d1d"
        );

        const burst = this.add
            .particles(RECEIVER_POS.x, RECEIVER_POS.y, "glow-dot", {
                speed: { min: 70, max: 210 },
                scale: { start: 0.7, end: 0 },
                tint: [PALETTE.crimson, PALETTE.amber],
                lifespan: 650,
                quantity: 26,
                emitting: false,
                blendMode: "ADD"
            })
            .setDepth(12);
        burst.explode(26);

        state.currentMessage = nextMsg;
        this.registry.set("levelState", state);

        this.statusTitle.setText("MESSAGE CORRUPTED!").setColor(PALETTE.textRed);
        this.hopProgressText
            .setText("A villager along this route altered the letter!")
            .setColor("#fecaca");

        const banner = this.add
            .text(GAME_WIDTH / 2, 608, `Arrived corrupted: "${tx.arrivedMessage}"`, {
                fontFamily: FONT_FAMILY,
                fontSize: "20px",
                fontStyle: "bold",
                color: PALETTE.textRed,
                backgroundColor: "#450a0a",
                padding: { x: 18, y: 10 }
            })
            .setOrigin(0.5)
            .setScale(0.8)
            .setDepth(15);

        this.tweens.add({ targets: banner, scale: 1, duration: 220, ease: "Back.easeOut" });

        this.time.delayedCall(1650, () => {
            this.scene.start("InvestigationScene", {
                fromVillage: false,
                latestClue: clueEntry
            });
        });
    }
}
