
import {
    applyTrait,
    getAvailableTraits,
    isValidTrait
} from "./src/gameLogic/traits.js";

// Test message
const message = "The treasure is hidden near the river.";

console.log("\n========== VILLAGER TRAIT TEST ==========\n");

console.log("Original message:");
console.log(message);

const traits = getAvailableTraits();

console.log("\nTotal available traits:", traits.length);

console.log("\n========== TESTING ALL TRAITS ==========\n");

traits.forEach((trait, index) => {

    try {
        const result = applyTrait(message, trait);

        console.log(`${index + 1}. ${trait}`);
        console.log("   Result:", result);
        console.log("----------------------------------------");

    } catch (error) {
        console.error(`Error in ${trait}:`, error.message);
    }

});

// Validate trait count
console.log("\n========== VALIDATION ==========\n");

console.log(
    "Exactly 35 traits:",
    traits.length === 35
);

console.log(
    "Honest trait valid:",
    isValidTrait("honest")
);

console.log(
    "Translator trait valid:",
    isValidTrait("translator")
);

console.log(
    "Unknown trait invalid:",
    !isValidTrait("unknown")
);

// Test invalid input
try {
    applyTrait(123, "honest");
} catch (error) {
    console.log("\nInvalid input handled:", error.message);
}

console.log("\n========== TEST COMPLETED ==========\n");
