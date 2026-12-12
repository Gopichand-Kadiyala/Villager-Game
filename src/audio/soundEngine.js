// Procedural Web Audio API sound effects for Villager-Game.

class SoundEngine {
    constructor() {
        this.ctx = null;
        this.muted = false;
        this.volume = 0.35;
    }

    _ensureContext() {
        if (this.muted || typeof window === "undefined") return null;

        if (!this.ctx) {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (AudioCtx) {
                this.ctx = new AudioCtx();
            }
        }

        if (this.ctx && this.ctx.state === "suspended") {
            this.ctx.resume().catch(() => {});
        }

        return this.ctx;
    }

    setMuted(muted) {
        this.muted = Boolean(muted);
    }

    isMuted() {
        return this.muted;
    }

    _tone({ freq = 440, endFreq = null, duration = 0.12, type = "sine", gain = 0.25, delay = 0 }) {
        const ctx = this._ensureContext();
        if (!ctx) return;

        try {
            const now = ctx.currentTime + delay;
            const osc = ctx.createOscillator();
            const amp = ctx.createGain();

            osc.type = type;
            osc.frequency.setValueAtTime(freq, now);
            if (endFreq !== null) {
                osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
            }

            const peak = Math.max(0.001, gain * this.volume);
            amp.gain.setValueAtTime(0.0001, now);
            amp.gain.linearRampToValueAtTime(peak, now + 0.012);
            amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);

            osc.connect(amp);
            amp.connect(ctx.destination);

            osc.start(now);
            osc.stop(now + duration + 0.02);
        } catch {
            // Ignore audio errors if browser blocks un-gestured playback
        }
    }

    playClick() {
        this._tone({ freq: 520, endFreq: 660, duration: 0.06, type: "triangle", gain: 0.25 });
    }

    playSelect() {
        this._tone({ freq: 420, endFreq: 580, duration: 0.09, type: "sine", gain: 0.28 });
    }

    playUndo() {
        this._tone({ freq: 430, endFreq: 290, duration: 0.08, type: "sine", gain: 0.22 });
    }

    playInvalid() {
        this._tone({ freq: 190, endFreq: 130, duration: 0.14, type: "sawtooth", gain: 0.2 });
    }

    playTraitPop(index = 0) {
        const scale = [523.25, 587.33, 659.25, 783.99, 880, 987.77];
        const freq = scale[index % scale.length];
        this._tone({ freq: freq * 0.85, endFreq: freq, duration: 0.09, type: "sine", gain: 0.16 });
    }

    playHop(stepIndex = 0) {
        const pentatonic = [392, 440, 493.88, 587.33, 659.25, 783.99, 880];
        const freq = pentatonic[stepIndex % pentatonic.length];
        this._tone({ freq, endFreq: freq * 1.05, duration: 0.15, type: "sine", gain: 0.34 });
    }

    playCleanArrival() {
        [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
            this._tone({ freq, duration: 0.28, type: "triangle", gain: 0.32, delay: idx * 0.07 });
        });
    }

    playCorruptedArrival() {
        this._tone({ freq: 245, endFreq: 130, duration: 0.28, type: "sawtooth", gain: 0.26, delay: 0 });
        this._tone({ freq: 220, endFreq: 112, duration: 0.34, type: "square", gain: 0.16, delay: 0.09 });
    }

    playEliminateVillain() {
        [329.63, 440, 554.37, 659.25].forEach((freq, idx) => {
            this._tone({ freq, duration: 0.22, type: "triangle", gain: 0.36, delay: idx * 0.06 });
        });
    }

    playEliminateInnocent() {
        this._tone({ freq: 311.13, endFreq: 207.65, duration: 0.26, type: "sawtooth", gain: 0.22, delay: 0 });
        this._tone({ freq: 207.65, endFreq: 146.83, duration: 0.32, type: "triangle", gain: 0.26, delay: 0.14 });
    }

    playLevelWin() {
        [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((freq, idx) => {
            this._tone({ freq, duration: 0.34, type: "triangle", gain: 0.34, delay: idx * 0.08 });
        });
    }

    playGameOver() {
        [293.66, 261.63, 220, 174.61].forEach((freq, idx) => {
            this._tone({ freq, duration: 0.32, type: "sawtooth", gain: 0.18, delay: idx * 0.12 });
        });
    }
}

export const soundEngine = new SoundEngine();
