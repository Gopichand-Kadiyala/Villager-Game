import { applyTrait } from "./traits.js";
import { getActiveVillagers, getVillagerById, isValidRoute } from "./villagers.js";
import { isVillain } from "./villain.js";

// ================================================
// CHAIN & ROUTE HELPERS
// ================================================

function traceLongestChainFrom(villagers, startVillagerId) {
    if (typeof startVillagerId !== "string") return [];

    const byId = new Map(villagers.map(v => [v.id, v]));
    const start = byId.get(startVillagerId);
    if (!start || start.isEliminated) return [];

    const chain = [startVillagerId];
    const seen = new Set(chain);

    while (true) {
        const current = byId.get(chain[chain.length - 1]);
        const nextId = current?.suggests?.find(id => {
            const candidate = byId.get(id);
            return candidate && !candidate.isEliminated && !seen.has(id);
        });

        if (!nextId) break;
        seen.add(nextId);
        chain.push(nextId);
    }

    return chain;
}

function getRequiredHopCount(villagers) {
    const active = getActiveVillagers(villagers);
    const n = active.length;

    if (n <= 1) return n;

    const target = n - 1;
    let maxChain = 0;

    for (const v of active) {
        const len = traceLongestChainFrom(villagers, v.id).length;
        if (len >= target) {
            return target;
        }
        if (len > maxChain) {
            maxChain = len;
        }
    }

    return maxChain;
}

function getEffectiveMinHops(villagers, gateways = {}) {
    const activeCount = getActiveVillagers(villagers).length;
    if (activeCount <= 1) return activeCount;
    const requested = Number.isInteger(gateways?.minHops) ? gateways.minHops : 2;
    return Math.min(activeCount, Math.max(2, requested));
}

function extendRouteToExit(villagers, currentRoute, receiverAcceptsFrom = [], minHops = 2) {
    if (!Array.isArray(currentRoute) || currentRoute.length === 0) return null;

    const byId = new Map(villagers.map(v => [v.id, v]));
    const exits = new Set(receiverAcceptsFrom);
    const activeCount = getActiveVillagers(villagers).length;
    const effectiveMin = activeCount >= 2 ? Math.min(activeCount, Math.max(2, minHops)) : 1;

    // Validate prefix
    if (!isValidRoute(villagers, currentRoute)) return null;

    const queue = [{ path: [...currentRoute], seen: new Set(currentRoute) }];
    let expanded = 0;
    let foundRoute = null;

    while (queue.length > 0 && expanded < 500) {
        const { path, seen } = queue.shift();
        expanded += 1;
        const lastId = path[path.length - 1];

        if (path.length >= effectiveMin && exits.has(lastId)) {
            foundRoute = path;
            break;
        }

        const current = byId.get(lastId);
        if (!current) continue;

        for (const nextId of current.suggests || []) {
            const candidate = byId.get(nextId);
            if (!candidate || candidate.isEliminated || seen.has(nextId)) continue;
            const nextSeen = new Set(seen);
            nextSeen.add(nextId);
            queue.push({ path: [...path, nextId], seen: nextSeen });
        }
    }

    if (!foundRoute) {
        return null;
    }

    const routeSet = new Set(foundRoute);
    const skippedVillagers = getActiveVillagers(villagers).filter(v => !routeSet.has(v.id));

    return { route: foundRoute, skippedVillagers };
}

function buildRouteFromStarter(villagers, startVillagerId, options = {}) {
    const routeMode = options.routeMode || "min_hops_exit";

    if (routeMode === "min_hops_exit") {
        return extendRouteToExit(
            villagers,
            [startVillagerId],
            options.receiverAcceptsFrom || [],
            getEffectiveMinHops(villagers, options)
        );
    }

    const required = getRequiredHopCount(villagers);
    if (required === 0) return null;

    const chain = traceLongestChainFrom(villagers, startVillagerId);
    if (chain.length < required) {
        return null;
    }

    const route = chain.slice(0, required);
    const routeSet = new Set(route);
    const skippedVillagers = getActiveVillagers(villagers).filter(v => !routeSet.has(v.id));

    return { route, skippedVillagers };
}

function getValidStarterIds(villagers, options = {}) {
    const active = getActiveVillagers(villagers);
    if (active.length === 0) return [];

    return active
        .filter(v => buildRouteFromStarter(villagers, v.id, options) !== null)
        .map(v => v.id);
}

