import { Router } from "express";
import { z } from "zod";
import { requireAuth, requireAdmin } from "../auth.js";
import {
  aggregateCategoriesForUser,
  aggregateMonthlyForUser,
  aggregateMonthlyGlobal,
  aggregateSummaryForUser,
  aggregateSummaryGlobal,
} from "../analytics-aggregates.js";
import { centsToDollars } from "../money.js";
import { TransactionModel, UserModel } from "../mongo.js";

const rangeSchema = z.object({
  from: z.string().optional(),
  to: z.string().optional(),
});

function lastNCalendarMonths(n: number): string[] {
  const keys: string[] = [];
  const d = new Date();
  for (let i = n - 1; i >= 0; i--) {
    const x = new Date(d.getFullYear(), d.getMonth() - i, 1);
    keys.push(`${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}`);
  }
  return keys;
}

export function adminRoutes() {
  const r = Router();

  // List all users and basic profile details
  r.get("/users", requireAuth, requireAdmin, (_req, res, next) => {
    (async () => {
      try {
        const users = await UserModel.find({})
          .sort({ created_at: -1 })
          .lean<
            {
              _id: string;
              email: string;
              role?: string;
              first_name: string | null;
              last_name: string | null;
              phone: string | null;
              created_at: string;
            }[]
          >();

        res.json(
          users.map((u) => ({
            id: String(u._id),
            email: u.email,
            role: u.role ?? "user",
            firstName: u.first_name,
            lastName: u.last_name,
            phone: u.phone,
            createdAt: u.created_at,
          })),
        );
      } catch (err) {
        next(err);
      }
    })();
  });

  // Platform-wide stats for admin charts
  r.get("/stats", requireAuth, requireAdmin, (_req, res, next) => {
    (async () => {
      try {
        const monthKeys = lastNCalendarMonths(12);
        const rangeStart = `${monthKeys[0]}-01`;
        const today = new Date();
        const rangeEnd = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;

        const [users, roleAgg, globalSummary, globalMonthly, txCount, topSpenders] = await Promise.all([
          UserModel.find({}).lean<{ _id: string; created_at: string }[]>(),
          UserModel.aggregate<{ _id: string; count: number }>([{ $group: { _id: "$role", count: { $sum: 1 } } }]),
          aggregateSummaryGlobal(rangeStart, rangeEnd),
          aggregateMonthlyGlobal(rangeStart, rangeEnd),
          TransactionModel.countDocuments({}),
          TransactionModel.aggregate<{ _id: string; total_cents: number }>([
            { $match: { type: "expense" } },
            { $group: { _id: "$user_id", total_cents: { $sum: "$amount_cents" } } },
            { $sort: { total_cents: -1 } },
            { $limit: 8 },
          ]),
        ]);

        const signupCounts = new Map(monthKeys.map((m) => [m, 0]));
        for (const u of users) {
          const key = (u.created_at ?? "").slice(0, 7);
          if (signupCounts.has(key)) signupCounts.set(key, (signupCounts.get(key) ?? 0) + 1);
        }
        const signupsByMonth = monthKeys.map((month) => ({
          month,
          count: signupCounts.get(month) ?? 0,
        }));

        const roleMap = new Map(roleAgg.map((r) => [r._id ?? "user", r.count]));
        const adminN = roleMap.get("admin") ?? 0;
        const userCounts = {
          total: users.length,
          admins: adminN,
          regularUsers: roleMap.get("user") ?? Math.max(0, users.length - adminN),
        };

        const monthlyForChart = monthKeys.map((m) => {
          const row = globalMonthly.find((x) => x.month === m);
          return {
            month: m,
            income: row?.income ?? 0,
            expenses: row?.expenses ?? 0,
          };
        });

        const spenderIds = topSpenders.map((s) => s._id);
        const spenderUsers = await UserModel.find({ _id: { $in: spenderIds } }).lean<
          { _id: string; email: string; first_name: string | null; last_name: string | null }[]
        >();
        const userById = new Map(spenderUsers.map((u) => [String(u._id), u]));

        const topUsersByExpenses = topSpenders.map((s) => {
          const uid = String(s._id);
          const u = userById.get(uid);
          const name =
            [u?.first_name, u?.last_name].filter(Boolean).join(" ").trim() ||
            u?.email?.split("@")[0] ||
            uid;
          return {
            userId: uid,
            email: u?.email ?? "—",
            label: name,
            expenses: centsToDollars(s.total_cents),
          };
        });

        res.json({
          userCounts,
          signupsByMonth,
          platformSummary: globalSummary,
          platformMonthly: monthlyForChart,
          transactionCount: txCount,
          topUsersByExpenses,
        });
      } catch (err) {
        next(err);
      }
    })();
  });

  async function ensureUserExists(userId: string) {
    const u = await UserModel.findById(userId).lean();
    return u;
  }

  // View a user's transactions (read-only)
  r.get("/users/:userId/transactions", requireAuth, requireAdmin, (req, res, next) => {
    (async () => {
      try {
        const userId = z.string().min(1).parse(req.params.userId);
        const exists = await ensureUserExists(userId);
        if (!exists) return next({ status: 404, code: "NOT_FOUND", message: "User not found" });

        const rows = await TransactionModel.find({ user_id: userId })
          .sort({ date: -1, created_at: -1 })
          .lean<
            {
              _id: string;
              user_id: string;
              type: "income" | "expense";
              category: string;
              amount_cents: number;
              date: string;
              description: string | null;
              recurring: number;
              created_at: string;
            }[]
          >();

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

  r.get("/users/:userId/analytics/summary", requireAuth, requireAdmin, (req, res, next) => {
    (async () => {
      try {
        const userId = z.string().min(1).parse(req.params.userId);
        const exists = await ensureUserExists(userId);
        if (!exists) return next({ status: 404, code: "NOT_FOUND", message: "User not found" });
        const { from, to } = rangeSchema.parse(req.query);
        const summary = await aggregateSummaryForUser(userId, from, to);
        res.json(summary);
      } catch (err) {
        next(err);
      }
    })();
  });

  r.get("/users/:userId/analytics/monthly", requireAuth, requireAdmin, (req, res, next) => {
    (async () => {
      try {
        const userId = z.string().min(1).parse(req.params.userId);
        const exists = await ensureUserExists(userId);
        if (!exists) return next({ status: 404, code: "NOT_FOUND", message: "User not found" });
        const { from, to } = rangeSchema.parse(req.query);
        const rows = await aggregateMonthlyForUser(userId, from, to);
        res.json(rows);
      } catch (err) {
        next(err);
      }
    })();
  });

  r.get("/users/:userId/analytics/categories", requireAuth, requireAdmin, (req, res, next) => {
    (async () => {
      try {
        const userId = z.string().min(1).parse(req.params.userId);
        const exists = await ensureUserExists(userId);
        if (!exists) return next({ status: 404, code: "NOT_FOUND", message: "User not found" });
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
