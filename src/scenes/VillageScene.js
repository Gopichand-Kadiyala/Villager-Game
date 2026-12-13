import Phaser from "phaser";
import { createLevel } from "../gameLogic/levels.js";
import {
    extendRouteToExit,
    getEffectiveMinHops,
    getRequiredHopCount,
    getValidStarterIds,
    validateTransmissionRoute
} from "../gameLogic/transmission.js";
import { soundEngine } from "../audio/soundEngine.js";
import { backendApi, getStoredUsername, saveLocalProgress } from "../api/backendApi.js";
import {
    PALETTE,
    FONT_FAMILY,
    ensureGlowTexture,
    drawBackdropGrid,
    createRoundedPanel,
    createButton,
    drawArrow,
    computeVillageLayout,
    getVillagerDisplayName,
    getTraitInfo
} from "../ui/theme.js";
import { preloadGameAssets, getVillagerTextureKey } from "../ui/assets.js";
import { GAME_WIDTH, GAME_HEIGHT } from "../main.js";

const SENDER_POS = { x: 118, y: 368 };
const RECEIVER_POS = { x: 1162, y: 368 };

export default class VillageScene extends Phaser.Scene {
    constructor() {
        super("VillageScene");
        this.levelState = null;
        this.route = [];
        this.skippedIds = [];
        this.selectedVillagerId = null;
        this.hoveredVillagerId = null;
        this.invalidFlashId = null;
        this.positions = new Map();
        this.nodeViews = new Map();
        this.edgeGraphics = null;
        this.almanacOverlay = null;
    }

    preload() {
        preloadGameAssets(this);
    }

    create() {
        ensureGlowTexture(this);
        if (this.textures.exists("village-bg")) {
            this.add
                .image(GAME_WIDTH / 2, GAME_HEIGHT / 2, "village-bg")
                .setDisplaySize(GAME_WIDTH, GAME_HEIGHT)
                .setDepth(-25);
        } else {
            drawBackdropGrid(this, GAME_WIDTH, GAME_HEIGHT);
        }
        this.cameras.main.fadeIn(260, 6, 13, 28);

        let state = this.registry.get("levelState");
        if (!state) {
            state = createLevel(1);
            this.registry.set("levelState", state);
        }

        if (!state._progressSynced) {
            state._progressSynced = true;
            const username = this.registry.get("username") || getStoredUsername();
            const checkpoint = {
                resumeLevel: state.level,
                resumeScore: Math.max(0, state.score - (state.levelScore || 0)),
                resumeRouteMode: state.routeMode
            };
            saveLocalProgress(username, checkpoint);
            backendApi.saveProgress({ username, ...checkpoint }).catch(() => {});
        }

        state.villagers.forEach((v, idx) => {
            if (!v.name) {
                v.name = getVillagerDisplayName(v.id, idx);
            }
            if (!v.spriteKey) {
                v.spriteKey = getVillagerTextureKey(idx);
            }
        });

        this.levelState = state;
        this.route = [];
        this.skippedIds = [];
        this.selectedVillagerId = null;
        this.hoveredVillagerId = null;
        this.invalidFlashId = null;
        this.positions = computeVillageLayout(state.villagers, 640, 368);

        this._buildTopHud();
        this._buildDispatchBanner();

        this.edgeGraphics = this.add.graphics().setDepth(2);
        this._buildEnvironmentProps();
        this._buildGateways();
        this._buildVillagerNodes();
        this._buildBottomBar();

        if (this.input?.keyboard) {
            this.input.keyboard.on("keydown-BACKSPACE", () => this._undoLastHop());
            this.input.keyboard.on("keydown-Z", () => this._undoLastHop());
            this.input.keyboard.on("keydown-ESC", () => this._clearRoute());
            this.input.keyboard.on("keydown-ENTER", () => {
                if (this.route.length > 0) this._attemptSend();
            });
        }

        this._refreshAll();
    }

    _isExitMode() {
        return this.levelState?.routeMode === "min_hops_exit";
    }

