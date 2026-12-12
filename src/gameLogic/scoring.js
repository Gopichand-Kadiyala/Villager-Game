// ================================================
// SCORING RULES
// ================================================

const BASE_CLEAN_POINTS = 150;
const CLEAN_LEVEL_BONUS = 30;
const REMAINING_SEND_MULTIPLIER = 20;
const EXTRA_HOP_BONUS = 15;

const BASE_VILLAIN_POINTS = 200;
const VILLAIN_LEVEL_BONUS = 35;

const CLEAR_SEND_BONUS = 40;
const CLEAR_LIFE_BONUS = 50;
const CLEAR_LEVEL_BONUS = 50;

function calculateCleanDeliveryScore({ level = 1, sendsLeft = 0, hopCount = 1 } = {}) {
    const safeLevel = Math.max(1, Number(level) || 1);
    const safeSends = Math.max(0, Number(sendsLeft) || 0);
    const safeHops = Math.max(1, Number(hopCount) || 1);

    return (
        BASE_CLEAN_POINTS +
        (safeLevel - 1) * CLEAN_LEVEL_BONUS +
        safeSends * REMAINING_SEND_MULTIPLIER +
        (safeHops - 1) * EXTRA_HOP_BONUS
    );
}

function calculateVillainCatchScore({ level = 1 } = {}) {
    const safeLevel = Math.max(1, Number(level) || 1);

    return BASE_VILLAIN_POINTS + (safeLevel - 1) * VILLAIN_LEVEL_BONUS;
}

function calculateLevelClearBonus({ level = 1, sendsLeft = 0, livesLeft = 0 } = {}) {
    const safeLevel = Math.max(1, Number(level) || 1);
    const safeSends = Math.max(0, Number(sendsLeft) || 0);
    const safeLives = Math.max(0, Number(livesLeft) || 0);

    return (
        safeSends * CLEAR_SEND_BONUS +
        safeLives * CLEAR_LIFE_BONUS +
        safeLevel * CLEAR_LEVEL_BONUS
    );
}

function calculateAccuracy({ villainsCaught = 0, innocentsEliminated = 0 } = {}) {
    const total = Math.max(0, villainsCaught) + Math.max(0, innocentsEliminated);
    if (total === 0) return 100;

    return Math.round((villainsCaught / total) * 100);
}

export {
    calculateCleanDeliveryScore,
    calculateVillainCatchScore,
    calculateLevelClearBonus,
    calculateAccuracy
};
