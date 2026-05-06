import { Router } from "express";
import multer from "multer";
import { z } from "zod";
import { requireAuth } from "../auth.js";
import { id, nowIso } from "../ids.js";
import { dollarsToCents } from "../money.js";
import { TransactionModel } from "../mongo.js";
import { parseReceiptImage } from "../receipt-ocr.js";

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024 },
});

const querySchema = z.object({
  dryRun: z
    .string()
    .optional()
    .transform((v) => v === "1" || v === "true"),
});

const bodySchema = z.object({
  type: z.enum(["income", "expense"]).optional().default("expense"),
  category: z.string().min(1).optional().default("Uncategorized"),
  date: z.string().min(4).optional(), // YYYY-MM-DD or ISO
  description: z.string().min(1).optional(),
  amount: z.number().nonnegative().optional(),
});

export function receiptsRoutes() {
  const r = Router();

  // multipart/form-data with "file" (png/jpg/pdf-as-image)
  r.post("/scan", requireAuth, upload.single("file"), (req, res, next) => {
    (async () => {
      try {
        const userId = req.user!.id;
        const { dryRun } = querySchema.parse(req.query);

        const file = req.file;
        if (!file?.buffer?.length) {
          return next({ status: 400, code: "MISSING_FILE", message: 'Upload a receipt image as form field "file"' });
        }

        const overrides = bodySchema.parse(req.body ?? {});
        const parsed = await parseReceiptImage(file.buffer, file.mimetype || "image/jpeg");

        const amount = overrides.amount ?? parsed.totalAmount ?? 0;
        const date = overrides.date ?? parsed.dateIso ?? new Date().toISOString().slice(0, 10);
        const description = overrides.description ?? parsed.merchant ?? "Receipt";
        const resolvedCategory =
          overrides.category !== "Uncategorized" ? overrides.category : (parsed.category ?? "Uncategorized");

        const preview = {
          type: overrides.type,
          category: resolvedCategory,
          amount,
          date,
          description,
          extracted: parsed,
        };

        if (dryRun) {
          return res.json({ ok: true, dryRun: true, preview });
        }

        const txId = id("tx");
        await TransactionModel.create({
          _id: txId,
          user_id: userId,
          type: overrides.type,
          category: resolvedCategory,
          amount_cents: dollarsToCents(amount),
          date,
          description,
          recurring: 0,
          created_at: nowIso(),
        });

        return res.status(201).json({ ok: true, id: txId, preview });
      } catch (err) {
        return next(err);
      }
    })();
  });

  return r;
}

