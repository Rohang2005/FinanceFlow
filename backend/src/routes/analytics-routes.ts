import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../auth.js";
import {
  aggregateCategoriesForUser,
  aggregateMonthlyForUser,
  aggregateSummaryForUser,
} from "../analytics-aggregates.js";

const rangeSchema = z.object({
  from: z.string().optional(), // ISO date
  to: z.string().optional(), // ISO date
});

export function analyticsRoutes() {
  const r = Router();

  // High-level totals for dashboard cards
  r.get("/summary", requireAuth, (req, res, next) => {
    (async () => {
      try {
        const userId = req.user!.id;
        const { from, to } = rangeSchema.parse(req.query);
        const summary = await aggregateSummaryForUser(userId, from, to);
        res.json(summary);
      } catch (err) {
        next(err);
      }
    })();
  });

  // Monthly aggregates (YYYY-MM)
  r.get("/monthly", requireAuth, (req, res, next) => {
    (async () => {
      try {
        const userId = req.user!.id;
        const { from, to } = rangeSchema.parse(req.query);
        const rows = await aggregateMonthlyForUser(userId, from, to);
        res.json(rows);
      } catch (err) {
        next(err);
      }
    })();
  });

  // Expense breakdown by category (optionally filtered by date range)
  r.get("/categories", requireAuth, (req, res, next) => {
    (async () => {
      try {
        const userId = req.user!.id;
        const { from, to } = rangeSchema.parse(req.query);
        const rows = await aggregateCategoriesForUser(userId, from, to);
        res.json(rows);
      } catch (err) {
        next(err);
      }
    })();
  });

  return r;
}
