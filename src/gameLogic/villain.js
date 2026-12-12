import { getActiveVillagers, getVillagerById } from "./villagers.js";
import { createRng, shuffleArray } from "./random.js";

// ================================================
// VILLAIN SELECTION
// ================================================

// Returns active villagers eligible to be the villain.
// Honest villagers can never be villains. When previousTrait is provided,
// villagers with a different trait are preferred so a respawned villain
// brings a new clue pattern.
function getEligibleVillains(villagers, previousTrait = null) {
    const activeNonHonest = getActiveVillagers(villagers).filter(
        villager => villager.trait !== "honest"
    );

    if (activeNonHonest.length === 0) {
        return [];
    }

    if (typeof previousTrait === "string" && previousTrait.length > 0) {
        const differentTrait = activeNonHonest.filter(
            villager => villager.trait !== previousTrait
        );

        if (differentTrait.length > 0) {
            return differentTrait;
        }
    }

    return activeNonHonest;
}

// Picks a villain from active, non-honest villagers.
// options.seed (optional integer): deterministic selection.
// options.rng (optional function): custom RNG function.
// options.previousTrait (optional string): avoid repeating this trait if possible.
function pickVillain(villagers, options = {}) {
    const { seed, rng, previousTrait = null } = options;

    if (seed !== undefined && !Number.isInteger(seed)) {
        throw new TypeError("Seed must be an integer.");
    }

    if (rng !== undefined && typeof rng !== "function") {
        throw new TypeError("RNG must be a function.");
    }

    const candidates = getEligibleVillains(villagers, previousTrait);

    if (candidates.length === 0) {
        throw new Error("No eligible non-honest villager available to be the villain.");
    }

    const generator = seed !== undefined ? createRng(seed) : rng || Math.random;
    const [chosen] = shuffleArray(candidates, generator);

    return chosen;
}

// ================================================
// RESPAWN & CHECKS
// ================================================

// Spawns a new villain after the current one is eliminated.
// Returns null if no non-honest active villagers remain.
function respawnVillain(villagers, previousTrait = null, options = {}) {
    const candidates = getEligibleVillains(villagers, previousTrait);

    if (candidates.length === 0) {
        return null;
    }

    return pickVillain(villagers, { ...options, previousTrait });
}

function isVillain(villainId, villagerId) {
    if (typeof villagerId !== "string" || villagerId.length === 0) {
        throw new TypeError("Villager ID must be a non-empty string.");
    }

    if (villainId === null || villainId === undefined) {
        return false;
    }

    if (typeof villainId !== "string") {
        throw new TypeError("Villain ID must be a string or null.");
    }

    return villainId === villagerId;
}

function getVillain(villagers, villainId) {
    if (villainId === null || villainId === undefined) {
        return null;
    }

    if (typeof villainId !== "string" || villainId.length === 0) {
        throw new TypeError("Villager ID must be a non-empty string.");
    }

    const villager = getVillagerById(villagers, villainId);

    if (villager.isEliminated) {
        return null;
    }

    return villager;
}

export {
    getEligibleVillains,
    pickVillain,
    respawnVillain,
    isVillain,
    getVillain
};
