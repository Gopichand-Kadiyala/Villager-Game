// ================================================
// VILLAGER - TRAIT ENGINE
// ================================================

const MAX_MESSAGE_LENGTH = 5000;


// ================================================
// HELPER FUNCTIONS
// ================================================

function validateMessage(message) {

    if (typeof message !== "string") {
        throw new TypeError("Message must be a string.");
    }

    if (message.length > MAX_MESSAGE_LENGTH) {
        throw new RangeError("Message is too long.");
    }

    return message;
}


function getWords(message) {
    return message.trim().split(/\s+/).filter(Boolean);
}


function joinWords(words) {
    return words.join(" ");
}


// ================================================
// TRAIT DEFINITIONS
// ================================================

const TRAITS = Object.freeze({

    honest: message => message,

    forgetful: message => {
        const words = getWords(message);

        return words.length <= 1
            ? message
            : joinWords(words.slice(0, -1));
    },

    exaggerator: message =>
        message.trim()
            ? `Extremely important: ${message}`
            : message,

    confused: message => {
        const words = getWords(message);

        if (words.length < 2) return message;

        const index = Math.floor(words.length / 2);

        [words[index - 1], words[index]] =
            [words[index], words[index - 1]];

        return joinWords(words);
    },

    whisperer: message => message.toLowerCase(),

    repeater: message => {
        const words = getWords(message);

        return words.length
            ? `${message} ${words[words.length - 1]}`
            : message;
    },

    shortener: message => {
        const words = getWords(message);

        return words.length <= 1
            ? message
            : joinWords(words.slice(0, Math.ceil(words.length / 2)));
    },

    storyteller: message =>
        message.trim()
            ? `Once upon a time, ${message}`
            : message,

    reverser: message =>
        joinWords(getWords(message).reverse()),

    doubter: message =>
        message.trim()
            ? `I am not sure, but ${message}`
            : message,

    optimist: message =>
        message.trim()
            ? `Thankfully, ${message}`
            : message,

    pessimist: message =>
        message.trim()
            ? `Unfortunately, ${message}`
            : message,

    grammarExpert: message => {
        const cleaned = message.trim().replace(/\s+/g, " ");

        if (!cleaned) return cleaned;

        const capitalized =
            cleaned.charAt(0).toUpperCase() + cleaned.slice(1);

        return /[.!?]$/.test(capitalized)
            ? capitalized
            : `${capitalized}.`;
    },

    lazy: message => {
        const words = getWords(message);

        return words.length <= 2
            ? message
            : joinWords(words.slice(0, Math.ceil(words.length * 0.67)));
    },

    emotional: message =>
        message.trim() ? `${message.toUpperCase()}!` : message,

    echo: message =>
        message.trim() ? `${message} ... ${message}` : message,

    secretKeeper: message => {
        const words = getWords(message);

        if (!words.length) return message;

        words[Math.floor(words.length / 2)] = "[REDACTED]";

        return joinWords(words);
    },

    trickster: message => {
        const words = getWords(message);

        if (words.length < 2) return message;

        [words[0], words[words.length - 1]] =
            [words[words.length - 1], words[0]];

        return joinWords(words);
    },

    translator: message => {

        const morse = {
            A: ".-", B: "-...", C: "-.-.",
            D: "-..", E: ".", F: "..-.",
            G: "--.", H: "....", I: "..",
            J: ".---", K: "-.-", L: ".-..",
            M: "--", N: "-.", O: "---",
            P: ".--.", Q: "--.-", R: ".-.",
            S: "...", T: "-", U: "..-",
            V: "...-", W: ".--", X: "-..-",
            Y: "-.--", Z: "--..",
            0: "-----", 1: ".----",
            2: "..---", 3: "...--",
            4: "....-", 5: ".....",
            6: "-....", 7: "--...",
            8: "---..", 9: "----."
        };

        return message.toUpperCase()
            .split("")
            .map(char =>
                char === " "
                    ? "/"
                    : morse[char] || char
            )
            .join(" ");
    },

    polite: message =>
        message.trim()
            ? `Please note that ${message}`
            : message,

    stutterer: message => {
        const words = getWords(message);

        return words.length
            ? `${words[0]} ${message}`
            : message;
    },

    hesitant: message =>
        message.trim() ? `Um... ${message}` : message,

    questioner: message => {
        const cleaned = message.trim();

        return cleaned
            ? `${cleaned.replace(/[.!?]+$/, "")}?`
            : message;
    },

    dramatic: message => {
        const cleaned = message.trim();

        return cleaned
            ? `${cleaned.replace(/[.!?]+$/, "")}...`
            : message;
    },

    literalist: message =>
        message.trim() ? `"${message}"` : message,

    rumorMonger: message =>
        message.trim()
            ? `I heard a rumour that ${message}`
            : message,

    vowelDropper: message =>
        message.replace(/[aeiou]/gi, ""),

    scrambler: message =>
        message.replace(/\b[\p{L}\p{N}]+\b/gu, word => {
            const characters = Array.from(word);

            if (characters.length <= 3) return word;

            const middle = characters.slice(1, -1).reverse();

            return [
                characters[0],
                ...middle,
                characters[characters.length - 1]
            ].join("");
        }),

    punctuationFanatic: message =>
        message.trim() ? `${message}!!!` : message,

    abbreviator: message =>
        getWords(message)
            .map(word => Array.from(word)[0])
            .join(". "),

    headlineWriter: message =>
        message.replace(/\b[\p{L}][\p{L}\p{N}]*/gu, word =>
            word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
        ),

    reassurer: message =>
        message.trim()
            ? `Don't worry, ${message}`
            : message,

    warningGiver: message =>
        message.trim()
            ? `Warning: ${message}`
            : message,

    censor: message => {
        const words = getWords(message);

        return joinWords(
            words.map((word, index) =>
                index % 2 === 1 ? "[CENSORED]" : word
            )
        );
    },

    bulletizer: message => {
        const words = getWords(message);

        return words.length
            ? words.map(word => `• ${word}`).join("\n")
            : message;
    }

});


// ================================================
// PUBLIC FUNCTIONS
// ================================================

const TRAIT_IDS = Object.freeze(Object.keys(TRAITS));


function isValidTrait(traitId) {

    return (
        typeof traitId === "string" &&
        Object.hasOwn(TRAITS, traitId.trim())
    );
}


function applyTrait(message, traitId) {

    validateMessage(message);

    if (typeof traitId !== "string") {
        throw new TypeError("Trait ID must be a string.");
    }

    // Uses isValidTrait so inherited names like "constructor" are rejected.
    if (!isValidTrait(traitId)) {
        throw new Error(`Unknown trait: ${traitId}`);
    }

    return TRAITS[traitId.trim()](message);
}


function getAvailableTraits() {
    return [...TRAIT_IDS];
}


// ================================================
// EXPORTS
// ================================================

export {
    applyTrait,
    getAvailableTraits,
    isValidTrait
};
