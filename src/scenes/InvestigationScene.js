import Phaser from "phaser";
import { eliminateVillager } from "../gameLogic/villagers.js";
import { isVillain, respawnVillain } from "../gameLogic/villain.js";
import { pickMessage } from "../gameLogic/message.js";
import { canLevelContinue, rotateExits } from "../gameLogic/levels.js";
import {
    bridgeVillagerConnections,
    buildRouteFromStarter,
    getValidStarterIds
} from "../gameLogic/transmission.js";
import { calculateVillainCatchScore } from "../gameLogic/scoring.js";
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
import { preloadGameAssets, getVillagerTextureKey } from "../ui/assets.js";
import { GAME_WIDTH, GAME_HEIGHT } from "../main.js";

function describeTextDiff(original, received) {
    if (typeof original !== "string" || typeof received !== "string") return "";
    if (original === received) return "Diff: No changes — message arrived intact.";

    if (received.endsWith(original) && received.length > original.length) {
        const prefix = received.slice(0, received.length - original.length);
        return `Diff: Added at start → "${prefix.trim()}"`;
    }
    if (received.startsWith(original) && received.length > original.length) {
        const suffix = received.slice(original.length);
        return `Diff: Added at end → "${suffix}"`;
    }
    if (original.startsWith(received) && original.length > received.length) {
        const dropped = original.slice(received.length).trim();
        return `Diff: Dropped from end → "${dropped}"`;
    }
    if (received.includes("[REDACTED]") || received.includes("[CENSORED]")) {
        const tag = received.includes("[REDACTED]") ? "[REDACTED]" : "[CENSORED]";
        return `Diff: Replaced word(s) with ${tag}`;
    }
    if (received.includes(" ... ") && received.split(" ... ").length === 2) {
        return "Diff: Entire message repeated with ' ... '";
    }
    if (received.includes("\n• ") || received.startsWith("• ")) {
        return "Diff: Words split into vertical bullet list";
    }
    if (/^[\.\-\/\s]+$/.test(received)) {
        return "Diff: Converted text into dots & dashes (Morse)";
    }
    if (received === original.toLowerCase() && received !== original) {
        return "Diff: Turned all letters lowercase";
    }
    if (
        (received === original.toUpperCase() ||
            (received.endsWith("!") && received.slice(0, -1) === original.toUpperCase())) &&
        received !== original
    ) {
        return "Diff: Converted to ALL CAPS + '!'";
    }
    if (received.toLowerCase() === original.toLowerCase() && received !== original) {
        return "Diff: Changed letter capitalization (e.g. Title Case)";
    }
    if (received.length >= 2 && received.startsWith('"') && received.endsWith('"') && !original.startsWith('"')) {
        return 'Diff: Wrapped message inside "quotes"';
    }
    if (received.replace(/[aeiou]/gi, "") === original.replace(/[aeiou]/gi, "") && received !== original) {
        return "Diff: Stripped all vowels (a, e, i, o, u)";
    }

    const origTrim = original.replace(/[.!?]+$/, "");
    const recvTrim = received.replace(/[.!?]+$/, "");
    if (origTrim === recvTrim && received !== original) {
        const ending = received.slice(recvTrim.length);
        return `Diff: Changed ending punctuation → "${ending}"`;
    }

    const origWords = original.trim().split(/\s+/);
    const recvWords = received.trim().split(/\s+/);
    if (origWords.length === recvWords.length) {
        const firstDiff = origWords.findIndex((w, idx) => w !== recvWords[idx]);
        if (firstDiff >= 0) {
            return `Diff: Word order or letters shifted (starts at "${origWords[firstDiff]}" → "${recvWords[firstDiff]}")`;
        }
    }

    return `Diff: Text mutated (${original.length} → ${received.length} chars)`;
}