    _buildTopHud() {
        createRoundedPanel(this, GAME_WIDTH / 2, 34, GAME_WIDTH - 24, 52, {
            fill: 0x0a1324,
            stroke: PALETTE.borderSoft,
            strokeWidth: 1.2,
            radius: 12
        });

        const st = this.levelState;
        const traitorsLeft = st.villainId
            ? Math.max(1, st.traitorsRemaining ?? 1)
            : 0;
        const modeTag = this._isExitMode() ? "Branching" : "N−1";

        this.add
            .text(28, 34, `LV ${st.level} • ${st.config.label} (${modeTag})`, {
                fontFamily: FONT_FAMILY,
                fontSize: "15px",
                fontStyle: "bold",
                color: PALETTE.textCyan
            })
            .setOrigin(0, 0.5);

        this.add
            .text(
                332,
                34,
                traitorsLeft > 0
                    ? `Traitors: ${traitorsLeft} left`
                    : "Town Safe ✓",
                {
                    fontFamily: FONT_FAMILY,
                    fontSize: "13px",
                    fontStyle: "bold",
                    color: traitorsLeft > 0 ? PALETTE.textRed : PALETTE.textGreen
                }
            )
            .setOrigin(0, 0.5);

        this.add
            .text(462, 34, `Clean: ${st.cleanDeliveries}/${st.targetCleanDeliveries}`, {
                fontFamily: FONT_FAMILY,
                fontSize: "15px",
                fontStyle: "bold",
                color: PALETTE.textGreen
            })
            .setOrigin(0, 0.5);

        for (let i = 0; i < st.targetCleanDeliveries; i++) {
            const filled = i < st.cleanDeliveries;
            this.add
                .circle(574 + i * 20, 34, 6.5, filled ? PALETTE.emerald : 0x1e293b)
                .setStrokeStyle(1.5, filled ? PALETTE.emerald : 0x475569);
        }

        this.add
            .text(648, 34, `Sends: ${st.sendsLeft}`, {
                fontFamily: FONT_FAMILY,
                fontSize: "15px",
                fontStyle: "bold",
                color: st.sendsLeft <= 1 ? PALETTE.textRed : "#f8fafc"
            })
            .setOrigin(0, 0.5);

        if (this.textures.exists("icon-heart")) {
            this.add.image(742, 34, "icon-heart").setDisplaySize(22, 22);
            this.add
                .text(760, 34, `${st.lives}/${st.maxLives}`, {
                    fontFamily: FONT_FAMILY,
                    fontSize: "15px",
                    fontStyle: "bold",
                    color: "#fb7185"
                })
                .setOrigin(0, 0.5);
        } else {
            const hearts = Array.from({ length: st.maxLives })
                .map((_, i) => (i < st.lives ? "♥" : "♡"))
                .join(" ");

            this.add
                .text(756, 34, `Lives: ${hearts}`, {
                    fontFamily: FONT_FAMILY,
                    fontSize: "16px",
                    fontStyle: "bold",
                    color: "#fb7185"
                })
                .setOrigin(0, 0.5);
        }

        if (this.textures.exists("icon-trophy")) {
            this.add.image(874, 34, "icon-trophy").setDisplaySize(22, 22);
            this.add
                .text(892, 34, `${st.score}`, {
                    fontFamily: FONT_FAMILY,
                    fontSize: "15px",
                    fontStyle: "bold",
                    color: PALETTE.textGold
                })
                .setOrigin(0, 0.5);
        } else {
            this.add
                .text(886, 34, `Score: ${st.score}`, {
                    fontFamily: FONT_FAMILY,
                    fontSize: "15px",
                    fontStyle: "bold",
                    color: PALETTE.textGold
                })
                .setOrigin(0, 0.5);
        }

        createButton(this, 1022, 34, 80, 34, "Traits", {
            fill: 0x17253d,
            hoverFill: 0x1e3252,
            stroke: PALETTE.borderSoft,
            fontSize: "13px",
            onClick: () => this._openTraitsAlmanac()
        });

        createButton(
            this,
            1114,
            34,
            92,
            34,
            `Clues (${st.clueHistory.length})`,
            {
                fill: st.canAccuse && st.clueHistory.some(c => c.corrupted) ? 0x7c2d12 : 0x17253d,
                hoverFill: 0x9a3412,
                stroke:
                    st.canAccuse && st.clueHistory.some(c => c.corrupted)
                        ? PALETTE.amber
                        : PALETTE.borderSoft,
                fontSize: "13px",
                disabled: !st.canAccuse,
                onClick: () => this.scene.start("InvestigationScene", { fromVillage: true })
            }
        );

        createButton(this, 1212, 34, 78, 34, "Menu", {
            fill: 0x17253d,
            hoverFill: 0x334155,
            stroke: PALETTE.borderSoft,
            fontSize: "13px",
            onClick: () => this.scene.start("MenuScene")
        });
    }

    _buildDispatchBanner() {
        createRoundedPanel(this, GAME_WIDTH / 2, 92, GAME_WIDTH - 24, 48, {
            fill: 0x0d1b31,
            stroke: PALETTE.cyan,
            strokeWidth: 1.2,
            radius: 12
        });

        if (this.textures.exists("icon-scroll")) {
            this.add.image(34, 92, "icon-scroll").setDisplaySize(28, 28);
        }

        this.add
            .text(56, 92, "DISPATCH:", {
                fontFamily: FONT_FAMILY,
                fontSize: "12px",
                fontStyle: "bold",
                color: PALETTE.textCyan
            })
            .setOrigin(0, 0.5);

        this.add
            .text(138, 92, `"${this.levelState.currentMessage}"`, {
                fontFamily: FONT_FAMILY,
                fontSize: "18px",
                fontStyle: "bold",
                color: "#f8fafc"
            })
            .setOrigin(0, 0.5);

        this.stepGuideText = this.add
            .text(GAME_WIDTH - 30, 92, "", {
                fontFamily: FONT_FAMILY,
                fontSize: "13px",
                fontStyle: "bold",
                color: PALETTE.textGold
            })
            .setOrigin(1, 0.5);
    }

    _buildEnvironmentProps() {
        if (this.textures.exists("prop-hut")) {
            this.add.image(82, 232, "prop-hut").setDisplaySize(134, 134).setDepth(-4);
            this.add.image(1198, 232, "prop-hut").setDisplaySize(134, 134).setFlipX(true).setDepth(-4);
        }

        if (this.textures.exists("prop-postbox")) {
            this.add.image(186, 434, "prop-postbox").setDisplaySize(68, 68).setDepth(-3);
            const lanternGlow = this.add.circle(196, 446, 18, PALETTE.amber, 0.22).setDepth(-4);
            this.tweens.add({
                targets: lanternGlow,
                alpha: 0.42,
                scale: 1.25,
                duration: 1200,
                yoyo: true,
                repeat: -1,
                ease: "Sine.easeInOut"
            });
        }

        if (this.textures.exists("prop-rosebush")) {
            this.add.image(1096, 440, "prop-rosebush").setDisplaySize(72, 72).setDepth(-3);
            this.add.image(1214, 488, "prop-rosebush").setDisplaySize(64, 64).setFlipX(true).setDepth(-3);
            this.add.image(66, 472, "prop-rosebush").setDisplaySize(60, 60).setDepth(-3);
        }

        if (this.textures.exists("prop-tree")) {
            const leftTree = this.add.image(78, 542, "prop-tree").setDisplaySize(128, 128).setDepth(-4);
            const rightTree = this.add.image(1202, 542, "prop-tree").setDisplaySize(128, 128).setFlipX(true).setDepth(-4);
            this.tweens.add({
                targets: leftTree,
                angle: { from: -1.5, to: 1.5 },
                duration: 2600,
                yoyo: true,
                repeat: -1,
                ease: "Sine.easeInOut"
            });
            this.tweens.add({
                targets: rightTree,
                angle: { from: 1.5, to: -1.5 },
                duration: 2800,
                yoyo: true,
                repeat: -1,
                ease: "Sine.easeInOut"
            });
        }
    }

