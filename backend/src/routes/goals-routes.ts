import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../auth.js";
import { id, nowIso } from "../ids.js";
import { dollarsToCents, centsToDollars } from "../money.js";
import { GoalModel } from "../mongo.js";

const createSchema = z.object({
  name: z.string().min(1),
  target: z.number().nonnegative(),
  current: z.number().nonnegative().optional(),
  deadline: z.string().min(4).nullable().optional(),
  color: z.string().min(1).nullable().optional(),
});

const updateSchema = createSchema.partial();

export function goalsRoutes() {
  const r = Router();

  r.get("/", requireAuth, (req, res, next) => {
    (async () => {
      try {
        const userId = req.user!.id;
        const rows = await GoalModel.find({ user_id: userId })
          .sort({ created_at: -1 })
          .lean<
            {
              _id: string;
              user_id: string;
              name: string;
              target_cents: number;
              current_cents: number;
              deadline: string | null;
              color: string | null;
              created_at: string;
            }[]
          >();

        res.json(
          rows.map((g) => ({
            id: String(g._id),
            name: g.name,
            target: centsToDollars(g.target_cents),
            current: centsToDollars(g.current_cents),
            deadline: g.deadline ?? null,
            color: g.color ?? null,
            createdAt: g.created_at,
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
        const goalId = id("gol");

        await GoalModel.create({
          _id: goalId,
          user_id: userId,
          name: body.name,
          target_cents: dollarsToCents(body.target),
          current_cents: dollarsToCents(body.current ?? 0),
          deadline: body.deadline ?? null,
          color: body.color ?? null,
          created_at: nowIso(),
        });

        res.status(201).json({ id: goalId });
      } catch (err) {
        next(err);
      }
    })();
  });

  r.put("/:id", requireAuth, (req, res, next) => {
    (async () => {
      try {
        const userId = req.user!.id;
        const goalId = z.string().min(1).parse(req.params.id);
        const body = updateSchema.parse(req.body);

        const existing = await GoalModel.findOne({ _id: goalId, user_id: userId }).lean();
        if (!existing) return next({ status: 404, code: "NOT_FOUND", message: "Goal not found" });

        const update: Record<string, unknown> = {};
        if (body.name !== undefined) update.name = body.name;
        if (body.target !== undefined) update.target_cents = dollarsToCents(body.target);
        if (body.current !== undefined) update.current_cents = dollarsToCents(body.current);
        if (body.deadline !== undefined) update.deadline = body.deadline;
        if (body.color !== undefined) update.color = body.color;

        if (Object.keys(update).length) {
          await GoalModel.updateOne({ _id: goalId, user_id: userId }, { $set: update });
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
        const goalId = z.string().min(1).parse(req.params.id);
        const result = await GoalModel.deleteOne({ _id: goalId, user_id: userId });
        if (!result.deletedCount) return next({ status: 404, code: "NOT_FOUND", message: "Goal not found" });
        return res.status(204).send();
      } catch (err) {
        return next(err);
      }
    })();
  });

  return r;
}