export default class InvestigationScene extends Phaser.Scene {
    constructor() {
        super("InvestigationScene");
        this.clueIndex = 0;
        this.suspectPage = 0;
        this.showAllSuspects = false;
        this.focusVillagerId = null;
        this.dynamicGroup = null;
        this.bannerOverlay = null;
    }

    init(data) {
        this.clueIndex = 0;
        this.suspectPage = 0;
        this.focusVillagerId = data?.focusVillagerId || null;
        this.showAllSuspects = Boolean(data?.focusVillagerId);
    }

    preload() {
        preloadGameAssets(this);
    }

    create() {
        ensureGlowTexture(this);
        if (this.textures.exists("village-bg")) {
            this.add.image(GAME_WIDTH / 2, GAME_HEIGHT / 2, "village-bg").setDisplaySize(GAME_WIDTH, GAME_HEIGHT).setAlpha(0.24).setDepth(-25);
        } else {
            drawBackdropGrid(this, GAME_WIDTH, GAME_HEIGHT);
        }
        this.cameras.main.fadeIn(220, 6, 13, 28);

        const state = this.registry.get("levelState");
        if (!state) {
            this.scene.start("VillageScene");
            return;
        }

        // Default to showing the first corrupted clue if one exists
        const firstCorruptIdx = state.clueHistory.findIndex(c => c.corrupted);
        if (firstCorruptIdx >= 0 && !this.focusVillagerId) {
            this.clueIndex = firstCorruptIdx;
        }

        this.dynamicGroup = this.add.group();
        this._renderScene();
    }