    _buildGateways() {
        this.senderGlow = this.add.circle(SENDER_POS.x, SENDER_POS.y, 48, PALETTE.cyan, 0.22);
        this.add
            .circle(SENDER_POS.x, SENDER_POS.y, 35, 0x0c192c, 0.86)
            .setStrokeStyle(3, PALETTE.cyan);

        if (this.textures.exists("hero-sender")) {
            this.add
                .image(SENDER_POS.x, SENDER_POS.y - 2, "hero-sender")
                .setDisplaySize(66, 66)
                .setDepth(4);
        } else {
            this.add
                .text(SENDER_POS.x, SENDER_POS.y, "SEND", {
                    fontFamily: FONT_FAMILY,
                    fontSize: "13px",
                    fontStyle: "bold",
                    color: "#e0f2fe"
                })
                .setOrigin(0.5);
        }

        this.add
            .text(SENDER_POS.x, SENDER_POS.y + 48, "Sender (Boy)", {
                fontFamily: FONT_FAMILY,
                fontSize: "13px",
                fontStyle: "bold",
                color: PALETTE.textCyan,
                backgroundColor: "#081220",
                padding: { x: 6, y: 2 }
            })
            .setOrigin(0.5);

        this.receiverGlow = this.add.circle(RECEIVER_POS.x, RECEIVER_POS.y, 48, PALETTE.emerald, 0.22);
        this.receiverCircle = this.add
            .circle(RECEIVER_POS.x, RECEIVER_POS.y, 35, 0x08251d, 0.86)
            .setStrokeStyle(3, PALETTE.emerald)
            .setInteractive({ useHandCursor: true });

        this.receiverCircle.on("pointerdown", () => {
            this._attemptSend();
        });

        if (this.textures.exists("girl-receiver")) {
            this.add
                .image(RECEIVER_POS.x, RECEIVER_POS.y - 2, "girl-receiver")
                .setDisplaySize(66, 66)
                .setDepth(4);
        } else {
            this.add
                .text(RECEIVER_POS.x, RECEIVER_POS.y, "RECV", {
                    fontFamily: FONT_FAMILY,
                    fontSize: "13px",
                    fontStyle: "bold",
                    color: "#d1fae5"
                })
                .setOrigin(0.5);
        }

        this.add
            .text(RECEIVER_POS.x, RECEIVER_POS.y + 48, "Receiver (Girl)", {
                fontFamily: FONT_FAMILY,
                fontSize: "13px",
                fontStyle: "bold",
                color: PALETTE.textGreen,
                backgroundColor: "#081220",
                padding: { x: 6, y: 2 }
            })
            .setOrigin(0.5);

        this.tweens.add({
            targets: [this.senderGlow, this.receiverGlow],
            scale: 1.18,
            alpha: 0.34,
            duration: 1300,
            yoyo: true,
            repeat: -1,
            ease: "Sine.easeInOut"
        });
    }

