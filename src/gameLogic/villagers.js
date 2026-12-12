import { getAvailableTraits, isValidTrait } from "./traits.js";
import { createRng, shuffleArray, dealFromPool } from "./random.js";

const MAX_VILLAGERS = 100;
const MIN_VILLAGERS = 1;
const DEFAULT_SUGGESTIONS = 2;

// ================================================
// TRAIT POOL (validated once, when the module loads)
// ================================================

const TRAIT_POOL = Object.freeze(getAvailableTraits());

(function checkTraitPool() {
    if (TRAIT_POOL.length === 0) {
        throw new Error("No valid traits available.");
    }

    for (const trait of TRAIT_POOL) {
        if (!isValidTrait(trait)) {
            throw new Error(`Invalid trait detected: ${trait}`);
        }
    }

    if (new Set(TRAIT_POOL).size !== TRAIT_POOL.length) {
        throw new Error("Duplicate traits detected in trait pool.");
    }
})();

// ================================================
// TOWN GRAPH (who suggests whom)
// ================================================

// Every villager suggests the villagers a message can be passed to next.
// A random cycle through everyone is built first, so from any villager
// you can always reach every other villager. Extra suggestions are then
// added at random so the town has more than one route.
function buildSuggestions(ids, perVillager, rng) {
    const n = ids.length;
    const suggests = new Map(ids.map(id => [id, []]));

    if (n < 2) {
        return suggests;
    }

    const order = shuffleArray(ids, rng);

    order.forEach((id, k) => {
        suggests.get(id).push(order[(k + 1) % n]);
    });

    const target = Math.min(perVillager, n - 1);

    for (const id of ids) {
        const list = suggests.get(id);
        const candidates = shuffleArray(
            ids.filter(other => other !== id && !list.includes(other)),
            rng
        );

        while (list.length < target && candidates.length > 0) {
            list.push(candidates.pop());
        }
    }

    return suggests;
}

// ================================================
// VILLAGER GENERATION
// ================================================

// options.seed (optional integer): same seed gives the same town.
// options.suggestionsPerVillager (optional integer, 1 or more):
//   how many villagers each villager suggests (default 2).
function generateVillagers(count, options = {}) {
    if (!Number.isInteger(count)) {
        throw new TypeError("Villager count must be an integer.");
    }

    if (count < MIN_VILLAGERS || count > MAX_VILLAGERS) {
        throw new RangeError(
            `Villager count must be between ${MIN_VILLAGERS} and ${MAX_VILLAGERS}.`
        );
    }

    const { seed, suggestionsPerVillager = DEFAULT_SUGGESTIONS } = options;

    if (seed !== undefined && !Number.isInteger(seed)) {
        throw new TypeError("Seed must be an integer.");
    }

    if (!Number.isInteger(suggestionsPerVillager)) {
        throw new TypeError("Suggestions per villager must be an integer.");
    }

    if (suggestionsPerVillager < 1) {
        throw new RangeError("Suggestions per villager must be at least 1.");
    }

    const rng = seed === undefined ? Math.random : createRng(seed);
    const traitAssignments = dealFromPool(TRAIT_POOL, count, rng);
    const ids = traitAssignments.map(
        (_, index) => `villager-${String(index + 1).padStart(3, "0")}`
    );
    const suggests = buildSuggestions(ids, suggestionsPerVillager, rng);

    return traitAssignments.map((trait, index) => ({
        id: ids[index],
        trait,
        isEliminated: false,
        suggests: Object.freeze([...suggests.get(ids[index])])
    }));
}

// ================================================
// VALIDATION
// ================================================

function validateVillagers(villagers) {
    if (!Array.isArray(villagers)) {
        throw new TypeError("Expected an array of villagers.");
    }

    for (const villager of villagers) {
        if (
            !villager ||
            typeof villager !== "object" ||
            typeof villager.id !== "string" ||
            typeof villager.isEliminated !== "boolean" ||
            !isValidTrait(villager.trait) ||
            !Array.isArray(villager.suggests) ||
            !villager.suggests.every(id => typeof id === "string")
        ) {
            throw new TypeError("Invalid villager object detected.");
        }
    }
}

// ================================================
// LOOKUPS
// ================================================

function getActiveVillagers(villagers) {
    validateVillagers(villagers);

    return villagers.filter(villager => !villager.isEliminated);
}

function getVillagerById(villagers, villagerId) {
    validateVillagers(villagers);

    const villager = villagers.find(v => v.id === villagerId);

    if (!villager) {
        throw new Error(`Villager not found: ${villagerId}`);
    }

    return villager;
}

// The active villagers that this villager suggests passing the message to.
function getSuggestions(villagers, villagerId) {
    const villager = getVillagerById(villagers, villagerId);

    if (villager.isEliminated) {
        throw new Error(`Villager is eliminated: ${villagerId}`);
    }

    return villager.suggests
        .map(id => villagers.find(v => v.id === id))
        .filter(v => v && !v.isEliminated);
}

// ================================================
// ROUTES
// ================================================

// A route is valid when every villager on it is active, none repeats,
// and each villager is suggested by the one before.
function isValidRoute(villagers, route) {
    validateVillagers(villagers);

    if (!Array.isArray(route)) {
        throw new TypeError("Route must be an array of villager IDs.");
    }

    if (route.length === 0 || new Set(route).size !== route.length) {
        return false;
    }

    const byId = new Map(villagers.map(v => [v.id, v]));

    for (let i = 0; i < route.length; i++) {
        const villager = byId.get(route[i]);

        if (!villager || villager.isEliminated) {
            return false;
        }

        if (i > 0 && !byId.get(route[i - 1]).suggests.includes(route[i])) {
            return false;
        }
    }

    return true;
}

// Breadth-first search over active villagers: can a message that starts
// with any of startIds reach any of targetIds by following suggestions?
function canReach(villagers, startIds, targetIds) {
    validateVillagers(villagers);

    if (!Array.isArray(startIds) || !Array.isArray(targetIds)) {
        throw new TypeError("Start and target IDs must be arrays.");
    }

    const byId = new Map(villagers.map(v => [v.id, v]));
    const targets = new Set(targetIds);
    const seen = new Set();
    const queue = [];

    for (const id of startIds) {
        const villager = byId.get(id);

        if (villager && !villager.isEliminated && !seen.has(id)) {
            seen.add(id);
            queue.push(id);
        }
    }

    for (let head = 0; head < queue.length; head++) {
        const id = queue[head];

        if (targets.has(id)) {
            return true;
        }

        for (const next of byId.get(id).suggests) {
            const villager = byId.get(next);

            if (villager && !villager.isEliminated && !seen.has(next)) {
                seen.add(next);
                queue.push(next);
            }
        }
    }

    return false;
}

// ================================================
// STATE CHANGES
// ================================================

function eliminateVillager(villagers, villagerId) {
    validateVillagers(villagers);

    if (typeof villagerId !== "string" || villagerId.length === 0) {
        throw new TypeError("Villager ID must be a non-empty string.");
    }

    const target = villagers.find(villager => villager.id === villagerId);

    if (!target) {
        throw new Error(`Villager not found: ${villagerId}`);
    }

    if (target.isEliminated) {
        throw new Error(`Villager already eliminated: ${villagerId}`);
    }

    return villagers.map(villager =>
        villager.id === villagerId
            ? { ...villager, isEliminated: true }
            : villager
    );
}

export {
    generateVillagers,
    getActiveVillagers,
    getVillagerById,
    getSuggestions,
    isValidRoute,
    canReach,
    eliminateVillager
};
