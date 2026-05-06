import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../auth.js";
import { id, nowIso } from "../ids.js";
import { computeBudgetInsightsForUser } from "../budget-insights.js";
import { dollarsToCents, centsToDollars } from "../money.js";
import { BudgetModel } from "../mongo.js";

const createSchema = z.object({
  category: z.string().min(1),
  monthlyLimit: z.number().nonnegative(),
  color: z.string().min(1).nullable().optional(),
});

const updateSchema = createSchema.partial();

export function budgetsRoutes() {
  const r = Router();

  r.get("/insights", requireAuth, (req, res, next) => {
    (async () => {
      try {
        const rows = await computeBudgetInsightsForUser(req.user!.id);
        res.json(rows);
      } catch (err) {
        next(err);
      }
    })();
  });

  r.get("/", requireAuth, (req, res, next) => {
    (async () => {
      try {
        const userId = req.user!.id;
        const rows = await BudgetModel.find({ user_id: userId })
          .sort({ category: 1 })
          .lean<
            {
              _id: string;
              user_id: string;
              category: string;
              monthly_limit_cents: number;
              color: string | null;
              created_at: string;
            }[]
          >();

        res.json(
          rows.map((b) => ({
            id: String(b._id),
            category: b.category,
            monthlyLimit: centsToDollars(b.monthly_limit_cents),
            color: b.color ?? null,
            createdAt: b.created_at,
          })),
        );
      } catch (err) {
        next(err);
      }
    })();
  });

  r.post("/", requireAuth, (req, res, next) => {
    (async () => {
      try {
        const userId = req.user!.id;
        const body = createSchema.parse(req.body);
        const budgetId = id("bdg");

        const exists = await BudgetModel.findOne({ user_id: userId, category: body.category }).lean();
        if (exists) {
          return next({ status: 409, code: "BUDGET_EXISTS", message: "Budget already exists for category" });
        }

        await BudgetModel.create({
          _id: budgetId,
          user_id: userId,
          category: body.category,
          monthly_limit_cents: dollarsToCents(body.monthlyLimit),
          color: body.color ?? null,
          created_at: nowIso(),
        });

        res.status(201).json({ id: budgetId });
      } catch (err) {
        return next(err);
      }
    })();
  });

  r.put("/:id", requireAuth, (req, res, next) => {
    (async () => {
      try {
        const userId = req.user!.id;
        const budgetId = z.string().min(1).parse(req.params.id);
        const body = updateSchema.parse(req.body);

        const existing = await BudgetModel.findOne({ _id: budgetId, user_id: userId }).lean();
        if (!existing) return next({ status: 404, code: "NOT_FOUND", message: "Budget not found" });

        if (body.category !== undefined) {
          const conflict = await BudgetModel.findOne({
            _id: { $ne: budgetId },
            user_id: userId,
            category: body.category,
          }).lean();
          if (conflict) {
            return next({ status: 409, code: "BUDGET_EXISTS", message: "Budget already exists for category" });
          }
        }

        const update: Record<string, unknown> = {};
        if (body.category !== undefined) update.category = body.category;
        if (body.monthlyLimit !== undefined) update.monthly_limit_cents = dollarsToCents(body.monthlyLimit);
        if (body.color !== undefined) update.color = body.color;

        if (Object.keys(update).length) {
          await BudgetModel.updateOne({ _id: budgetId, user_id: userId }, { $set: update });
        }

        return res.status(204).send();
      } catch (err) {
        return next(err);
      }
    })();
  });

  r.delete("/:id", requireAuth, (req, res, next) => {
    (async () => {
      try {
        const userId = req.user!.id;
        const budgetId = z.string().min(1).parse(req.params.id);
        const result = await BudgetModel.deleteOne({ _id: budgetId, user_id: userId });
        if (!result.deletedCount) return next({ status: 404, code: "NOT_FOUND", message: "Budget not found" });
        return res.status(204).send();
      } catch (err) {
        return next(err);
      }
    })();
  });

  return r;
}