    _buildVillagerNodes() {
        this.nodeViews.clear();
        const villagers = this.levelState.villagers;
        const n = villagers.length;
        const radius = n > 26 ? 17 : n > 14 ? 21 : 25;
        const playPopIntro = !this.levelState._introPlayed;
        this.levelState._introPlayed = true;

        villagers.forEach((villager, idx) => {
            const pos = this.positions.get(villager.id);
            if (!pos) return;

            const info = getTraitInfo(villager.trait);
            const container = this.add.container(pos.x, pos.y).setDepth(5);

            const shadow = this.add.ellipse(0, radius - 2, radius * 1.45, radius * 0.55, 0x051b0e, 0.38);
            const halo = this.add.circle(0, 0, radius + 9, PALETTE.cyan, 0);
            const circle = this.add
                .circle(0, 0, radius + 2, 0x000000, 0)
                .setStrokeStyle(2, 0xffffff, 0.22)
                .setInteractive({ useHandCursor: !villager.isEliminated });

            const avatar = this.textures.exists(villager.spriteKey)
                ? this.add
                      .image(0, -1, villager.spriteKey)
                      .setDisplaySize(radius * 2.15, radius * 2.15)
                : this.add
                      .text(0, 0, villager.name.slice(0, 2).toUpperCase(), {
                          fontFamily: FONT_FAMILY,
                          fontSize: n > 26 ? "10px" : "13px",
                          fontStyle: "bold",
                          color: "#f8fafc"
                      })
                      .setOrigin(0.5);

            const nameLabel = this.add
                .text(0, radius + 14, villager.name, {
                    fontFamily: FONT_FAMILY,
                    fontSize: n > 26 ? "10px" : "12px",
                    fontStyle: "bold",
                    color: "#f8fafc",
                    backgroundColor: "#07101d",
                    padding: { x: 5, y: 1 }
                })
                .setOrigin(0.5);

            // Every villager pops up their trait badge identically (zero traitor tell!)
            const targetTraitY = radius + 31;
            const traitBadge = this.add
                .text(0, playPopIntro ? 0 : targetTraitY, info.label, {
                    fontFamily: FONT_FAMILY,
                    fontSize: n > 26 ? "9px" : "11px",
                    fontStyle: "bold",
                    color: PALETTE.textGold,
                    backgroundColor: "#0f172a",
                    padding: { x: 6, y: 2 }
                })
                .setOrigin(0.5);

            if (playPopIntro && !villager.isEliminated) {
                traitBadge.setScale(0).setAlpha(0);
                this.tweens.add({
                    targets: traitBadge,
                    y: targetTraitY,
                    scale: 1,
                    alpha: 1,
                    duration: 380,
                    delay: 120 + idx * 55,
                    ease: "Back.easeOut",
                    onStart: () => {
                        if (idx < 10) soundEngine.playTraitPop(idx);
                    }
                });
            }

            const hopBadge = this.add
                .text(radius - 1, -radius + 1, "", {
                    fontFamily: FONT_FAMILY,
                    fontSize: "10px",
                    fontStyle: "bold",
                    color: "#020617",
                    backgroundColor: "#38bdf8",
                    padding: { x: 4, y: 1 }
                })
                .setOrigin(0.5)
                .setVisible(false);

            const skipBadge = this.add
                .text(0, -radius - 12, "SKIPPED", {
                    fontFamily: FONT_FAMILY,
                    fontSize: "10px",
                    fontStyle: "bold",
                    color: "#020617",
                    backgroundColor: "#fbbf24",
                    padding: { x: 5, y: 1 }
                })
                .setOrigin(0.5)
                .setVisible(false);

            const crossMark = this.add
                .text(0, 0, "✕", {
                    fontFamily: FONT_FAMILY,
                    fontSize: "20px",
                    fontStyle: "bold",
                    color: "#f87171"
                })
                .setOrigin(0.5)
                .setVisible(villager.isEliminated);

            if (!villager.isEliminated) {
                this.tweens.add({
                    targets: container,
                    y: pos.y + (idx % 2 === 0 ? -3 : 3),
                    duration: 1800 + (idx % 5) * 180,
                    yoyo: true,
                    repeat: -1,
                    ease: "Sine.easeInOut"
                });
            }

            circle.on("pointerover", () => {
                this.hoveredVillagerId = villager.id;
                this._refreshEdgesAndNodes();
                this._updateHoverInfo(villager);
                this._updateGuideText();
            });

            circle.on("pointerout", () => {
                if (this.hoveredVillagerId === villager.id) {
                    this.hoveredVillagerId = null;
                    this._refreshEdgesAndNodes();
                    this._updateHoverInfo(null);
                    this._updateGuideText();
                }
            });

            circle.on("pointerdown", () => {
                this._handleVillagerClick(villager.id);
            });

            container.add([
                shadow,
                halo,
                circle,
                avatar,
                nameLabel,
                traitBadge,
                hopBadge,
                skipBadge,
                crossMark
            ]);

            this.nodeViews.set(villager.id, {
                container,
                baseX: pos.x,
                halo,
                circle,
                hopBadge,
                skipBadge,
                crossMark
            });
        });
    }

    _buildBottomBar() {
        createRoundedPanel(this, GAME_WIDTH / 2, 668, GAME_WIDTH - 24, 78, {
            fill: 0x0a1324,
            stroke: PALETTE.borderSoft,
            strokeWidth: 1.2,
            radius: 14
        });

        this.inspectorText = this.add
            .text(28, 654, "", {
                fontFamily: FONT_FAMILY,
                fontSize: "13px",
                color: PALETTE.textMuted
            })
            .setOrigin(0, 0.5);

        this.routeText = this.add
            .text(28, 682, "", {
                fontFamily: FONT_FAMILY,
                fontSize: "14px",
                fontStyle: "bold",
                color: PALETTE.textCyan
            })
            .setOrigin(0, 0.5);

        this.accuseBtn = createButton(this, 738, 668, 118, 40, "Accuse", {
            fill: 0x991b1b,
            hoverFill: 0xdc2626,
            stroke: PALETTE.crimson,
            fontSize: "13px",
            disabled: true,
            onClick: () => {
                this.scene.start("InvestigationScene", {
                    fromVillage: true,
                    focusVillagerId: this.selectedVillagerId
                });
            }
        });

        this.undoBtn = createButton(this, 858, 668, 96, 40, "Undo Hop", {
            fill: 0x17253d,
            hoverFill: 0x1e3252,
            stroke: PALETTE.borderSoft,
            fontSize: "13px",
            disabled: true,
            onClick: () => this._undoLastHop()
        });

        this.clearBtn = createButton(this, 964, 668, 90, 40, "Clear", {
            fill: 0x17253d,
            hoverFill: 0x1e3252,
            stroke: PALETTE.borderSoft,
            fontSize: "13px",
            disabled: true,
            onClick: () => this._clearRoute()
        });

        // Send button stays clickable once a route starts so invalid-length attempts give explicit feedback
        this.sendBtn = createButton(this, 1138, 668, 206, 44, "Send Message", {
            fill: 0x059669,
            hoverFill: 0x10b981,
            stroke: PALETTE.emerald,
            fontSize: "15px",
            disabled: true,
            onClick: () => this._attemptSend()
        });
    }

    _undoLastHop() {
        if (this.route.length === 0 || this.almanacOverlay) return;
        soundEngine.playUndo();
        this.route.pop();
        this._syncSkippedFromRoute();
        this._refreshAll();
    }

    _clearRoute() {
        if (this.route.length === 0 || this.almanacOverlay) return;
        soundEngine.playUndo();
        this.route = [];
        this.skippedIds = [];
        this._refreshAll();
    }

