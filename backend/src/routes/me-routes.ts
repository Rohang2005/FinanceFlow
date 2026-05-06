import { Router } from "express";
import crypto from "node:crypto";
import { z } from "zod";
import { requireAuth } from "../auth.js";
import { UserModel } from "../mongo.js";

const preferencesSchema = z.object({
  language: z.enum(["en", "es", "fr", "de"]).optional(),
  darkMode: z.boolean().optional(),
  emailNotifications: z.boolean().optional(),
  budgetAlerts: z.boolean().optional(),
  goalMilestones: z.boolean().optional(),
  weeklySummary: z.boolean().optional(),
});

const updateMeSchema = z.object({
  firstName: z.string().min(1).nullable().optional(),
  lastName: z.string().min(1).nullable().optional(),
  phone: z.string().min(3).nullable().optional(),
  currency: z.enum(["USD", "INR", "EUR"]).optional(),
  preferences: preferencesSchema.optional(),
});

export function meRoutes() {
  const r = Router();

  r.get("/", requireAuth, (req, res, next) => {
    (async () => {
      try {
        const userId = req.user!.id;
        const row = await UserModel.findById(userId).lean<{
          _id: string;
          email: string;
          role?: "user" | "admin";
          first_name: string | null;
          last_name: string | null;
          phone: string | null;
          created_at: string;
          currency?: "USD" | "INR" | "EUR";
          language?: "en" | "es" | "fr" | "de";
          dark_mode?: boolean;
          email_notifications?: boolean;
          budget_alerts?: boolean;
          goal_milestones?: boolean;
          weekly_summary?: boolean;
          sms_webhook_key?: string | null;
        } | null>();

        if (!row) return res.status(404).json({ error: { code: "NOT_FOUND", message: "User not found" } });

        return res.json({
          id: String(row._id),
          email: row.email,
          role: row.role ?? "user",
          firstName: row.first_name,
          lastName: row.last_name,
          phone: row.phone,
          createdAt: row.created_at,
          currency: row.currency ?? "USD",
          smsWebhookKey: row.sms_webhook_key ?? null,
          preferences: {
            language: row.language ?? "en",
            darkMode: row.dark_mode ?? false,
            emailNotifications: row.email_notifications ?? true,
            budgetAlerts: row.budget_alerts ?? true,
            goalMilestones: row.goal_milestones ?? true,
            weeklySummary: row.weekly_summary ?? false,
          },
        });
      } catch (err) {
        next(err);
      }
    })();
  });

  r.put("/", requireAuth, (req, res, next) => {
    (async () => {
      try {
        const userId = req.user!.id;
        const body = updateMeSchema.parse(req.body);

        const update: Record<string, unknown> = {};
        if (body.firstName !== undefined) update.first_name = body.firstName;
        if (body.lastName !== undefined) update.last_name = body.lastName;
        if (body.phone !== undefined) update.phone = body.phone;
        if (body.currency !== undefined) update.currency = body.currency;
        if (body.preferences?.language !== undefined) update.language = body.preferences.language;
        if (body.preferences?.darkMode !== undefined) update.dark_mode = body.preferences.darkMode;
        if (body.preferences?.emailNotifications !== undefined) {
          update.email_notifications = body.preferences.emailNotifications;
        }
        if (body.preferences?.budgetAlerts !== undefined) update.budget_alerts = body.preferences.budgetAlerts;
        if (body.preferences?.goalMilestones !== undefined) {
          update.goal_milestones = body.preferences.goalMilestones;
        }
        if (body.preferences?.weeklySummary !== undefined) update.weekly_summary = body.preferences.weeklySummary;

        if (Object.keys(update).length) {
          await UserModel.updateOne({ _id: userId }, { $set: update });
        }

        return res.status(204).send();
      } catch (err) {
        return next(err);
      }
    })();
  });

  r.post("/sms-key", requireAuth, (req, res, next) => {
    (async () => {
      try {
        const userId = req.user!.id;
        const key = `smk_${crypto.randomBytes(24).toString("base64url")}`;
        await UserModel.updateOne({ _id: userId }, { $set: { sms_webhook_key: key } });
        return res.json({ smsWebhookKey: key });
      } catch (err) {
        return next(err);
      }
    })();
  });

  r.delete("/sms-key", requireAuth, (req, res, next) => {
    (async () => {
      try {
        const userId = req.user!.id;
        await UserModel.updateOne({ _id: userId }, { $set: { sms_webhook_key: null } });
        return res.status(204).send();
      } catch (err) {
        return next(err);
      }
    })();
  });

  return r;
}

