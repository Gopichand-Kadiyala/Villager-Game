// ================================================
// SHARED RANDOMNESS HELPERS
// ================================================

// Small seeded generator (mulberry32). Same seed gives the same sequence.
function createRng(seed) {
    let state = seed >>> 0;

    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

// Fisher-Yates shuffle. Returns a new array.
function shuffleArray(array, rng = Math.random) {
    const shuffled = [...array];

    for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }

    return shuffled;
}

// Deals `count` items from `pool` like cards from a shuffled deck:
// every item is used once before any item repeats, and the same item
// never appears twice in a row across a reshuffle.
function dealFromPool(pool, count, rng = Math.random) {
    const result = [];
    let deck = [];
    let previous = null;

    for (let i = 0; i < count; i++) {
        if (deck.length === 0) {
            deck = shuffleArray(pool, rng);

            if (
                previous !== null &&
                deck.length > 1 &&
                deck[deck.length - 1] === previous
            ) {
                [deck[0], deck[deck.length - 1]] =
                    [deck[deck.length - 1], deck[0]];
            }
        }

        const item = deck.pop();

        result.push(item);
        previous = item;
    }

    return result;
}

export { createRng, shuffleArray, dealFromPool };