    _triggerInvalidFeedback(villagerId, reason) {
        soundEngine.playInvalid();
        this._flashGuide(reason);

        if (villagerId && this.nodeViews.has(villagerId)) {
            this.invalidFlashId = villagerId;
            const view = this.nodeViews.get(villagerId);
            this._refreshEdgesAndNodes();

            this.tweens.add({
                targets: view.container,
                x: view.baseX + 7,
                duration: 50,
                yoyo: true,
                repeat: 3,
                onComplete: () => {
                    view.container.x = view.baseX;
                }
            });

            this.time.delayedCall(650, () => {
                if (this.invalidFlashId === villagerId) {
                    this.invalidFlashId = null;
                    if (this.scene.isActive()) this._refreshEdgesAndNodes();
                }
            });
        }
    }

    _syncSkippedFromRoute() {
        const required = getRequiredHopCount(this.levelState.villagers);
        if (!this._isExitMode() && this.route.length >= required) {
            const set = new Set(this.route);
            this.skippedIds = this.levelState.villagers
                .filter(v => !v.isEliminated && !set.has(v.id))
                .map(v => v.id);
        } else {
            this.skippedIds = [];
        }
    }

    _handleVillagerClick(villagerId) {
        const st = this.levelState;
        const byId = new Map(st.villagers.map(v => [v.id, v]));
        const villager = byId.get(villagerId);
        if (!villager) return;

        this.selectedVillagerId = villagerId;
        this._updateHoverInfo(villager);

        if (villager.isEliminated) {
            this._triggerInvalidFeedback(villagerId, `Invalid path! ${villager.name} is already banished.`);
            return;
        }

        // Clicking the last villager on route steps back 1 hop
        if (this.route.length > 0 && this.route[this.route.length - 1] === villagerId) {
            soundEngine.playUndo();
            this.route.pop();
            this._syncSkippedFromRoute();
            this._refreshAll();
            return;
        }

        // No repeats allowed inside the same route
        if (this.route.includes(villagerId)) {
            this._triggerInvalidFeedback(
                villagerId,
                `Invalid path! ${villager.name} was already visited on this route.`
            );
            this._refreshAll();
            return;
        }

        // Step 1: Start manually at any active villager from Sender
        if (this.route.length === 0) {
            soundEngine.playSelect();
            this.route.push(villagerId);
            this._syncSkippedFromRoute();
            this._refreshAll();
            return;
        }

        // Step 2+: Must strictly follow one of the current villager's active suggestions
        const lastId = this.route[this.route.length - 1];
        const lastVillager = byId.get(lastId);
        const validNextList = (lastVillager?.suggests || [])
            .map(id => byId.get(id))
            .filter(v => v && !v.isEliminated && !this.route.includes(v.id));

        if (!lastVillager?.suggests?.includes(villagerId)) {
            this._triggerInvalidFeedback(
                villagerId,
                validNextList.length > 0
                    ? `Invalid path! ${lastVillager.name} suggests: ${validNextList
                          .map(v => v.name)
                          .join(", ")}.`
                    : `Invalid path! ${lastVillager.name} has no active links (click Undo Hop).`
            );
            this._refreshAll();
            return;
        }

        // In N-1 mode, prevent adding past N-1 (leave 1 skipped)
        const required = getRequiredHopCount(st.villagers);
        if (!this._isExitMode() && this.route.length >= required) {
            this._triggerInvalidFeedback(
                villagerId,
                `Route already covers ${required} villagers (1 skipped)—click Receiver or Send Message!`
            );
            this._refreshAll();
            return;
        }

        soundEngine.playSelect();
        this.route.push(villagerId);
        this._syncSkippedFromRoute();
        this._refreshAll();
    }

    _attemptSend() {
        const check = validateTransmissionRoute(
            this.levelState.villagers,
            this.route,
            this.levelState
        );

        if (!check.valid) {
            soundEngine.playInvalid();
            this._flashGuide(`Invalid path! ${check.reason}`);
            return;
        }

        soundEngine.playClick();
        this.scene.start("TransmissionScene", { route: [...this.route] });
    }

    _flashGuide(msg) {
        this.stepGuideText.setText(msg).setColor(PALETTE.textRed);
        this.time.delayedCall(2500, () => {
            if (this.scene.isActive()) this._updateGuideText();
        });
    }

    _updateHoverInfo(villager) {
        const target =
            villager ||
            this.levelState.villagers.find(v => v.id === this.selectedVillagerId) ||
            null;

        if (!target) {
            this.inspectorText.setText(
                this.levelState.canAccuse
                    ? "Hover a villager to see who they suggest, or click to build/inspect."
                    : "Build your path hop-by-hop: click a starter, then follow each villager's suggestion."
            );
            return;
        }

        const byId = new Map(this.levelState.villagers.map(v => [v.id, v]));
        const nextNames = (target.suggests || [])
            .map(id => byId.get(id))
            .filter(v => v && !v.isEliminated)
            .map(v => v.name);
        const nextText = nextNames.length > 0 ? nextNames.join(", ") : "None (Dead end)";
        const info = getTraitInfo(target.trait);
        const isSafe = (this.levelState.safeVillagerIds || []).includes(target.id);
        const status = target.isEliminated
            ? "[EXILED]"
            : `${isSafe ? "SAFE ✓ • " : ""}Suggests: ${nextText}`;
        this.inspectorText.setText(
            `${target.name} (${status}) — ${info.label}: ${info.clue}`
        );
    }

