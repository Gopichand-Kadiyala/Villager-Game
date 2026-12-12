import Phaser from "phaser";
import { soundEngine } from "../audio/soundEngine.js";

export const PALETTE = Object.freeze({
    bgDeep: 0x060d1c,
    bgPanel: 0x0e192d,
    bgCard: 0x13223b,
    borderSoft: 0x334155,
    cyan: 0x38bdf8,
    cyanBright: 0x22d3ee,
    emerald: 0x34d399,
    emeraldDark: 0x064e3b,
    amber: 0xfbbf24,
    crimson: 0xf87171,
    crimsonDark: 0x7f1d1d,
    purple: 0xa78bfa,
    textMain: "#f1f5f9",
    textMuted: "#94a3b8",
    textGold: "#fde68a",
    textCyan: "#7dd3fc",
    textGreen: "#6ee7b7",
    textRed: "#fca5a5"
});

export const FONT_FAMILY = "Inter, system-ui, -apple-system, sans-serif";

export const VILLAGER_NAMES = Object.freeze([
    "Ana", "Ben", "Clara", "Milo", "Nora", "Sam", "Iris", "Owen",
    "Lena", "Theo", "Maya", "Leo", "Rosa", "Eli", "Juno", "Hugo",
    "Vera", "Finn", "Cora", "Jude", "Tessa", "Arlo", "Wren", "Soren",
    "Ivy", "Bram", "Dahlia", "Ezra", "Freya", "Gideon", "Hazel", "Julian",
    "Kira", "Lucian", "Maren", "Nolan", "Opal", "Percy", "Quinn", "Rowan",
    "Sylvie", "Tobias", "Una", "Victor", "Willow", "Xander", "Yara", "Zane",
    "Ada", "Basil", "Celeste", "Dorian", "Esme", "Felix", "Greta", "Harlan",
    "Ines", "Jasper", "Kaia", "Lyle", "Mira", "Nico", "Olive", "Phineas",
    "Rhea", "Silas", "Thalia", "Ursa", "Vance", "Willa", "Zeke", "Alba",
    "Beck", "Cleo", "Dante", "Elodie", "Flora", "Gavin", "Heidi", "Ivor",
    "June", "Kellan", "Lark", "Magnus", "Nell", "Orson", "Petra", "Quentin",
    "Remy", "Sabine", "Taro", "Ulric", "Valen", "Wynne", "Zora", "Ansel",
    "Bryn", "Cassian", "Delia", "Emrys"
]);

export const TRAIT_DETAILS = Object.freeze({
    honest: { label: "Honest", clue: "Passes text unchanged (never the traitor)", example: "Free bread at noon" },
    forgetful: { label: "Forgetful", clue: "Drops the last word", example: "Free bread at" },
    exaggerator: { label: "Exaggerator", clue: 'Prepends "Extremely important:"', example: "Extremely important: Free bread at noon" },
    confused: { label: "Confused", clue: "Swaps the two middle words", example: "Free at bread noon" },
    whisperer: { label: "Whisperer", clue: "Turns everything lowercase", example: "free bread at noon" },
    repeater: { label: "Repeater", clue: "Repeats the last word at the end", example: "Free bread at noon noon" },
    shortener: { label: "Shortener", clue: "Keeps only the first half of words", example: "Free bread" },
    storyteller: { label: "Storyteller", clue: 'Starts with "Once upon a time,"', example: "Once upon a time, Free bread at noon" },
    reverser: { label: "Reverser", clue: "Reverses the word order", example: "noon at bread Free" },
    doubter: { label: "Doubter", clue: 'Starts with "I am not sure, but"', example: "I am not sure, but Free bread at noon" },
    optimist: { label: "Optimist", clue: 'Starts with "Thankfully,"', example: "Thankfully, Free bread at noon" },
    pessimist: { label: "Pessimist", clue: 'Starts with "Unfortunately,"', example: "Unfortunately, Free bread at noon" },
    grammarExpert: { label: "Grammar Expert", clue: "Capitalizes and adds a period", example: "Free bread at noon." },
    lazy: { label: "Lazy", clue: "Drops roughly the last third of words", example: "Free bread at" },
    emotional: { label: "Emotional", clue: "ALL CAPS with an exclamation mark", example: "FREE BREAD AT NOON!" },
    echo: { label: "Echo", clue: 'Repeats the message after "..."', example: "Free bread at noon ... Free bread at noon" },
    secretKeeper: { label: "Secret Keeper", clue: "Replaces middle word with [REDACTED]", example: "Free bread [REDACTED] noon" },
    trickster: { label: "Trickster", clue: "Swaps the first and last words", example: "noon bread at Free" },
    translator: { label: "Translator", clue: "Converts the message into Morse code", example: "..-. .-. . . / ..." },
    polite: { label: "Polite", clue: 'Starts with "Please note that"', example: "Please note that Free bread at noon" },
    stutterer: { label: "Stutterer", clue: "Repeats the first word at the start", example: "Free Free bread at noon" },
    hesitant: { label: "Hesitant", clue: 'Starts with "Um..."', example: "Um... Free bread at noon" },
    questioner: { label: "Questioner", clue: "Turns the message into a question", example: "Free bread at noon?" },
    dramatic: { label: "Dramatic", clue: 'Ends the message with "..."', example: "Free bread at noon..." },
    literalist: { label: "Literalist", clue: "Wraps the message in quotes", example: '"Free bread at noon"' },
    rumorMonger: { label: "Rumor Monger", clue: 'Starts with "I heard a rumour that"', example: "I heard a rumour that Free bread at noon" },
    vowelDropper: { label: "Vowel Dropper", clue: "Strips every vowel (a, e, i, o, u)", example: "Fr brd t nn" },
    scrambler: { label: "Scrambler", clue: "Reverses inner letters of long words", example: "Free baerd at noon" },
    punctuationFanatic: { label: "Punctuation Fanatic", clue: 'Appends "!!!" to the end', example: "Free bread at noon!!!" },
    abbreviator: { label: "Abbreviator", clue: "Reduces each word to its initial", example: "F. b. a. n" },
    headlineWriter: { label: "Headline Writer", clue: "Title-cases every word", example: "Free Bread At Noon" },
    reassurer: { label: "Reassurer", clue: 'Starts with "Don\'t worry,"', example: "Don't worry, Free bread at noon" },
    warningGiver: { label: "Warning Giver", clue: 'Starts with "Warning:"', example: "Warning: Free bread at noon" },
    censor: { label: "Censor", clue: "Replaces every 2nd word with [CENSORED]", example: "Free [CENSORED] at [CENSORED]" },
    bulletizer: { label: "Bulletizer", clue: "Turns each word into a bullet line", example: "• Free / • bread / ..." }
});