    _renderScene() {
        this.dynamicGroup.clear(true, true);
        const state = this.registry.get("levelState");

        // Header bar
        const hud = createRoundedPanel(this, GAME_WIDTH / 2, 42, GAME_WIDTH - 32, 58, {
            fill: 0x0a1324,
            stroke: PALETTE.amber,
            strokeWidth: 1.4,
            radius: 12
        });

        const hasMag = this.textures.exists("icon-magnifier");
        if (hasMag) {
            this.dynamicGroup.add(this.add.image(44, 42, "icon-magnifier").setDisplaySize(32, 32));
        }

        const title = this.add
            .text(hasMag ? 70 : 32, 42, "INVESTIGATION & ACCUSATION", {
                fontFamily: FONT_FAMILY,
                fontSize: "20px",
                fontStyle: "bold",
                color: PALETTE.textGold
            })
            .setOrigin(0, 0.5);

        const hearts = Array.from({ length: state.maxLives })
            .map((_, i) => (i < state.lives ? "♥" : "♡"))
            .join(" ");

        const statsText = this.add
            .text(
                680,
                42,
                `Sends: ${state.sendsLeft}    Lives: ${hearts}    Clean: ${state.cleanDeliveries}/${state.targetCleanDeliveries}    Score: ${state.score}`,
                {
                    fontFamily: FONT_FAMILY,
                    fontSize: "15px",
                    fontStyle: "bold",
                    color: "#e2e8f0"
                }
            )
            .setOrigin(0.5);

        const backBtn = createButton(this, 1152, 42, 184, 38, "Back to Village", {
            fill: 0x17253d,
            hoverFill: 0x1e3252,
            stroke: PALETTE.cyan,
            fontSize: "14px",
            onClick: () => this._leaveToVillage()
        });

        this.dynamicGroup.addMultiple([hud, title, statsText, backBtn]);

        // Left Panel: Clue Comparison
        const cluePanel = createRoundedPanel(this, 310, 390, 570, 580, {
            fill: 0x0d172a,
            stroke: PALETTE.borderSoft,
            strokeWidth: 1.4,
            radius: 16
        });
        this.dynamicGroup.add(cluePanel);

        const hasScroll = this.textures.exists("icon-scroll");
        if (hasScroll) {
            this.dynamicGroup.add(this.add.image(66, 134, "icon-scroll").setDisplaySize(26, 26));
        }

        const clueHeading = this.add
            .text(hasScroll ? 88 : 54, 134, `DISPATCH CLUE LOG (${state.clueHistory.length})`, {
                fontFamily: FONT_FAMILY,
                fontSize: "14px",
                fontStyle: "bold",
                color: PALETTE.textCyan
            })
            .setOrigin(0, 0.5);
        this.dynamicGroup.add(clueHeading);

        const activeClue = state.clueHistory[this.clueIndex] || null;
        if (activeClue) {
            const badgeColor = activeClue.corrupted ? PALETTE.textRed : PALETTE.textGreen;
            const statusLbl = this.add
                .text(
                    54,
                    174,
                    `Send #${activeClue.sendNumber}  •  ${activeClue.corrupted ? "CORRUPTED" : "CLEAN"}`,
                    {
                        fontFamily: FONT_FAMILY,
                        fontSize: "17px",
                        fontStyle: "bold",
                        color: badgeColor
                    }
                )
                .setOrigin(0, 0.5);

            const routeSummary =
                activeClue.routeNames.length <= 5
                    ? activeClue.routeNames.join(" → ")
                    : `${activeClue.routeNames[0]} → ${activeClue.routeNames[1]} → ... (${activeClue.routeNames.length} hops) ... → ${
                          activeClue.routeNames[activeClue.routeNames.length - 1]
                      }`;
            const skipSummary =
                state.routeMode === "n_minus_1" && activeClue.skippedNames?.length > 0
                    ? `  |  Skipped: ${activeClue.skippedNames.join(", ")}`
                    : "";

            const routeLbl = this.add
                .text(54, 206, `Route: ${routeSummary}${skipSummary}`, {
                    fontFamily: FONT_FAMILY,
                    fontSize: "14px",
                    color: "#cbd5e1",
                    wordWrap: { width: 510 }
                })
                .setOrigin(0, 0.5);

            const sentBox = createRoundedPanel(this, 310, 294, 515, 96, {
                fill: 0x070d19,
                stroke: 0x334155,
                strokeWidth: 1,
                radius: 10
            });
            const sentCaption = this.add
                .text(70, 264, "ORIGINAL SENT", {
                    fontFamily: FONT_FAMILY,
                    fontSize: "11px",
                    fontStyle: "bold",
                    color: PALETTE.textCyan
                })
                .setOrigin(0, 0.5);
            const sentText = this.add
                .text(70, 298, `"${activeClue.originalMessage}"`, {
                    fontFamily: FONT_FAMILY,
                    fontSize: "18px",
                    fontStyle: "bold",
                    color: "#f8fafc",
                    wordWrap: { width: 480 }
                })
                .setOrigin(0, 0.5);

            const recvBox = createRoundedPanel(this, 310, 434, 515, 130, {
                fill: activeClue.corrupted ? 0x220c14 : 0x06251c,
                stroke: activeClue.corrupted ? PALETTE.crimson : PALETTE.emerald,
                strokeWidth: 1.4,
                radius: 10
            });
            const recvCaption = this.add
                .text(70, 388, "ARRIVED AT RECEIVER", {
                    fontFamily: FONT_FAMILY,
                    fontSize: "11px",
                    fontStyle: "bold",
                    color: badgeColor
                })
                .setOrigin(0, 0.5);
            const recvText = this.add
                .text(70, 442, `"${activeClue.receivedMessage}"`, {
                    fontFamily: FONT_FAMILY,
                    fontSize: "18px",
                    fontStyle: "bold",
                    color: badgeColor,
                    wordWrap: { width: 480 }
                })
                .setOrigin(0, 0.5);

            const hintLine = this.add
                .text(
                    310,
                    544,
                    activeClue.corrupted
                        ? describeTextDiff(activeClue.originalMessage, activeClue.receivedMessage)
                        : state.routeMode === "n_minus_1"
                          ? "Clean arrival! Every villager on this route passed it honestly—check who you skipped!"
                          : "Clean arrival! Every villager on this route is now marked SAFE ✓.",
                    {
                        fontFamily: FONT_FAMILY,
                        fontSize: "13px",
                        fontStyle: "bold",
                        color: activeClue.corrupted ? PALETTE.textGold : PALETTE.textGreen,
                        wordWrap: { width: 500 },
                        align: "center"
                    }
                )
                .setOrigin(0.5);

            this.dynamicGroup.addMultiple([
                statusLbl,
                routeLbl,
                sentBox,
                sentCaption,
                sentText,
                recvBox,
                recvCaption,
                recvText,
                hintLine
            ]);

            if (state.clueHistory.length > 1) {
                const prevBtn = createButton(this, 190, 624, 150, 38, "◀ Newer Clue", {
                    fill: 0x17253d,
                    hoverFill: 0x1e3252,
                    fontSize: "13px",
                    disabled: this.clueIndex <= 0,
                    onClick: () => {
                        this.clueIndex = Math.max(0, this.clueIndex - 1);
                        this.suspectPage = 0;
                        this._renderScene();
                    }
                });
                const nextBtn = createButton(this, 430, 624, 150, 38, "Older Clue ▶", {
                    fill: 0x17253d,
                    hoverFill: 0x1e3252,
                    fontSize: "13px",
                    disabled: this.clueIndex >= state.clueHistory.length - 1,
                    onClick: () => {
                        this.clueIndex = Math.min(state.clueHistory.length - 1, this.clueIndex + 1);
                        this.suspectPage = 0;
                        this._renderScene();
                    }
                });
                this.dynamicGroup.addMultiple([prevBtn, nextBtn]);
            }
        } else {
            const emptyTxt = this.add
                .text(310, 360, "No dispatches sent yet.\nSend a message first to collect clues!", {
                    fontFamily: FONT_FAMILY,
                    fontSize: "16px",
                    color: PALETTE.textMuted,
                    align: "center"
                })
                .setOrigin(0.5);
            this.dynamicGroup.add(emptyTxt);
        }

        // Right Panel: Suspect Lineup
        const suspectPanel = createRoundedPanel(this, 935, 390, 635, 580, {
            fill: 0x0d172a,
            stroke: PALETTE.borderSoft,
            strokeWidth: 1.4,
            radius: 16
        });
        this.dynamicGroup.add(suspectPanel);

        const activeVillagers = state.villagers.filter(v => !v.isEliminated);
        let suspects = activeVillagers;
        let suspectHeading = `ALL ACTIVE SUSPECTS (${activeVillagers.length})`;

        if (!this.showAllSuspects && activeClue) {
            if (
                !activeClue.corrupted &&
                state.routeMode === "n_minus_1" &&
                activeClue.skippedVillagerIds?.length > 0
            ) {
                const skipSet = new Set(activeClue.skippedVillagerIds);
                const skippedActive = activeVillagers.filter(v => skipSet.has(v.id));
                if (skippedActive.length > 0) {
                    suspects = skippedActive;
                    suspectHeading = `SKIPPED ON CLEAN ROUTE (${skippedActive.length})`;
                }
            } else {
                const routeIds = new Set(activeClue.route);
                const onRoute = activeVillagers.filter(v => routeIds.has(v.id));
                if (onRoute.length > 0) {
                    suspects = onRoute;
                    suspectHeading = `SUSPECTS ON THIS ROUTE (${onRoute.length})`;
                }
            }
        } else if (this.focusVillagerId && !this.showAllSuspects) {
            const focused = activeVillagers.filter(v => v.id === this.focusVillagerId);
            if (focused.length > 0) {
                suspects = focused;
                suspectHeading = `SELECTED SUSPECT`;
            }
        }

        const perPage = 6;
        const totalPages = Math.max(1, Math.ceil(suspects.length / perPage));
        this.suspectPage = Math.max(0, Math.min(this.suspectPage, totalPages - 1));
        const pageStart = this.suspectPage * perPage;
        const pageEnd = Math.min(suspects.length, pageStart + perPage);
        const visibleSuspects = suspects.slice(pageStart, pageEnd);
        const safeSet = new Set(state.safeVillagerIds || []);
        const headerSuffix =
            totalPages > 1 ? `  •  Showing ${pageStart + 1}–${pageEnd} (Page ${this.suspectPage + 1}/${totalPages})` : "";

        const lineupTitle = this.add
            .text(644, 134, `${suspectHeading}${headerSuffix}`, {
                fontFamily: FONT_FAMILY,
                fontSize: "14px",
                fontStyle: "bold",
                color: PALETTE.textGold
            })
            .setOrigin(0, 0.5);

        const toggleBtn = createButton(
            this,
            1138,
            134,
            174,
            32,
            this.showAllSuspects ? "Route Suspects Only" : "Show All Villagers",
            {
                fill: 0x17253d,
                hoverFill: 0x1e3252,
                fontSize: "12px",
                onClick: () => {
                    this.showAllSuspects = !this.showAllSuspects;
                    this.suspectPage = 0;
                    this._renderScene();
                }
            }
        );
        this.dynamicGroup.addMultiple([lineupTitle, toggleBtn]);

        for (let i = 0; i < visibleSuspects.length; i++) {
            const v = visibleSuspects[i];
            const info = getTraitInfo(v.trait);
            const cardY = 196 + i * 68;
            const isHonest = v.trait === "honest";
            const isSafe = safeSet.has(v.id);
            const trusted = isHonest || isSafe;

            const card = createRoundedPanel(this, 935, cardY, 588, 58, {
                fill: isSafe ? 0x06251c : 0x13223b,
                stroke: v.id === this.focusVillagerId ? PALETTE.amber : isSafe ? PALETTE.emerald : 0x334155,
                strokeWidth: v.id === this.focusVillagerId || isSafe ? 1.6 : 1,
                radius: 10
            });

            const spriteKey = v.spriteKey || getVillagerTextureKey(state.villagers.indexOf(v));
            const avatar = this.textures.exists(spriteKey)
                ? this.add.image(674, cardY, spriteKey).setDisplaySize(44, 44)
                : null;
            const textX = avatar ? 708 : 660;

            const nameTxt = this.add
                .text(
                    textX,
                    cardY - 11,
                    `${v.name}  •  ${info.label}${isSafe ? "  [SAFE ✓]" : ""}`,
                    {
                        fontFamily: FONT_FAMILY,
                        fontSize: "14px",
                        fontStyle: "bold",
                        color: trusted ? PALETTE.textGreen : "#f8fafc"
                    }
                )
                .setOrigin(0, 0.5);

            const clueTxt = this.add
                .text(textX, cardY + 12, `${info.clue}  (e.g. "${info.example}")`, {
                    fontFamily: FONT_FAMILY,
                    fontSize: "11px",
                    color: "#cbd5e1",
                    wordWrap: { width: avatar ? 360 : 410 }
                })
                .setOrigin(0, 0.5);

            const elimBtn = createButton(
                this,
                1148,
                cardY,
                126,
                36,
                trusted ? "Safe ✓" : "Eliminate",
                {
                    fill: trusted ? 0x064e3b : 0x991b1b,
                    hoverFill: trusted ? 0x064e3b : 0xdc2626,
                    stroke: trusted ? PALETTE.emerald : PALETTE.crimson,
                    fontSize: "13px",
                    disabled: trusted,
                    onClick: () => this._handleEliminate(v)
                }
            );

            if (avatar) {
                this.dynamicGroup.addMultiple([card, avatar, nameTxt, clueTxt, elimBtn]);
            } else {
                this.dynamicGroup.addMultiple([card, nameTxt, clueTxt, elimBtn]);
            }
        }

        if (totalPages > 1) {
            const remainingAfter = Math.max(0, suspects.length - pageEnd);
            const hasMore = this.suspectPage < totalPages - 1;
            const prevSuspectsBtn = createButton(this, 755, 624, 140, 36, "◀ Prev", {
                fill: 0x17253d,
                hoverFill: 0x1e3252,
                fontSize: "13px",
                disabled: this.suspectPage <= 0,
                onClick: () => {
                    this.suspectPage = Math.max(0, this.suspectPage - 1);
                    this._renderScene();
                }
            });
            const pageLbl = this.add
                .text(935, 624, `Page ${this.suspectPage + 1} / ${totalPages}`, {
                    fontFamily: FONT_FAMILY,
                    fontSize: "13px",
                    fontStyle: "bold",
                    color: PALETTE.textGold
                })
                .setOrigin(0.5);
            const nextLabel = hasMore ? `Next (${remainingAfter} more) ▶` : "Next ▶";
            const nextSuspectsBtn = createButton(this, 1118, 624, 172, 36, nextLabel, {
                fill: hasMore ? 0x0c4a6e : 0x17253d,
                hoverFill: 0x0284c7,
                stroke: hasMore ? PALETTE.cyanBright : PALETTE.borderSoft,
                fontSize: "13px",
                disabled: !hasMore,
                onClick: () => {
                    this.suspectPage = Math.min(totalPages - 1, this.suspectPage + 1);
                    this._renderScene();
                }
            });
            this.dynamicGroup.addMultiple([prevSuspectsBtn, pageLbl, nextSuspectsBtn]);
        }
    }

