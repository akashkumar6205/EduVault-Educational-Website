import mongoose from "mongoose";

const getDbStateString = (state) => {
  switch (state) {
    case 0:
      return "disconnected";
    case 1:
      return "connected";
    case 2:
      return "connecting";
    case 3:
      return "disconnecting";
    default:
      return "unknown";
  }
};

export const checkHealth = (req, res) => {
  const dbState = mongoose.connection.readyState;
  const isConnected = dbState === 1;

  res.status(isConnected ? 200 : 503).json({
    success: isConnected,
    message: isConnected
      ? "Backend API is up and running"
      : "Backend API is degraded: database is not connected",
    uptime: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
    database: {
      status: getDbStateString(dbState),
      readyState: dbState,
      connected: isConnected,
    },
  });
};
