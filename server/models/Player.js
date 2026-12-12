import mongoose from "mongoose";

const playerSchema = new mongoose.Schema(
    {
        username: {
            type: String,
            required: true,
            unique: true,
            trim: true,
            minlength: 2,
            maxlength: 24
        },
        bestScore: { type: Number, default: 0 },
        highestLevel: { type: Number, default: 1 },
        gamesPlayed: { type: Number, default: 0 },
        gamesWon: { type: Number, default: 0 },
        totalVillainsCaught: { type: Number, default: 0 },
        totalInnocentsEliminated: { type: Number, default: 0 },
        totalCleanDeliveries: { type: Number, default: 0 },
        lastPlayedAt: { type: Date, default: Date.now }
    },
    { timestamps: true }
);

export const Player = mongoose.model("Player", playerSchema);
