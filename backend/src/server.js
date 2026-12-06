import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, "../.env") });

import mongoose from "mongoose";
import app from "./app.js";
import { connectDB } from "./config/db.js";

const PORT = process.env.PORT || 5000;

const startServer = async () => {
  // Connect to database before accepting any requests
  await connectDB();

  // Start Express server only after DB is ready
  const server = app.listen(PORT, () => {
    console.log(`[Server] EduVault Backend running at http://localhost:${PORT}`);
  });

  let shuttingDown = false;
  const shutdown = async (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[Server] Received ${signal}, shutting down gracefully...`);

    server.close(async () => {
      try {
        await mongoose.connection.close();
        console.log("[Server] Closed HTTP server and MongoDB connection");
        process.exit(0);
      } catch (err) {
        console.error("[Server] Error closing MongoDB connection:", err.message);
        process.exit(1);
      }
    });

    // Force exit if connections hang beyond 10s
    setTimeout(() => process.exit(1), 10000).unref();
  };

  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("unhandledRejection", (reason) => {
    console.error("[Unhandled Rejection]", reason);
  });
};

startServer();