export function getVillagerDisplayName(villagerId, index) {
    if (index >= 0 && index < VILLAGER_NAMES.length) {
        return VILLAGER_NAMES[index];
    }
    return villagerId;
}

export function getTraitInfo(traitId) {
    return (
        TRAIT_DETAILS[traitId] || {
            label: traitId,
            clue: "Unknown trait behavior",
            example: ""
        }
    );
}

export function ensureGlowTexture(scene) {
    if (scene.textures.exists("glow-dot")) return;

    const canvas = scene.textures.createCanvas("glow-dot", 32, 32);
    const ctx = canvas.getContext();
    const grad = ctx.createRadialGradient(16, 16, 1, 16, 16, 16);
    grad.addColorStop(0, "rgba(255, 255, 255, 1)");
    grad.addColorStop(0.45, "rgba(255, 255, 255, 0.55)");
    grad.addColorStop(1, "rgba(255, 255, 255, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 32, 32);
    canvas.refresh();
}

export function drawBackdropGrid(scene, width, height) {
    const bg = scene.add.graphics().setDepth(-20);
    bg.lineStyle(1, 0x1e293b, 0.35);
    for (let x = 32; x < width; x += 48) {
        bg.lineBetween(x, 0, x, height);
    }
    for (let y = 32; y < height; y += 48) {
        bg.lineBetween(0, y, width, y);
    }
    return bg;
}

export function createRoundedPanel(scene, x, y, width, height, opts = {}) {
    const {
        fill = PALETTE.bgPanel,
        alpha = 0.94,
        stroke = PALETTE.borderSoft,
        strokeWidth = 1.5,
        radius = 14
    } = opts;

    const g = scene.add.graphics();
    g.fillStyle(fill, alpha);
    g.fillRoundedRect(x - width / 2, y - height / 2, width, height, radius);
    if (strokeWidth > 0) {
        g.lineStyle(strokeWidth, stroke, 0.9);
        g.strokeRoundedRect(x - width / 2, y - height / 2, width, height, radius);
    }
    return g;
}

export function createButton(scene, x, y, width, height, label, opts = {}) {
    const {
        fill = 0x0284c7,
        hoverFill = 0x0ea5e9,
        stroke = PALETTE.cyan,
        textColor = "#f8fafc",
        fontSize = "16px",
        radius = 11,
        disabled = false,
        onClick = null
    } = opts;

    const container = scene.add.container(x, y);
    const bg = scene.add.graphics();
    const text = scene.add
        .text(0, 0, label, {
            fontFamily: FONT_FAMILY,
            fontSize,
            fontStyle: "bold",
            color: textColor
        })
        .setOrigin(0.5);

    const state = { disabled, fill, hoverFill, stroke };

    const redraw = (isHover = false) => {
        bg.clear();
        const activeFill = state.disabled ? 0x1e293b : isHover ? state.hoverFill : state.fill;
        const activeStroke = state.disabled ? 0x334155 : state.stroke;
        bg.fillStyle(activeFill, state.disabled ? 0.55 : 0.96);
        bg.fillRoundedRect(-width / 2, -height / 2, width, height, radius);
        bg.lineStyle(1.8, activeStroke, state.disabled ? 0.45 : 0.9);
        bg.strokeRoundedRect(-width / 2, -height / 2, width, height, radius);
        text.setAlpha(state.disabled ? 0.45 : 1);
    };

    redraw(false);

    const hit = scene.add
        .rectangle(0, 0, width, height, 0x000000, 0)
        .setInteractive({ useHandCursor: !disabled });

    hit.on("pointerover", () => {
        if (state.disabled) return;
        redraw(true);
        scene.tweens.add({ targets: container, scale: 1.035, duration: 90, ease: "Sine.easeOut" });
    });

    hit.on("pointerout", () => {
        redraw(false);
        scene.tweens.add({ targets: container, scale: 1, duration: 90, ease: "Sine.easeOut" });
    });

    hit.on("pointerdown", () => {
        if (state.disabled) return;
        soundEngine.playClick();
        scene.tweens.add({
            targets: container,
            scale: 0.96,
            duration: 60,
            yoyo: true,
            onComplete: () => {
                if (onClick) onClick();
            }
        });
    });

    container.add([bg, text, hit]);

    container.setDisabled = nextDisabled => {
        state.disabled = Boolean(nextDisabled);
        if (hit.input) {
            hit.input.cursor = state.disabled ? "default" : "pointer";
        }
        redraw(false);
    };

    container.setLabel = nextLabel => {
        text.setText(nextLabel);
    };

    container.setColors = ({ fill: f, hoverFill: hf, stroke: s }) => {
        if (f !== undefined) state.fill = f;
        if (hf !== undefined) state.hoverFill = hf;
        if (s !== undefined) state.stroke = s;
        redraw(false);
    };

    return container;
}

export function drawArrow(g, p1, p2, color, alpha, width, curveOffset = 14) {
    const mx = (p1.x + p2.x) / 2;
    const my = (p1.y + p2.y) / 2;
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const cx = mx + nx * curveOffset;
    const cy = my + ny * curveOffset;

    const curve = new Phaser.Curves.QuadraticBezier(
        new Phaser.Math.Vector2(p1.x, p1.y),
        new Phaser.Math.Vector2(cx, cy),
        new Phaser.Math.Vector2(p2.x, p2.y)
    );

    g.lineStyle(width, color, alpha);
    curve.draw(g, 20);

    const tip = curve.getPoint(0.76);
    const tangent = curve.getTangent(0.76);
    const angle = Math.atan2(tangent.y, tangent.x);
    const headLen = width >= 2.5 ? 9.5 : 7;

    g.fillStyle(color, alpha);
    g.fillTriangle(
        tip.x + Math.cos(angle) * headLen,
        tip.y + Math.sin(angle) * headLen,
        tip.x + Math.cos(angle + 2.5) * headLen * 0.78,
        tip.y + Math.sin(angle + 2.5) * headLen * 0.78,
        tip.x + Math.cos(angle - 2.5) * headLen * 0.78,
        tip.y + Math.sin(angle - 2.5) * headLen * 0.78
    );
}

// Computes exact oval positions along the 1-to-1 villager cycle
// so VillageScene and TransmissionScene share identical coordinates.
export function computeVillageLayout(villagers, centerX = 640, centerY = 368) {
    const positions = new Map();
    const n = villagers.length;
    if (n === 0) return positions;

    const byId = new Map(villagers.map(v => [v.id, v]));
    const ordered = [];
    const visited = new Set();
    let current = villagers[0];

    while (ordered.length < n) {
        if (!current || visited.has(current.id)) {
            current = villagers.find(v => !visited.has(v.id));
            if (!current) break;
        }
        visited.add(current.id);
        ordered.push(current);
        const nextId = current.suggests?.[0];
        current = nextId ? byId.get(nextId) : null;
    }

    if (n <= 20) {
        const rx = n <= 8 ? 310 : n <= 14 ? 345 : 375;
        const ry = n <= 8 ? 168 : 178;
        ordered.forEach((v, idx) => {
            const angle = -Math.PI / 2 + (idx / n) * Math.PI * 2;
            positions.set(v.id, {
                x: centerX + Math.cos(angle) * rx,
                y: centerY + Math.sin(angle) * ry
            });
        });
    } else {
        const outerCount = Math.ceil(n * 0.6);
        const innerCount = n - outerCount;
        ordered.forEach((v, idx) => {
            if (idx < outerCount) {
                const angle = -Math.PI / 2 + (idx / outerCount) * Math.PI * 2;
                positions.set(v.id, {
                    x: centerX + Math.cos(angle) * 395,
                    y: centerY + Math.sin(angle) * 188
                });
            } else {
                const innerIdx = idx - outerCount;
                const angle = -Math.PI / 2 + (innerIdx / innerCount) * Math.PI * 2;
                positions.set(v.id, {
                    x: centerX + Math.cos(angle) * 225,
                    y: centerY + Math.sin(angle) * 106
                });
            }
        });
    }

    return positions;
}