    _updateGuideText() {
        const st = this.levelState;
        const byId = new Map(st.villagers.map(v => [v.id, v]));
        const required = getRequiredHopCount(st.villagers);
        const effMin = getEffectiveMinHops(st.villagers, st);
        const check = validateTransmissionRoute(st.villagers, this.route, st);

        if (check.valid) {
            const skipNames = this.skippedIds.map(id => byId.get(id)?.name || id);
            this.stepGuideText
                .setText(
                    !this._isExitMode() && skipNames.length > 0
                        ? `Valid route (${this.route.length}/${required}) • Skips ${skipNames.join(
                              ", "
                          )} — Send!`
                        : `Valid route (${this.route.length} hops) — Click Receiver or Send!`
                )
                .setColor(PALETTE.textGreen);
            return;
        }

        if (this.hoveredVillagerId) {
            const hv = byId.get(this.hoveredVillagerId);
            const nextNames = (hv?.suggests || [])
                .map(id => byId.get(id))
                .filter(v => v && !v.isEliminated)
                .map(v => v.name);
            if (hv && !hv.isEliminated) {
                this.stepGuideText
                    .setText(
                        nextNames.length > 0
                            ? `${hv.name} suggests → ${nextNames.join(" / ")}`
                            : `${hv.name} has no active link`
                    )
                    .setColor(PALETTE.textGold);
                return;
            }
        }

        if (this.route.length > 0) {
            const last = byId.get(this.route[this.route.length - 1]);
            const nextList = (last?.suggests || [])
                .map(id => byId.get(id))
                .filter(v => v && !v.isEliminated && !this.route.includes(v.id));

            if (nextList.length === 0) {
                this.stepGuideText
                    .setText(`Dead end at ${last.name}! Click Undo Hop (or Backspace).`)
                    .setColor(PALETTE.textRed);
            } else if (this._isExitMode()) {
                this.stepGuideText
                    .setText(
                        `Hop ${this.route.length}/${effMin}+: Click ${nextList
                            .map(v => v.name)
                            .join(" or ")} toward green EXIT ♥`
                    )
                    .setColor(PALETTE.textGold);
            } else {
                this.stepGuideText
                    .setText(
                        `Hop ${this.route.length}/${required}: Click ${nextList
                            .map(v => v.name)
                            .join(" or ")} (suggested by ${last.name})`
                    )
                    .setColor(PALETTE.textGold);
            }
            return;
        }

        this.stepGuideText
            .setText(
                this._isExitMode()
                    ? `Step 1: Click any villager, then guide ${effMin}+ hops to a green EXIT ♥`
                    : `Step 1: Click any villager from Sender, then follow links to cover ${required}`
            )
            .setColor(PALETTE.textCyan);
    }

    _refreshAll() {
        this._refreshEdgesAndNodes();
        this._updateGuideText();
        this._updateHoverInfo(null);

        const st = this.levelState;
        const byId = new Map(st.villagers.map(v => [v.id, v]));
        const required = getRequiredHopCount(st.villagers);
        const effMin = getEffectiveMinHops(st.villagers, st);
        const check = validateTransmissionRoute(st.villagers, this.route, st);

        if (this.route.length === 0) {
            this.routeText.setText(
                this._isExitMode()
                    ? `Route: Sender → (click any villager, reach EXIT ♥ in ${effMin}+ hops)`
                    : `Route: Sender → (click any villager, then follow ${required} links)`
            );
        } else {
            const names = this.route.map(id => byId.get(id)?.name || id);
            const summary =
                names.length <= 5
                    ? names.join(" → ")
                    : `${names[0]} → ... (${names.length} hops) ... → ${names[names.length - 1]}`;
            const skipText =
                !this._isExitMode() && this.skippedIds.length > 0
                    ? ` | Skipped: ${this.skippedIds.map(id => byId.get(id)?.name || id).join(", ")}`
                    : "";
            this.routeText.setText(
                `Route: Sender → ${summary}${check.valid ? " → Receiver ✓" : " → ?"}${skipText}`
            );
        }

        const selectedObj = byId.get(this.selectedVillagerId);
        this.accuseBtn.setDisabled(
            !st.canAccuse || !selectedObj || selectedObj.isEliminated
        );
        this.undoBtn.setDisabled(this.route.length === 0);
        this.clearBtn.setDisabled(this.route.length === 0);

        this.sendBtn.setDisabled(this.route.length === 0);
        if (this.route.length === 0) {
            this.sendBtn.setLabel("Send Message");
        } else if (check.valid) {
            this.sendBtn.setLabel("Send Message ✓");
            this.sendBtn.setColors({ fill: 0x059669, hoverFill: 0x10b981, stroke: PALETTE.emerald });
        } else {
            const label = this._isExitMode()
                ? this.route.length < effMin
                    ? `Need ${effMin}+ Hops (${this.route.length}/${effMin})`
                    : "Reach EXIT ♥"
                : `Send (${this.route.length}/${required})`;
            this.sendBtn.setLabel(label);
            this.sendBtn.setColors({ fill: 0x334155, hoverFill: 0x475569, stroke: PALETTE.amber });
        }
    }

    _getValidNextIds() {
        if (this.route.length === 0) return new Set();
        const required = getRequiredHopCount(this.levelState.villagers);
        if (!this._isExitMode() && this.route.length >= required) return new Set();

        const activeIds = new Set(
            this.levelState.villagers.filter(v => !v.isEliminated).map(v => v.id)
        );
        const inRoute = new Set(this.route);
        const last = this.levelState.villagers.find(
            v => v.id === this.route[this.route.length - 1]
        );
        if (!last || last.isEliminated) return new Set();
        return new Set(last.suggests.filter(id => activeIds.has(id) && !inRoute.has(id)));
    }

