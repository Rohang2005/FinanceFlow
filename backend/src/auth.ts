import type { RequestHandler } from "express";
import jwt from "jsonwebtoken";
import { env } from "./env.js";

export type JwtClaims = {
  sub: string; // user id
  email: string;
  role: "user" | "admin";
};

declare global {
  // eslint-disable-next-line no-var
  var __authTypes: unknown;
  namespace Express {
    interface Request {
      user?: { id: string; email: string; role: "user" | "admin" };
    }
  }
}

export function signToken(claims: JwtClaims) {
  return jwt.sign(claims, env.jwtSecret, { expiresIn: "7d" });
}

export const requireAuth: RequestHandler = (req, _res, next) => {
  const header = req.header("authorization") ?? "";
  const [scheme, token] = header.split(" ");
  if (scheme !== "Bearer" || !token) {
    return next({ status: 401, code: "UNAUTHORIZED", message: "Missing token" });
  }

  try {
    const decoded = jwt.verify(token, env.jwtSecret) as JwtClaims;
    req.user = { id: decoded.sub, email: decoded.email, role: decoded.role };
    return next();
  } catch {
    return next({ status: 401, code: "UNAUTHORIZED", message: "Invalid token" });
  }
};

export const requireAdmin: RequestHandler = (req, _res, next) => {
  if (!req.user || req.user.role !== "admin") {
    return next({ status: 403, code: "FORBIDDEN", message: "Admin access required" });
  }
  return next();
};


