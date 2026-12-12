const API_BASE = "/api";
const LOCAL_BEST_KEY = "villagerGameBestScore";

async function request(path, options = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);

    try {
        const res = await fetch(`${API_BASE}${path}`, {
            headers: {
                "Content-Type": "application/json",
                ...(options.headers || {})
            },
            signal: controller.signal,
            ...options
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
            throw new Error(data.error || `Request failed (${res.status})`);
        }
        return data;
    } finally {
        clearTimeout(timer);
    }
}

export function getStoredUsername() {
    if (typeof localStorage === "undefined") return "Messenger";
    return localStorage.getItem("villagerGameUser") || "Messenger";
}

export function setStoredUsername(name) {
    if (typeof localStorage === "undefined") return;
    const clean = String(name || "").trim().slice(0, 24);
    if (clean.length >= 2) {
        localStorage.setItem("villagerGameUser", clean);
    }
}

export function saveLocalBestScore(score) {
    if (typeof localStorage === "undefined") return;
    const prev = Number(localStorage.getItem(LOCAL_BEST_KEY) || 0);
    if (score > prev) {
        localStorage.setItem(LOCAL_BEST_KEY, String(score));
    }
}

export function getLocalBestScore() {
    if (typeof localStorage === "undefined") return 0;
    return Number(localStorage.getItem(LOCAL_BEST_KEY) || 0);
}

export const backendApi = {
    getHealth: () => request("/health"),
    ensureSession: username =>
        request("/players/session", {
            method: "POST",
            body: JSON.stringify({ username })
        }),
    submitScore: payload =>
        request("/scores", {
            method: "POST",
            body: JSON.stringify(payload)
        }),
    getLeaderboard: () => request("/leaderboard"),
    getPlayerHistory: username =>
        request(`/players/${encodeURIComponent(username)}/history`)
};