    _refreshEdgesAndNodes() {
        const g = this.edgeGraphics;
        g.clear();

        const st = this.levelState;
        const byId = new Map(st.villagers.map(v => [v.id, v]));
        const exitMode = this._isExitMode();
        const validNextIds = this._getValidNextIds();
        const routeCheck = validateTransmissionRoute(st.villagers, this.route, st);

        const activeRoute = this.route;
        const activeSkipped = new Set(exitMode ? [] : this.skippedIds);
        const routeEdges = new Set();
        for (let i = 0; i < activeRoute.length - 1; i++) {
            routeEdges.add(`${activeRoute[i]}->${activeRoute[i + 1]}`);
        }

        // Hovering any villager shows ALL their active suggestion links cleanly
        const hoveredTargets = new Set();
        if (this.hoveredVillagerId) {
            const hv = byId.get(this.hoveredVillagerId);
            const hp = this.positions.get(this.hoveredVillagerId);
            if (hv && !hv.isEliminated && hp) {
                for (const nextId of hv.suggests || []) {
                    const nv = byId.get(nextId);
                    const np = this.positions.get(nextId);
                    if (nv && !nv.isEliminated && np) {
                        hoveredTargets.add(nextId);
                        drawArrow(g, hp, np, PALETTE.amber, 0.92, 2.8, 16);
                    }
                }
            }
        }

        // Chosen route arrows
        if (activeRoute.length > 0) {
            const firstPos = this.positions.get(activeRoute[0]);
            if (firstPos) {
                drawArrow(g, SENDER_POS, firstPos, PALETTE.cyanBright, 0.95, 3, 10);
            }

            for (const key of routeEdges) {
                const [fromId, toId] = key.split("->");
                const p1 = this.positions.get(fromId);
                const p2 = this.positions.get(toId);
                if (p1 && p2) {
                    drawArrow(g, p1, p2, PALETTE.cyanBright, 0.96, 3, 16);
                }
            }

            // Next valid suggested hop arrow from the current end of route
            const lastId = activeRoute[activeRoute.length - 1];
            const lp = this.positions.get(lastId);
            if (lp) {
                for (const nextId of validNextIds) {
                    const np = this.positions.get(nextId);
                    if (np) {
                        drawArrow(g, lp, np, PALETTE.amber, 0.92, 2.8, 16);
                    }
                }
            }
        }

        // Receiver links
        if (exitMode) {
            const lastId = activeRoute[activeRoute.length - 1];
            for (const exitId of st.receiverAcceptsFrom) {
                const ev = byId.get(exitId);
                const ep = this.positions.get(exitId);
                if (!ev || ev.isEliminated || !ep) continue;
                const isReadyExit = routeCheck.valid && lastId === exitId;
                drawArrow(
                    g,
                    ep,
                    RECEIVER_POS,
                    isReadyExit ? 0x4ade80 : PALETTE.emerald,
                    isReadyExit ? 0.98 : 0.45,
                    isReadyExit ? 3.2 : 1.8,
                    10
                );
            }
        } else if (routeCheck.valid && activeRoute.length > 0) {
            const lastP = this.positions.get(activeRoute[activeRoute.length - 1]);
            if (lastP) {
                drawArrow(g, lastP, RECEIVER_POS, PALETTE.emerald, 0.98, 3.2, 10);
            }
        }

        // Node visual states
        const exitSet = new Set(exitMode ? st.receiverAcceptsFrom : []);
        const safeSet = new Set(st.safeVillagerIds || []);
        for (const v of st.villagers) {
            const view = this.nodeViews.get(v.id);
            if (!view) continue;

            if (v.isEliminated) {
                view.container.setAlpha(0.3);
                view.circle.setFillStyle(0x000000, 0).setStrokeStyle(2, PALETTE.crimson, 0.8);
                view.halo.setFillStyle(0x000000, 0);
                view.hopBadge.setVisible(false);
                view.skipBadge.setVisible(false);
                view.crossMark.setVisible(true);
                continue;
            }

            const routeIdx = activeRoute.indexOf(v.id);
            const isSkipped = activeSkipped.has(v.id);
            const isNext = validNextIds.has(v.id);
            const isHovered = this.hoveredVillagerId === v.id;
            const isSuggestedTarget = hoveredTargets.has(v.id);
            const isSelected = this.selectedVillagerId === v.id;
            const isInvalid = this.invalidFlashId === v.id;
            const isSafe = safeSet.has(v.id);
            const isExit = exitSet.has(v.id);

            const showTopBadge = (label, color, bg) => {
                view.skipBadge
                    .setText(label)
                    .setColor(color)
                    .setBackgroundColor(bg)
                    .setVisible(true);
            };

            if (isInvalid) {
                view.circle.setFillStyle(0x7f1d1d, 0.45).setStrokeStyle(3.5, PALETTE.crimson, 1);
                view.halo.setFillStyle(PALETTE.crimson, 0.3);
            } else if (isSkipped) {
                view.circle.setFillStyle(0x451a03, 0.35).setStrokeStyle(3, PALETTE.amber, 1);
                view.halo.setFillStyle(PALETTE.amber, 0.25);
                view.hopBadge.setVisible(false);
                showTopBadge("SKIPPED", "#020617", "#fbbf24");
            } else if (routeIdx >= 0) {
                view.circle.setFillStyle(0x0e7490, 0.25).setStrokeStyle(3, PALETTE.cyanBright, 1);
                view.halo.setFillStyle(PALETTE.cyanBright, 0.2);
                view.hopBadge.setText(`#${routeIdx + 1}`).setVisible(true);
                if (isExit) {
                    showTopBadge("EXIT ♥", "#022c22", "#4ade80");
                } else if (isSafe) {
                    showTopBadge("SAFE ✓", "#022c22", "#34d399");
                } else {
                    view.skipBadge.setVisible(false);
                }
            } else if (isNext || isHovered || isSuggestedTarget) {
                view.circle.setFillStyle(0x000000, 0).setStrokeStyle(3, PALETTE.amber, 0.95);
                view.halo.setFillStyle(PALETTE.amber, 0.22);
                view.hopBadge.setVisible(false);
                if (isExit) {
                    showTopBadge("EXIT ♥", "#022c22", "#4ade80");
                } else if (isSafe) {
                    showTopBadge("SAFE ✓", "#022c22", "#34d399");
                } else {
                    view.skipBadge.setVisible(false);
                }
            } else if (isExit) {
                view.circle.setFillStyle(0x000000, 0).setStrokeStyle(2.8, PALETTE.emerald, 0.95);
                view.halo.setFillStyle(PALETTE.emerald, 0.14);
                view.hopBadge.setVisible(false);
                showTopBadge(isSafe ? "SAFE•EXIT" : "EXIT ♥", "#022c22", "#4ade80");
            } else if (isSafe) {
                view.circle.setFillStyle(0x064e3b, 0.2).setStrokeStyle(2.4, 0x34d399, 0.9);
                view.halo.setFillStyle(0x34d399, 0.12);
                view.hopBadge.setVisible(false);
                showTopBadge("SAFE ✓", "#022c22", "#34d399");
            } else {
                view.circle.setFillStyle(0x000000, 0).setStrokeStyle(1.8, 0xffffff, 0.28);
                view.halo.setFillStyle(0x000000, 0);
                view.hopBadge.setVisible(false);
                view.skipBadge.setVisible(false);
            }

            if (isSelected && !isInvalid) {
                view.circle.setStrokeStyle(3.2, 0xfde047, 1);
            }
        }

        this.receiverCircle.setStrokeStyle(
            routeCheck.valid ? 4 : 2.5,
            routeCheck.valid ? 0x4ade80 : PALETTE.emerald
        );
    }

