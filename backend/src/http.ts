import type { Request, Response, NextFunction } from "express";

export type HttpError = {
  status: number;
  code: string;
  message: string;
};

export function notFound(_req: Request, res: Response) {
  res.status(404).json({
    error: { code: "NOT_FOUND", message: "Route not found" },
  });
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
) {
  const e = err as Partial<HttpError> & { message?: string; stack?: string; name?: string };
  const status = typeof e.status === "number" ? e.status : 500;
  const code =
    typeof e.code === "string" ? e.code : status === 500 ? "INTERNAL" : "ERROR";

  const isProduction = process.env.NODE_ENV === "production";
  const isZodError = e.name === "ZodError";

  let message: string;
  if (status === 500 && isProduction) {
    message = "An unexpected error occurred";
  } else if (isZodError) {
    message = "Invalid request data";
  } else {
    message =
      typeof e.message === "string" && e.message.length > 0 && e.message.length < 500
        ? e.message
        : "Unexpected error";
  }

  if (status >= 500) {
    console.error(`[${code}] ${e.message}`, isProduction ? "" : e.stack ?? "");
  }

  res.status(status).json({ error: { code, message } });
}

