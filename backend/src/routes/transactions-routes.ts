import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../auth.js";
import { id, nowIso } from "../ids.js";
import { dollarsToCents, centsToDollars } from "../money.js";
import { TransactionModel } from "../mongo.js";

const createSchema = z.object({
  type: z.enum(["income", "expense"]),
  category: z.string().min(1),
  amount: z.number().nonnegative(),
  date: z.string().min(4), // ISO date string
  description: z.string().nullable().optional(),
  recurring: z.boolean().optional(),
});

const updateSchema = createSchema.partial();

export function transactionsRoutes() {
  const r = Router();

  r.get("/", requireAuth, (req, res, next) => {
    (async () => {
      try {
        const userId = req.user!.id;
        const rows = await TransactionModel.find({ user_id: userId })
          .sort({ date: -1, created_at: -1 })
          .lean<{
            _id: string;
            user_id: string;
            type: "income" | "expense";
            category: string;
            amount_cents: number;
            date: string;
            description: string | null;
            recurring: number;
            created_at: string;
          }[]>();

        res.json(
          rows.map((t) => ({
            id: String(t._id),
            type: t.type,
            category: t.category,
            amount: centsToDollars(t.amount_cents),
            date: t.date,
            description: t.description,
            recurring: !!t.recurring,
            createdAt: t.created_at,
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
        const txId = id("tx");

        await TransactionModel.create({
          _id: txId,
          user_id: userId,
          type: body.type,
          category: body.category,
          amount_cents: dollarsToCents(body.amount),
          date: body.date,
          description: body.description ?? null,
          recurring: body.recurring ? 1 : 0,
          created_at: nowIso(),
        });

        res.status(201).json({ id: txId });
      } catch (err) {
        next(err);
      }
    })();
  });

  r.put("/:id", requireAuth, (req, res, next) => {
    (async () => {
      try {
        const userId = req.user!.id;
        const txId = z.string().min(1).parse(req.params.id);
        const body = updateSchema.parse(req.body);

        const existing = await TransactionModel.findOne({ _id: txId, user_id: userId }).lean();
        if (!existing) return next({ status: 404, code: "NOT_FOUND", message: "Transaction not found" });

        const update: Record<string, unknown> = {};
        if (body.type !== undefined) update.type = body.type;
        if (body.category !== undefined) update.category = body.category;
        if (body.amount !== undefined) update.amount_cents = dollarsToCents(body.amount);
        if (body.date !== undefined) update.date = body.date;
        if (body.description !== undefined) update.description = body.description;
        if (body.recurring !== undefined) update.recurring = body.recurring ? 1 : 0;

        if (Object.keys(update).length) {
          await TransactionModel.updateOne({ _id: txId, user_id: userId }, { $set: update });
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
        const txId = z.string().min(1).parse(req.params.id);
        const result = await TransactionModel.deleteOne({ _id: txId, user_id: userId });
        if (!result.deletedCount) return next({ status: 404, code: "NOT_FOUND", message: "Transaction not found" });
        return res.status(204).send();
      } catch (err) {
        return next(err);
      }
    })();
  });

  return r;
}

