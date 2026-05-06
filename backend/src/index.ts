import express from "express";
import cors from "cors";
import helmet from "helmet";

import { env } from "./env.js";
import { errorHandler, notFound } from "./http.js";

import { authRoutes } from "./routes/auth-routes.js";
import { meRoutes } from "./routes/me-routes.js";
import { transactionsRoutes } from "./routes/transactions-routes.js";
import { budgetsRoutes } from "./routes/budgets-routes.js";
import { goalsRoutes } from "./routes/goals-routes.js";
import { analyticsRoutes } from "./routes/analytics-routes.js";
import { adminRoutes } from "./routes/admin-routes.js";
import { receiptsRoutes } from "./routes/receipts-routes.js";
import { exportsRoutes } from "./routes/exports-routes.js";
import { accountsRoutes } from "./routes/accounts-routes.js";

const app = express();

const allowedOrigins = env.frontendOrigin
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      if (allowedOrigins.includes(origin)) return callback(null, true);
      return callback(new Error(`CORS blocked: ${origin} not in allowed origins`));
    },
    credentials: true,
  }),
);
app.use(helmet());
app.use(express.json({ limit: "1mb" }));

app.get("/health", (_req, res) => res.json({ ok: true }));

app.use("/auth", authRoutes());
app.use("/me", meRoutes());
app.use("/transactions", transactionsRoutes());
app.use("/budgets", budgetsRoutes());
app.use("/goals", goalsRoutes());
app.use("/analytics", analyticsRoutes());
app.use("/admin", adminRoutes());
app.use("/receipts", receiptsRoutes());
app.use("/exports", exportsRoutes());
app.use("/accounts", accountsRoutes());

app.use(notFound);
app.use(errorHandler);

app.listen(env.port, () => {
  // eslint-disable-next-line no-console
  console.log(`Backend listening on http://localhost:${env.port}`);
});
