import Phaser from "phaser";
import { getStoredUsername } from "./api/backendApi.js";
import MenuScene from "./scenes/MenuScene.js";
import VillageScene from "./scenes/VillageScene.js";
import TransmissionScene from "./scenes/TransmissionScene.js";
import InvestigationScene from "./scenes/InvestigationScene.js";
import ResultScene from "./scenes/ResultScene.js";

// ================================================
// SHARED RUN STATE DEFAULTS
// ================================================

const INITIAL_RUN_STATE = Object.freeze({
    level: 1,
    totalScore: 0,
    totalVillainsCaught: 0,
    totalInnocentsEliminated: 0,
    totalCleanDeliveries: 0,
    muted: false,
    levelState: null
});

function resetRunRegistry(registry) {
    Object.entries(INITIAL_RUN_STATE).forEach(([key, value]) => {
        registry.set(key, value);
    });
    if (!registry.has("routeModePref")) {
        registry.set("routeModePref", "min_hops_exit");
    }
    if (!registry.has("username")) {
        registry.set("username", getStoredUsername());
    }
}

// ================================================
// PHASER CONFIGURATION
// ================================================

const GAME_WIDTH = 1280;
const GAME_HEIGHT = 720;

const config = {
    type: Phaser.AUTO,
    parent: "game-container",
    width: GAME_WIDTH,
    height: GAME_HEIGHT,
    backgroundColor: "#060d1c",
    antialias: true,
    roundPixels: false,
    scale: {
        mode: Phaser.Scale.FIT,
        autoCenter: Phaser.Scale.CENTER_BOTH
    },
    scene: [
        MenuScene,
        VillageScene,
        TransmissionScene,
        InvestigationScene,
        ResultScene
    ]
};

// ================================================
// BOOTSTRAP
// ================================================

function startGame() {
    const container = document.getElementById("game-container");
    if (!container) {
        throw new Error("Missing #game-container mount element.");
    }

    const game = new Phaser.Game(config);
    resetRunRegistry(game.registry);
    return game;
}

const game = startGame();

export { GAME_WIDTH, GAME_HEIGHT, resetRunRegistry, game };
