export const VILLAGER_SPRITE_COUNT = 8;

export function preloadGameAssets(scene) {
    const images = [
        ["menu-bg", "/assets/backgrounds/menu-bg.png"],
        ["village-bg", "/assets/backgrounds/village-bg.png"],
        ["hero-sender", "/assets/villagers/hero-sender.png"],
        ["girl-receiver", "/assets/villagers/girl-receiver.png"],
        ["villain-revealed", "/assets/villagers/villain-revealed.png"],
        ["prop-hut", "/assets/icons/prop-hut.png"],
        ["prop-tree", "/assets/icons/prop-tree.png"],
        ["prop-postbox", "/assets/icons/prop-postbox.png"],
        ["prop-rosebush", "/assets/icons/prop-rosebush.png"],
        ["icon-heart", "/assets/icons/icon-heart.png"],
        ["icon-scroll", "/assets/icons/icon-scroll.png"],
        ["icon-magnifier", "/assets/icons/icon-magnifier.png"],
        ["icon-trophy", "/assets/icons/icon-trophy.png"]
    ];

    for (let i = 1; i <= VILLAGER_SPRITE_COUNT; i++) {
        images.push([`villager-${i}`, `/assets/villagers/villager-${i}.png`]);
    }

    for (const [key, url] of images) {
        if (!scene.textures.exists(key)) {
            scene.load.image(key, url);
        }
    }
}

export function getVillagerTextureKey(index = 0) {
    const safeIdx = Math.abs(Number(index) || 0) % VILLAGER_SPRITE_COUNT;
    return `villager-${safeIdx + 1}`;
}

export function ensureLoveLetterTexture(scene) {
    if (scene.textures.exists("love-letter")) return;

    const canvas = scene.textures.createCanvas("love-letter", 42, 30);
    const ctx = canvas.getContext();

    // Envelope body
    ctx.fillStyle = "#fef3c7";
    ctx.strokeStyle = "#451a03";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(2, 2, 38, 26, 4);
    ctx.fill();
    ctx.stroke();

    // Flap lines
    ctx.beginPath();
    ctx.moveTo(3, 4);
    ctx.lineTo(21, 17);
    ctx.lineTo(39, 4);
    ctx.stroke();

    // Red heart wax seal
    ctx.fillStyle = "#ef4444";
    ctx.beginPath();
    ctx.arc(18.5, 14.5, 3.2, 0, Math.PI * 2);
    ctx.arc(23.5, 14.5, 3.2, 0, Math.PI * 2);
    ctx.moveTo(15.5, 15.8);
    ctx.lineTo(21, 21.5);
    ctx.lineTo(26.5, 15.8);
    ctx.fill();

    canvas.refresh();
}
