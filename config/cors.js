import "dotenv/config";

export const corsOptions = {
  origin: [...new Set([
    process.env.ERP_URL,
    process.env.WEBSITE_URL,
    process.env.FRONTEND_URL,
    ...(process.env.NODE_ENV !== "production" ? ["http://localhost:5173", "http://localhost:3000"] : []),
  ].filter(Boolean).map(url => url.replace(/\/$/, "")))],
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
  credentials: true,
};