    _handleEliminate(suspect) {
        if (this.bannerOverlay) return;

        const state = this.registry.get("levelState");
        const updatedCore = eliminateVillager(state.villagers, suspect.id);
        state.villagers = updatedCore.map((v, idx) => ({
            ...state.villagers[idx],
            isEliminated: v.isEliminated
        }));

        const caught = isVillain(state.villainId, suspect.id);

        if (caught) {
            state.villagers = bridgeVillagerConnections(state.villagers, suspect.id);
            state.safeVillagerIds = (state.safeVillagerIds || []).filter(id => id !== suspect.id);

            if (state.routeMode === "min_hops_exit") {
                const activeExits = (state.receiverAcceptsFrom || []).filter(id => id !== suspect.id);
                if (
                    activeExits.length < 2 ||
                    !canLevelContinue(state.villagers, { ...state, receiverAcceptsFrom: activeExits })
                ) {
                    state.receiverAcceptsFrom = rotateExits(state.villagers, activeExits, state);
                } else {
                    state.receiverAcceptsFrom = activeExits;
                }
            }

            const reachable = canLevelContinue(state.villagers, state);

            soundEngine.playEliminateVillain();
            const pts = calculateVillainCatchScore({ level: state.level });
            state.score += pts;
            state.levelScore += pts;
            state.villainsCaught += 1;
            state.traitorsRemaining = Math.max(0, (state.traitorsRemaining ?? 1) - 1);
            state.sendsLeft = Math.min(state.maxSends, state.sendsLeft + 1);
            this.registry.set(
                "totalVillainsCaught",
                (this.registry.get("totalVillainsCaught") || 0) + 1
            );

            if (!reachable) {
                state.villainId = null;
                state.status = "lost";
                state.endReason = `${suspect.name} was the traitor, and no active path remains to Receiver!`;
                this.registry.set("levelState", state);
                this._showOutcomeOverlay({
                    title: "ROUTES SEVERED!",
                    body: state.endReason,
                    color: PALETTE.crimson,
                    buttonLabel: "View Results",
                    onContinue: () => this.scene.start("ResultScene")
                });
                return;
            }

            let nextVillain = null;
            if (state.routeMode === "min_hops_exit" && state.traitorsRemaining > 0) {
                const onValidRoutes = new Set();
                for (const starterId of getValidStarterIds(state.villagers, state)) {
                    const built = buildRouteFromStarter(state.villagers, starterId, state);
                    if (built) {
                        built.route.forEach(id => onValidRoutes.add(id));
                    }
                }
                const reachablePool = state.villagers.filter(
                    v => !v.isEliminated && onValidRoutes.has(v.id)
                );
                nextVillain =
                    respawnVillain(reachablePool, suspect.trait) ||
                    respawnVillain(state.villagers, suspect.trait);
                if (nextVillain) {
                    // New traitor active: prior SAFE badges are reset so players verify cleanly
                    state.safeVillagerIds = [];
                }
            }

            state.villainId = nextVillain ? nextVillain.id : null;
            state.banishedVillain = {
                id: suspect.id,
                name: suspect.name,
                trait: suspect.trait
            };
            if (!Array.isArray(state.banishedVillains)) {
                state.banishedVillains = [];
            }
            state.banishedVillains.push(state.banishedVillain);
            state.canAccuse = false;
            state.currentMessage = pickMessage({
                previousMessage: state.currentMessage,
                villainTrait: nextVillain ? nextVillain.trait : null
            });
            this.registry.set("levelState", state);

            const burst = this.add.particles(GAME_WIDTH / 2, GAME_HEIGHT / 2, "glow-dot", {
                speed: { min: 90, max: 260 },
                scale: { start: 0.7, end: 0 },
                tint: [PALETTE.amber, PALETTE.emerald],
                lifespan: 750,
                quantity: 32,
                emitting: false,
                blendMode: "ADD"
            }).setDepth(90);
            burst.explode(32);

            this._showOutcomeOverlay({
                title: "TRAITOR BANISHED!",
                body: `${suspect.name} (${getTraitInfo(suspect.trait).label}) was the traitor!\nLinks healed cleanly  •  +${pts} pts  •  +1 Send rewarded.\n${
                    nextVillain
                        ? `Accomplice alert (${state.traitorsRemaining} traitor${state.traitorsRemaining > 1 ? "s" : ""} remaining): a new traitor took over with a different trait!`
                        : "All traitors cleared! Deliver safely to Receiver (Girl) to win!"
                }`,
                color: PALETTE.emerald,
                showVillainSprite: true,
                buttonLabel: "Back to Village",
                onContinue: () => this.scene.start("VillageScene")
            });
            return;
        }

        // Innocent eliminated (no link bridging—wrong guesses damage the town!)
        state.safeVillagerIds = (state.safeVillagerIds || []).filter(id => id !== suspect.id);
        if (state.routeMode === "min_hops_exit") {
            state.receiverAcceptsFrom = (state.receiverAcceptsFrom || []).filter(
                id => id !== suspect.id
            );
        }
        const reachable = canLevelContinue(state.villagers, state);
        soundEngine.playEliminateInnocent();
        this.cameras.main.shake(260, 0.009);
        state.lives = Math.max(0, state.lives - 1);
        state.innocentsEliminated += 1;
        this.registry.set(
            "totalInnocentsEliminated",
            (this.registry.get("totalInnocentsEliminated") || 0) + 1
        );

        if (!reachable) {
            state.status = "lost";
            state.endReason = `${suspect.name} was innocent, and removing them cut off every path to Receiver!`;
            this.registry.set("levelState", state);
            this._showOutcomeOverlay({
                title: "TOWN CUT OFF!",
                body: state.endReason,
                color: PALETTE.crimson,
                buttonLabel: "View Results",
                onContinue: () => this.scene.start("ResultScene")
            });
            return;
        }

        if (state.lives <= 0) {
            state.status = "lost";
            state.endReason = `${suspect.name} was innocent. You ran out of lives!`;
            this.registry.set("levelState", state);
            this._showOutcomeOverlay({
                title: "OUT OF LIVES!",
                body: state.endReason,
                color: PALETTE.crimson,
                buttonLabel: "View Results",
                onContinue: () => this.scene.start("ResultScene")
            });
            return;
        }

        this.registry.set("levelState", state);
        this._showOutcomeOverlay({
            title: "INNOCENT EXILED!",
            body: `${suspect.name} was innocent.\nYou lost 1 Life (${state.lives} remaining).`,
            color: PALETTE.crimson,
            buttonLabel: state.sendsLeft > 0 ? "Keep Investigating" : "View Results",
            onContinue: () => {
                if (state.sendsLeft <= 0) {
                    state.status = "lost";
                    state.endReason = "Out of sends and failed to catch the traitor in time.";
                    this.registry.set("levelState", state);
                    this.scene.start("ResultScene");
                } else {
                    this._renderScene();
                }
            }
        });
    }

