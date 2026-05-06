import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import rateLimit from "express-rate-limit";
import { id, nowIso } from "../ids.js";
import { signToken } from "../auth.js";
import { UserModel } from "../mongo.js";

const signupSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(128),
  firstName: z.string().min(1).max(100).optional(),
  lastName: z.string().min(1).max(100).optional(),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1).max(128),
});

const resetPasswordSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(128),
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { code: "RATE_LIMITED", message: "Too many attempts. Please try again later." } },
});

export function authRoutes() {
  const r = Router();

  r.post("/signup", authLimiter, (req, res, next) => {
    (async () => {
      try {
        const body = signupSchema.parse(req.body);
        const email = body.email.toLowerCase();

        const existing = await UserModel.findOne({ email }).lean();
        if (existing) {
          return next({
            status: 409,
            code: "EMAIL_TAKEN",
            message: "Email already in use",
          });
        }

        const userId = id("usr");
        const passwordHash = await bcrypt.hash(body.password, 12);

        await UserModel.create({
          _id: userId,
          email,
          password_hash: passwordHash,
          role: "user",
          first_name: body.firstName ?? null,
          last_name: body.lastName ?? null,
          phone: null,
          created_at: nowIso(),
        });

        const token = signToken({ sub: userId, email, role: "user" });
        return res.status(201).json({
          token,
          user: {
            id: userId,
            email,
            firstName: body.firstName ?? null,
            lastName: body.lastName ?? null,
            role: "user",
          },
        });
      } catch (err) {
        return next(err);
      }
    })();
  });

  r.post("/login", authLimiter, (req, res, next) => {
    (async () => {
      try {
        const body = loginSchema.parse(req.body);
        const emailInput = body.email;
        const password = body.password;

        const email = emailInput.toLowerCase();

        const row = await UserModel.findOne({ email }).lean<{
          _id: string;
          email: string;
          password_hash: string;
          role?: "user" | "admin";
          first_name: string | null;
          last_name: string | null;
        } | null>();

        if (!row) {
          await bcrypt.hash(password, 12);
          return next({
            status: 401,
            code: "INVALID_CREDENTIALS",
            message: "Invalid email or password",
          });
        }

        const ok = await bcrypt.compare(password, row.password_hash);
        if (!ok) {
          return next({
            status: 401,
            code: "INVALID_CREDENTIALS",
            message: "Invalid email or password",
          });
        }

        const userId = String(row._id);
        const role: "user" | "admin" = row.role === "admin" ? "admin" : "user";
        const token = signToken({ sub: userId, email: row.email, role });
        return res.json({
          token,
          user: {
            id: userId,
            email: row.email,
            firstName: row.first_name,
            lastName: row.last_name,
            role,
          },
        });
      } catch (err) {
        return next(err);
      }
    })();
  });

  r.post("/reset-password", authLimiter, (req, res, next) => {
    (async () => {
      try {
        const body = resetPasswordSchema.parse(req.body);
        const email = body.email.toLowerCase();
        const passwordHash = await bcrypt.hash(body.password, 12);

        const updated = await UserModel.findOneAndUpdate(
          { email },
          { $set: { password_hash: passwordHash } },
          { new: true },
        ).lean<{
          _id: string;
          email: string;
          role?: "user" | "admin";
        } | null>();

        if (!updated) {
          return next({
            status: 404,
            code: "USER_NOT_FOUND",
            message: "No account found for that email address",
          });
        }

        return res.json({ ok: true });
      } catch (err) {
        return next(err);
      }
    })();
  });

  return r;
}

