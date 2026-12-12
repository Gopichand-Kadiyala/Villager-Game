import { generateVillagers, getActiveVillagers } from "./villagers.js";
import { pickVillain } from "./villain.js";
import { pickMessage } from "./message.js";
import { getRequiredHopCount, getValidStarterIds } from "./transmission.js";
import { createRng, shuffleArray } from "./random.js";

// ================================================
// CAMPAIGN LEVEL DEFINITIONS (10 LEVELS)
// ================================================
// Default: Branching Deduction mode ("min_hops_exit") — 2..3 choices per villager,
// crisp 2..5 hop dispatches to rotating Receiver exits, Safe tracking, and escalating
// 1..4 traitors across 10 escalating levels.
// Optional Menu toggle: Classic N-1 Challenge ("n_minus_1").

const LEVEL_CONFIGS = Object.freeze([
    Object.freeze({ level: 1, villagerCount: 6, sends: 5, lives: 3, targetCleanDeliveries: 2, targetTraitors: 1, minHops: 2, suggestionsPerVillager: 2, routeMode: "min_hops_exit", label: "Small Hamlet" }),
    Object.freeze({ level: 2, villagerCount: 8, sends: 5, lives: 3, targetCleanDeliveries: 2, targetTraitors: 1, minHops: 3, suggestionsPerVillager: 2, routeMode: "min_hops_exit", label: "Meadow Crossing" }),
    Object.freeze({ level: 3, villagerCount: 10, sends: 6, lives: 3, targetCleanDeliveries: 3, targetTraitors: 2, minHops: 3, suggestionsPerVillager: 2, routeMode: "min_hops_exit", label: "River Mill" }),
    Object.freeze({ level: 4, villagerCount: 12, sends: 6, lives: 3, targetCleanDeliveries: 3, targetTraitors: 2, minHops: 3, suggestionsPerVillager: 2, routeMode: "min_hops_exit", label: "Market Square" }),
    Object.freeze({ level: 5, villagerCount: 14, sends: 6, lives: 3, targetCleanDeliveries: 3, targetTraitors: 2, minHops: 4, suggestionsPerVillager: 3, routeMode: "min_hops_exit", label: "Lantern Ward" }),
    Object.freeze({ level: 6, villagerCount: 16, sends: 7, lives: 3, targetCleanDeliveries: 3, targetTraitors: 2, minHops: 4, suggestionsPerVillager: 3, routeMode: "min_hops_exit", label: "Harbor Town" }),
    Object.freeze({ level: 7, villagerCount: 18, sends: 7, lives: 3, targetCleanDeliveries: 3, targetTraitors: 3, minHops: 4, suggestionsPerVillager: 3, routeMode: "min_hops_exit", label: "Clocktower District" }),
    Object.freeze({ level: 8, villagerCount: 20, sends: 7, lives: 3, targetCleanDeliveries: 3, targetTraitors: 3, minHops: 4, suggestionsPerVillager: 3, routeMode: "min_hops_exit", label: "High Watch" }),
    Object.freeze({ level: 9, villagerCount: 22, sends: 8, lives: 3, targetCleanDeliveries: 3, targetTraitors: 3, minHops: 5, suggestionsPerVillager: 3, routeMode: "min_hops_exit", label: "Grand Borough" }),
    Object.freeze({ level: 10, villagerCount: 24, sends: 8, lives: 3, targetCleanDeliveries: 4, targetTraitors: 4, minHops: 5, suggestionsPerVillager: 3, routeMode: "min_hops_exit", label: "Crown Citadel" })
]);

const TOTAL_CAMPAIGN_LEVELS = LEVEL_CONFIGS.length;

function getLevelConfig(level = 1) {
    if (!Number.isInteger(level) || level < 1) {
        throw new RangeError("Level must be an integer >= 1.");
    }

    if (level <= LEVEL_CONFIGS.length) {
        return LEVEL_CONFIGS[level - 1];
    }

    const last = LEVEL_CONFIGS[LEVEL_CONFIGS.length - 1];
    return Object.freeze({
        ...last,
        level,
        label: `Endless Town ${level}`
    });
}

// ================================================
// GATEWAYS, ROTATING EXITS & WINNABILITY
// ================================================

function buildGateways(villagers, rng, routeMode = "min_hops_exit") {
    const ids = villagers.map(v => v.id);

    if (routeMode === "n_minus_1") {
        return {
            senderConnectsTo: [...ids],
            receiverAcceptsFrom: [...ids]
        };
    }

    const exitCount = Math.max(3, Math.min(ids.length, Math.round(ids.length / 3)));
    const exits = shuffleArray(ids, rng).slice(0, exitCount);

    return {
        senderConnectsTo: [...ids],
        receiverAcceptsFrom: exits
    };
}