    _showOutcomeOverlay({ title, body, color, showVillainSprite = false, buttonLabel, onContinue }) {
        const container = this.add.container(0, 0).setDepth(80);
        const backdrop = this.add
            .rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x020617, 0.82)
            .setInteractive();

        const hasVillainImg = showVillainSprite && this.textures.exists("villain-revealed");
        const panelHeight = hasVillainImg ? 370 : 290;
        const panel = createRoundedPanel(this, GAME_WIDTH / 2, GAME_HEIGHT / 2, 580, panelHeight, {
            fill: 0x0c1629,
            stroke: color,
            strokeWidth: 2.2,
            radius: 18
        });

        const titleY = hasVillainImg ? GAME_HEIGHT / 2 - 134 : GAME_HEIGHT / 2 - 78;
        const bodyY = hasVillainImg ? GAME_HEIGHT / 2 + 46 : GAME_HEIGHT / 2 - 6;
        const btnY = hasVillainImg ? GAME_HEIGHT / 2 + 138 : GAME_HEIGHT / 2 + 92;

        const heading = this.add
            .text(GAME_WIDTH / 2, titleY, title, {
                fontFamily: FONT_FAMILY,
                fontSize: "28px",
                fontStyle: "bold",
                color: color === PALETTE.emerald ? PALETTE.textGreen : PALETTE.textRed
            })
            .setOrigin(0.5);

