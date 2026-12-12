import "dotenv/config";
import express from "express";
import cors from "cors";
import { connectDatabase } from "./db/store.js";
import apiRoutes from "./routes/apiRoutes.js";

const PORT = Number(process.env.PORT) || 4000;
const MONGODB_URI = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/villager-game";
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || "http://127.0.0.1:5175";

const app = express();

app.use(
    cors({
        origin: [
            CLIENT_ORIGIN,
            "http://localhost:5175",
            "http://127.0.0.1:5173",
            "http://localhost:5173"
        ],
        credentials: false
    })
);
app.use(express.json());
app.use("/api", apiRoutes);

async function startServer() {
    await connectDatabase(MONGODB_URI);
    app.listen(PORT, () => {
        console.log(`Villager-Game server listening on http://localhost:${PORT}`);
    });
}

startServer();
