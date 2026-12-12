import mongoose from "mongoose";

const gameHistorySchema = new mongoose.Schema(
    {
        username: { type: String, required: true, index: true },
        routeMode: {
            type: String,
            enum: ["n_minus_1", "min_hops_exit"],
            default: "n_minus_1"
        },
        levelReached: { type: Number, default: 1 },
        score: { type: Number, default: 0 },
        villainsCaught: { type: Number, default: 0 },
        innocentsEliminated: { type: Number, default: 0 },
        cleanDeliveries: { type: Number, default: 0 },
        won: { type: Boolean, default: false },
        endReason: { type: String, default: "" }
    },
    { timestamps: true }
);

export const GameHistory = mongoose.model("GameHistory", gameHistorySchema);
