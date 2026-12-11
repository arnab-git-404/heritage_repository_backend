import "dotenv/config";
import express from "express";
import cookieParser from "cookie-parser";
import cors from "cors";
import { corsOptions } from "./config/cors.js";
import routes from "./routes/index.js";
import systemRoutes from "./routes/system.routes.js";
import errorMiddleware from "./middlewares/error.middleware.js";
import { activityLog } from "./middlewares/activityLog.middleware.js";

const app = express();
const trustedProxyHops = Number(process.env.TRUST_PROXY_HOPS || 0);
if (Number.isInteger(trustedProxyHops) && trustedProxyHops > 0 && trustedProxyHops <= 10) {
  app.set("trust proxy", trustedProxyHops);
}
// Install before parsing so rejected bodies on tracked write methods are logged too.
app.use("/api", activityLog);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(cors(corsOptions));
app.use(systemRoutes);
app.use("/api", routes);
app.use(errorMiddleware);
export default app;