// ================================================
// ROUTE VALIDATION
// ================================================

function validateTransmissionRoute(villagers, route, gateways = {}) {
    if (!Array.isArray(route) || route.length === 0) {
        return { valid: false, reason: "Route must include at least one villager." };
    }

    const routeMode = gateways.routeMode || "min_hops_exit";

    if (routeMode === "min_hops_exit") {
        const minAllowed = getEffectiveMinHops(villagers, gateways);
        if (route.length < minAllowed) {
            return {
                valid: false,
                reason: `Route must pass through at least ${minAllowed} villagers before reaching Receiver.`
            };
        }

        if (
            Array.isArray(gateways.receiverAcceptsFrom) &&
            !gateways.receiverAcceptsFrom.includes(route[route.length - 1])
        ) {
            return {
                valid: false,
                reason: "Last villager must be a green Receiver exit."
            };
        }
    } else {
        const requiredHops = Number.isInteger(gateways.requiredHops)
            ? gateways.requiredHops
            : getRequiredHopCount(villagers);
        const minAllowed = Math.max(1, requiredHops);

        if (route.length < minAllowed) {
            return {
                valid: false,
                reason: `Route must cover ${minAllowed} villagers (skipping 1 suspect).`
            };
        }
    }

    if (!isValidRoute(villagers, route)) {
        return {
            valid: false,
            reason: "Route must follow active villager links without repeating."
        };
    }

    return { valid: true, reason: null };
}

function findAutoRouteToReceiver(villagers, startVillagerId, receiverAcceptsFrom = [], options = {}) {
    const built = buildRouteFromStarter(villagers, startVillagerId, {
        ...options,
        receiverAcceptsFrom
    });
    return built ? built.route : null;
}

// ================================================
// MESSAGE TRANSMISSION
// ================================================

function transmitMessage(villagers, route, message, villainId, gateways = {}) {
    if (typeof message !== "string" || message.trim().length === 0) {
        throw new TypeError("Message must be a non-empty string.");
    }

    const check = validateTransmissionRoute(villagers, route, gateways);
    if (!check.valid) {
        throw new Error(check.reason);
    }

    let hitVillain = false;
    let arrivedMessage = message;

    if (villainId) {
        const culpritOnRoute = route.find(id => isVillain(villainId, id));
        if (culpritOnRoute) {
            const villain = getVillagerById(villagers, culpritOnRoute);
            if (!villain.isEliminated) {
                hitVillain = true;
                arrivedMessage = applyTrait(message, villain.trait);
            }
        }
    }

    const routeSet = new Set(route);
    const skippedVillagerIds = getActiveVillagers(villagers)
        .filter(v => !routeSet.has(v.id))
        .map(v => v.id);

    return {
        originalMessage: message,
        arrivedMessage,
        corrupted: arrivedMessage !== message,
        hitVillain,
        route: [...route],
        skippedVillagerIds
    };
}

// Heals outgoing links after a rightful traitor elimination (A -> B -> C becomes A -> C).
function bridgeVillagerConnections(villagers, eliminatedId) {
    const byId = new Map(villagers.map(v => [v.id, v]));
    const eliminated = byId.get(eliminatedId);
    if (!eliminated) return villagers;

    // Walk forward from the eliminated villager to find the nearest active successor
    let successorId = null;
    let cursor = eliminated;
    const seen = new Set([eliminatedId]);

    while (cursor) {
        const nextId = cursor.suggests?.find(id => !seen.has(id));
        if (!nextId) break;
        seen.add(nextId);
        const candidate = byId.get(nextId);
        if (!candidate) break;
        if (!candidate.isEliminated) {
            successorId = candidate.id;
            break;
        }
        cursor = candidate;
    }

    return villagers.map(v => {
        if (v.isEliminated || !v.suggests.includes(eliminatedId)) {
            return v;
        }

        const updatedSuggests = v.suggests
            .map(id => (id === eliminatedId ? successorId : id))
            .filter(id => id && id !== v.id);

        return {
            ...v,
            suggests: Object.freeze([...new Set(updatedSuggests)])
        };
    });
}

export {
    traceLongestChainFrom,
    getRequiredHopCount,
    getEffectiveMinHops,
    extendRouteToExit,
    buildRouteFromStarter,
    getValidStarterIds,
    validateTransmissionRoute,
    findAutoRouteToReceiver,
    transmitMessage,
    bridgeVillagerConnections
};