function rotateExits(villagers, currentExits = [], options = {}, rng = Math.random) {
    const active = getActiveVillagers(villagers);
    if (active.length === 0) return [];

    const desiredCount = Math.max(2, Math.min(active.length, Math.round(villagers.length / 3)));
    const currentSet = new Set(currentExits);

    const nonCurrent = shuffleArray(
        active.filter(v => !currentSet.has(v.id)).map(v => v.id),
        rng
    );
    const remainingCurrent = shuffleArray(
        active.filter(v => currentSet.has(v.id)).map(v => v.id),
        rng
    );

    const candidateExits = [...nonCurrent, ...remainingCurrent].slice(0, desiredCount);

    if (
        getValidStarterIds(villagers, {
            ...options,
            routeMode: "min_hops_exit",
            receiverAcceptsFrom: candidateExits
        }).length > 0
    ) {
        return candidateExits;
    }

    return currentExits.filter(id => active.some(v => v.id === id));
}

function canLevelContinue(villagers, options = {}) {
    const activeCount = getActiveVillagers(villagers).length;
    if (activeCount === 0) return false;
    if (activeCount === 1) return true;

    const routeMode = options.routeMode || "min_hops_exit";
    if (routeMode === "min_hops_exit") {
        return getValidStarterIds(villagers, options).length > 0;
    }

    return getRequiredHopCount(villagers) >= 2 && getValidStarterIds(villagers, options).length > 0;
}

// ================================================
// LEVEL INITIALIZATION
// ================================================

function createLevel(level = 1, options = {}) {
    const baseConfig = getLevelConfig(level);
    const routeMode =
        options.routeMode === "n_minus_1" ? "n_minus_1" : "min_hops_exit";
    const isClassic = routeMode === "n_minus_1";

    const targetCleanDeliveries = isClassic ? 1 : baseConfig.targetCleanDeliveries;
    const targetTraitors = isClassic ? 1 : baseConfig.targetTraitors;
    const minHops = isClassic ? Math.max(1, baseConfig.villagerCount - 1) : baseConfig.minHops;
    const suggestionsPerVillager = isClassic ? 1 : baseConfig.suggestionsPerVillager;

    const config = Object.freeze({
        ...baseConfig,
        routeMode,
        targetCleanDeliveries,
        targetTraitors,
        minHops,
        suggestionsPerVillager
    });
    const baseSeed = Number.isInteger(options.seed) ? options.seed : Date.now();
    const startingScore = Number(options.startingScore) || 0;

    let chosenSeed = baseSeed >>> 0;
    let villagers = [];
    let gateways = null;
    let villain = null;

    for (let attempt = 0; attempt < 25; attempt++) {
        const attemptSeed = (baseSeed + attempt * 7919) >>> 0;
        const rng = createRng(attemptSeed);

        villagers = generateVillagers(config.villagerCount, {
            seed: attemptSeed,
            suggestionsPerVillager: config.suggestionsPerVillager
        });
        gateways = buildGateways(villagers, rng, config.routeMode);
        villain = pickVillain(villagers, { rng });

        if (
            villain &&
            canLevelContinue(villagers, {
                routeMode: config.routeMode,
                minHops: config.minHops,
                receiverAcceptsFrom: gateways.receiverAcceptsFrom
            })
        ) {
            chosenSeed = attemptSeed;
            break;
        }
    }

    if (
        !villain ||
        !canLevelContinue(villagers, {
            routeMode: config.routeMode,
            minHops: config.minHops,
            receiverAcceptsFrom: gateways.receiverAcceptsFrom
        })
    ) {
        throw new Error(`Failed to initialize winnable level ${level}.`);
    }

    const messageRng = createRng(chosenSeed ^ 0x9e3779b9);
    const currentMessage = pickMessage({
        rng: messageRng,
        villainTrait: villain.trait
    });

    return {
        level: config.level,
        routeMode: config.routeMode,
        minHops: config.minHops,
        config,
        seed: chosenSeed,
        villagers,
        senderConnectsTo: gateways.senderConnectsTo,
        receiverAcceptsFrom: gateways.receiverAcceptsFrom,
        villainId: villain.id,
        targetTraitors: config.targetTraitors,
        traitorsRemaining: config.targetTraitors,
        banishedVillain: null,
        banishedVillains: [],
        safeVillagerIds: [],
        currentMessage,
        sendsLeft: config.sends,
        maxSends: config.sends,
        lives: config.lives,
        maxLives: config.lives,
        cleanDeliveries: 0,
        targetCleanDeliveries: config.targetCleanDeliveries,
        score: startingScore,
        levelScore: 0,
        villainsCaught: 0,
        innocentsEliminated: 0,
        status: "playing",
        endReason: null,
        canAccuse: false,
        clueHistory: []
    };
}

export {
    LEVEL_CONFIGS,
    TOTAL_CAMPAIGN_LEVELS,
    getLevelConfig,
    buildGateways,
    rotateExits,
    canLevelContinue,
    createLevel
};