        const extraNodes = [];
        if (hasVillainImg) {
            extraNodes.push(
                this.add
                    .image(GAME_WIDTH / 2, GAME_HEIGHT / 2 - 52, "villain-revealed")
                    .setDisplaySize(104, 104)
            );
        }

        const desc = this.add
            .text(GAME_WIDTH / 2, bodyY, body, {
                fontFamily: FONT_FAMILY,
                fontSize: "15px",
                color: "#e2e8f0",
                align: "center",
                wordWrap: { width: 510 },
                lineSpacing: 6
            })
            .setOrigin(0.5);

        const btn = createButton(this, GAME_WIDTH / 2, btnY, 220, 46, buttonLabel, {
            fill: color === PALETTE.emerald ? 0x059669 : 0x1d4ed8,
            hoverFill: color === PALETTE.emerald ? 0x10b981 : 0x2563eb,
            stroke: color,
            onClick: () => {
                container.destroy();
                this.bannerOverlay = null;
                onContinue();
            }
        });

        container.add([backdrop, panel, heading, ...extraNodes, desc, btn]);
        container.setScale(0.9).setAlpha(0);
        this.tweens.add({ targets: container, scale: 1, alpha: 1, duration: 190, ease: "Back.easeOut" });
        this.bannerOverlay = container;
    }

    _leaveToVillage() {
        const state = this.registry.get("levelState");
        if (state && state.sendsLeft <= 0 && state.cleanDeliveries < state.targetCleanDeliveries) {
            state.status = "lost";
            state.endReason = `Ran out of sends before delivering ${state.targetCleanDeliveries} clean message(s).`;
            this.registry.set("levelState", state);
            this.scene.start("ResultScene");
            return;
        }
        this.scene.start("VillageScene");
    }
}