    _openTraitsAlmanac(page = 0) {
        if (this.almanacOverlay) {
            this.almanacOverlay.destroy();
            this.almanacOverlay = null;
        }

        const container = this.add.container(0, 0).setDepth(60);
        const backdrop = this.add
            .rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x020617, 0.86)
            .setInteractive();

        const panel = createRoundedPanel(this, GAME_WIDTH / 2, GAME_HEIGHT / 2, 980, 560, {
            fill: 0x0c1629,
            stroke: PALETTE.cyan,
            strokeWidth: 2,
            radius: 18
        });

        const uniqueActiveTraits = [
            ...new Set(this.levelState.villagers.filter(v => !v.isEliminated).map(v => v.trait))
        ];

        const perPage = 18;
        const totalPages = Math.max(1, Math.ceil(uniqueActiveTraits.length / perPage));
        const safePage = Math.max(0, Math.min(page, totalPages - 1));
        const startIdx = safePage * perPage;
        const pageTraits = uniqueActiveTraits.slice(startIdx, startIdx + perPage);

        const title = this.add
            .text(
                200,
                124,
                `Active Town Traits (${uniqueActiveTraits.length})${
                    totalPages > 1 ? ` — Page ${safePage + 1}/${totalPages}` : ""
                }`,
                {
                    fontFamily: FONT_FAMILY,
                    fontSize: "24px",
                    fontStyle: "bold",
                    color: "#f8fafc"
                }
            )
            .setOrigin(0, 0.5);

        const items = [];
        const cols = 3;

        for (let i = 0; i < pageTraits.length; i++) {
            const traitId = pageTraits[i];
            const info = getTraitInfo(traitId);
            const col = i % cols;
            const row = Math.floor(i / cols);
            const x = 310 + col * 305;
            const y = 186 + row * 68;

            const card = createRoundedPanel(this, x, y, 286, 58, {
                fill: 0x111f38,
                stroke: 0x334155,
                strokeWidth: 1,
                radius: 10
            });
            const lbl = this.add
                .text(x - 130, y - 12, info.label, {
                    fontFamily: FONT_FAMILY,
                    fontSize: "13px",
                    fontStyle: "bold",
                    color: PALETTE.textGold
                })
                .setOrigin(0, 0.5);
            const clue = this.add
                .text(x - 130, y + 10, info.clue, {
                    fontFamily: FONT_FAMILY,
                    fontSize: "11px",
                    color: "#cbd5e1",
                    wordWrap: { width: 262 }
                })
                .setOrigin(0, 0.5);

            items.push(card, lbl, clue);
        }

        if (totalPages > 1) {
            items.push(
                createButton(this, 500, 598, 130, 34, "◀ Prev", {
                    fill: 0x17253d,
                    hoverFill: 0x1e3252,
                    fontSize: "13px",
                    disabled: safePage <= 0,
                    onClick: () => this._openTraitsAlmanac(safePage - 1)
                }),
                createButton(this, 780, 598, 130, 34, "Next ▶", {
                    fill: 0x17253d,
                    hoverFill: 0x1e3252,
                    fontSize: "13px",
                    disabled: safePage >= totalPages - 1,
                    onClick: () => this._openTraitsAlmanac(safePage + 1)
                })
            );
        }

        const closeBtn = createButton(this, 1020, 124, 110, 36, "Close", {
            fill: 0x17253d,
            hoverFill: 0x334155,
            onClick: () => {
                container.destroy();
                this.almanacOverlay = null;
            }
        });

        container.add([backdrop, panel, title, ...items, closeBtn]);
        this.almanacOverlay = container;
    }
}
