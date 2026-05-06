import { Router } from "express";
import type { Response } from "express";
import { z } from "zod";
import { requireAuth } from "../auth.js";
import { toCsv } from "../csv.js";
import { centsToDollars } from "../money.js";
import { BudgetModel, GoalModel, TransactionModel } from "../mongo.js";

const rangeSchema = z.object({
  from: z.string().optional(),
  to: z.string().optional(),
});

function buildDateQuery(from?: string, to?: string) {
  if (!from && !to) return {};
  return {
    date: {
      ...(from ? { $gte: from } : {}),
      ...(to ? { $lte: to } : {}),
    },
  };
}

function sendCsv(res: Response, fileName: string, csv: string) {
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);
  res.send(`\uFEFF${csv}`);
}

function transactionFileName(from?: string, to?: string) {
  if (!from && !to) return "transactions.csv";
  const safeFrom = from ?? "start";
  const safeTo = to ?? "end";
  return `transactions-${safeFrom}-to-${safeTo}.csv`;
}

export function exportsRoutes() {
  const r = Router();

  r.get("/transactions.csv", requireAuth, (req, res, next) => {
    (async () => {
      try {
        const { from, to } = rangeSchema.parse(req.query);
        const rows = await TransactionModel.find({
          user_id: req.user!.id,
          ...buildDateQuery(from, to),
        })
          .sort({ date: 1, created_at: 1 })
          .lean<
            {
              _id: string;
              type: "income" | "expense";
              category: string;
              amount_cents: number;
              date: string;
              description: string | null;
              recurring: number;
              created_at: string;
            }[]
          >();

        const csv = toCsv(
          ["id", "type", "category", "amount", "date", "description", "recurring", "createdAt"],
          rows.map((t) => [
            String(t._id),
            t.type,
            t.category,
            centsToDollars(t.amount_cents).toFixed(2),
            t.date,
            t.description ?? "",
            t.recurring ? "true" : "false",
            t.created_at,
          ]),
        );

        sendCsv(res, transactionFileName(from, to), csv);
      } catch (err) {
        next(err);
      }
    })();
  });

  r.get("/budgets.csv", requireAuth, (req, res, next) => {
    (async () => {
      try {
        const rows = await BudgetModel.find({ user_id: req.user!.id })
          .sort({ category: 1, created_at: 1 })
          .lean<
            {
              _id: string;
              category: string;
              monthly_limit_cents: number;
              color: string | null;
              created_at: string;
            }[]
          >();

        const csv = toCsv(
          ["id", "category", "monthlyLimit", "color", "createdAt"],
          rows.map((b) => [
            String(b._id),
            b.category,
            centsToDollars(b.monthly_limit_cents).toFixed(2),
            b.color ?? "",
            b.created_at,
          ]),
        );

        sendCsv(res, "budgets.csv", csv);
      } catch (err) {
        next(err);
      }
    })();
  });

  r.get("/goals.csv", requireAuth, (req, res, next) => {
    (async () => {
      try {
        const rows = await GoalModel.find({ user_id: req.user!.id })
          .sort({ created_at: 1 })
          .lean<
            {
              _id: string;
              name: string;
              target_cents: number;
              current_cents: number;
              deadline: string | null;
              color: string | null;
              created_at: string;
            }[]
          >();

        const csv = toCsv(
          ["id", "name", "target", "current", "deadline", "color", "createdAt"],
          rows.map((g) => [
            String(g._id),
            g.name,
            centsToDollars(g.target_cents).toFixed(2),
            centsToDollars(g.current_cents).toFixed(2),
            g.deadline ?? "",
            g.color ?? "",
            g.created_at,
          ]),
        );

        sendCsv(res, "goals.csv", csv);
      } catch (err) {
        next(err);
      }
    })();
  });

  return r;
}
