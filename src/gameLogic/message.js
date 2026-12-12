import { applyTrait, isValidTrait } from "./traits.js";
import { createRng, shuffleArray } from "./random.js";

// ================================================
// MESSAGE POOL
// ================================================

// Every message has >= 4 words, mixed case, vowels, no trailing punctuation,
// distinct boundary/middle words, and at least one >=4-char word with
// non-palindromic interior letters so all 34 corrupting traits mutate it.
const MESSAGE_POOL = Object.freeze([
    "Free bread at noon",
    "Meet near the old oak",
    "Bring lanterns before dark",
    "Fresh apples at the market",
    "Guard the eastern stone gate",
    "Rain expected over the valley",
    "Harvest festival begins tomorrow",
    "Ring the copper bell twice",
    "Repair the wooden river bridge",
    "Send horses toward the ridge",
    "Bake warm loaves for travelers",
    "Watch the harbor lighthouse tonight",
    "Store silver grain in cellars",
    "Follow the northern pine trail",
    "Deliver clean water to bakers",
    "Keep the iron forge burning",
    "Gather herbs near green cliffs",
    "Cross the narrow stone ford",
    "Meet the captain after dusk",
    "Carry wool blankets to camp",
    "Lock the granary doors early",
    "Check the southern watchtower signal",
    "Share sweet honey with neighbors",
    "Light the courtyard torches now",
    "Open the western orchard gate",
    "Bring fresh firewood before dusk",
    "Clean the village fountain today",
    "Load salted fish onto carts",
    "Count the silver coins twice",
    "Move sheep away from cliffs",
    "Mend the broken windmill sails",
    "Stack dry timber behind barns",
    "Sound the horn at sunrise",
    "Paint the ferry boat blue",
    "Clear fallen branches off paths",
    "Bring warm cider to guards",
    "Weigh the barley sacks carefully",
    "Inspect the stone dam wall",
    "Send scouts along muddy creeks",
    "Hang bright banners above stalls",
    "Boil spring water for tea",
    "Guard the spice crates overnight",
    "Sharpen iron tools before harvest",
    "Leave dry boots near hearths",
    "Guide lost merchants toward town",
    "Tie the fishing boats tightly",
    "Sweep ash from brick ovens",
    "Trade salted butter for cloth",
    "Search hollow trees near meadows",
    "Keep extra candles inside shelters",
    "Unlock the silver vault quietly",
    "Deliver fresh milk before dawn",
    "Watch dark clouds over hills",
    "Fetch sturdy ropes from storage",
    "Carry heavy baskets across bridges",
    "Mark safe trails with chalk",
    "Feed hungry horses after patrol",
    "Cover grain wagons before rain",
    "Raise the harbor signal flag",
    "Collect smooth pebbles near streams",
    "Send urgent letters by courier",
    "Check every lock before midnight",
    "Roast chestnuts near warm embers",
    "Follow bright stars home tonight",
    "Keep quiet near sleeping hounds",
    "Pack winter cloaks in trunks",
    "Trim wild vines along fences",
    "Meet the mason near quarries",
    "Deliver sealed scrolls to elders",
    "Wait beside the stone archway",
    "Test the brass compass needle",
    "Hide spare keys under stones",
    "Meet me near the garden",
    "Save the sweetest roses tonight",
    "Your smile brightens the valley",
    "Walk with me at sunset",
    "Wait by the quiet river",
    "Bring your warm laughter soon",
    "My heart waits for tonight",
    "Dance beneath silver stars later",
    "Picked fresh daisies for you",
    "Leave a ribbon by windows",
    "Keep my secret note safe",
    "Meet behind the willow trees",
    "Wrote sweet poems this morning",
    "Share warm pastries at twilight",
    "Watch fireflies glow near meadows",
    "Bring your bright smile soon",
    "Meet under glowing village lanterns",
    "Save one dance for midnight",
    "Think of me before sunrise",
    "Bring sweet berries after chores",
    "Walk along quiet orchard paths",
    "Wait beside the wooden fountain",
    "Hold my hand near cliffs",
    "Keep this flower in books",
    "Count silver stars with me",
    "Send your sweetest reply quickly",
    "Meet near fragrant jasmine vines",
    "Bring warm tea for two"
]);

// ================================================
// PUBLIC FUNCTIONS
// ================================================

function getMessagePool() {
    return [...MESSAGE_POOL];
}

function willTraitMutateMessage(message, traitId) {
    if (typeof message !== "string" || !isValidTrait(traitId)) {
        return false;
    }

    return applyTrait(message, traitId) !== message;
}

// Picks a dispatch message.
// options.seed (optional integer): deterministic selection.
// options.rng (optional function): custom RNG function.
// options.previousMessage (optional string): avoid repeating the last message.
// options.villainTrait (optional string): ensure the villain's trait visibly changes it.
function pickMessage(options = {}) {
    const {
        seed,
        rng,
        previousMessage = null,
        villainTrait = null
    } = options;

    if (seed !== undefined && !Number.isInteger(seed)) {
        throw new TypeError("Seed must be an integer.");
    }

    if (rng !== undefined && typeof rng !== "function") {
        throw new TypeError("RNG must be a function.");
    }

    if (
        villainTrait !== null &&
        villainTrait !== undefined &&
        !isValidTrait(villainTrait)
    ) {
        throw new Error(`Unknown trait: ${villainTrait}`);
    }

    const generator = seed !== undefined ? createRng(seed) : rng || Math.random;
    const shuffled = shuffleArray(MESSAGE_POOL, generator);

    const candidates = shuffled.filter(msg => {
        if (msg === previousMessage) return false;
        if (villainTrait && villainTrait !== "honest") {
            return applyTrait(msg, villainTrait) !== msg;
        }
        return true;
    });

    if (candidates.length > 0) {
        return candidates[0];
    }

    // Fallback if previousMessage matched the only valid option
    const mutatingAny = shuffled.filter(
        msg => !villainTrait || villainTrait === "honest" || applyTrait(msg, villainTrait) !== msg
    );

    return mutatingAny[0] || MESSAGE_POOL[0];
}

export {
    getMessagePool,
    willTraitMutateMessage,
    pickMessage
};
