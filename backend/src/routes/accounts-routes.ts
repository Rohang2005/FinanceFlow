import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../auth.js";
import { id, nowIso } from "../ids.js";
import { centsToDollars } from "../money.js";
import { env } from "../env.js";
import { encryptField, decryptField } from "../crypto.js";
import { LinkedAccountModel, TransactionModel } from "../mongo.js";
import {
  createAggregator,
  SUPPORTED_BANKS,
  type BankProvider,
} from "../bank-aggregator.js";

const UPI_REGEX = /^[a-zA-Z0-9._-]+@[a-zA-Z0-9]+$/;

const linkSchema = z.object({
  bankName: z.string().min(1).max(100),
  upiId: z
    .string()
    .max(80)
    .refine((v) => !v || UPI_REGEX.test(v), { message: "Invalid UPI ID format (expected: name@provider)" })
    .nullable()
    .optional(),
});

const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

function safeDecrypt(ciphertext: string | null): string {
  if (!ciphertext) return "";
  try {
    return decryptField(ciphertext);
  } catch {
    return ciphertext;
  }
}

async function syncTransactions(
  userId: string,
  acctId: string,
  provider: BankProvider,
  consentId: string,
  externalAccountId: string,
  fromDate: string | null,
) {
  const aggregator = createAggregator(provider);
  const syncResult = await aggregator.fetchTransactions(
    safeDecrypt(consentId),
    safeDecrypt(externalAccountId),
    fromDate,
  );

  let synced = 0;
  for (const stx of syncResult.transactions) {
    const exists = await TransactionModel.findOne({
      user_id: userId,
      bank_ref: stx.bankRef,
    }).lean();
    if (exists) continue;

    await TransactionModel.create({
      _id: id("tx"),
      user_id: userId,
      type: stx.type,
      category: stx.category,
      amount_cents: stx.amountCents,
      date: stx.date,
      description: stx.description,
      recurring: 0,
      created_at: nowIso(),
      source: "bank_sync",
      linked_account_id: acctId,
      bank_ref: stx.bankRef,
    });
    synced++;
  }

  await LinkedAccountModel.updateOne(
    { _id: acctId },
    {
      $set: {
        balance_cents: syncResult.balanceCents,
        last_synced_at: nowIso(),
        status: "active",
      },
    },
  );

  return { synced, balanceCents: syncResult.balanceCents };
}

export function accountsRoutes() {
  const r = Router();

  r.get("/supported-banks", requireAuth, (_req, res) => {
    res.json({ banks: SUPPORTED_BANKS, provider: env.bankProvider });
  });

  r.get("/", requireAuth, (req, res, next) => {
    (async () => {
      try {
        const userId = req.user!.id;
        const rows = await LinkedAccountModel.find({ user_id: userId })
          .sort({ created_at: -1 })
          .lean<any[]>();

        res.json(
          rows.map((a) => ({
            id: String(a._id),
            provider: a.provider,
            bankName: a.bank_name,
            accountType: a.account_type,
            accountNumberMasked: a.account_number_masked,
            upiId: a.upi_id,
            ifsc: a.ifsc,
            status: a.status,
            balance: a.balance_cents != null ? centsToDollars(a.balance_cents) : null,
            lastSyncedAt: a.last_synced_at,
            createdAt: a.created_at,
          })),
        );
      } catch (err) {
        next(err);
      }
    })();
  });

  r.post("/link", requireAuth, (req, res, next) => {
    (async () => {
      try {
        const userId = req.user!.id;
        const body = linkSchema.parse(req.body);
        const provider = env.bankProvider;

        const existingCount = await LinkedAccountModel.countDocuments({
          user_id: userId,
          status: { $ne: "revoked" },
        });
        if (existingCount >= env.maxAccountsPerUser) {
          return next({
            status: 400,
            code: "LIMIT_REACHED",
            message: `Maximum ${env.maxAccountsPerUser} linked accounts allowed.`,
          });
        }

        const aggregator = createAggregator(provider);
        const consent = await aggregator.initiateConsent(
          userId,
          body.upiId ?? null,
          body.bankName,
        );

        const acctId = id("acct");
        await LinkedAccountModel.create({
          _id: acctId,
          user_id: userId,
          provider,
          bank_name: consent.bank.bankName,
          account_type: consent.bank.accountType,
          account_number_masked: consent.bank.accountNumberMasked,
          upi_id: body.upiId ?? null,
          ifsc: consent.bank.ifsc,
          consent_id: encryptField(consent.consentId),
          external_account_id: encryptField(consent.externalAccountId),
          status: consent.redirectUrl ? "pending_consent" : "active",
          created_at: nowIso(),
        });

        if (!consent.redirectUrl) {
          const { synced } = await syncTransactions(
            userId,
            acctId,
            provider,
            encryptField(consent.consentId),
            encryptField(consent.externalAccountId),
            null,
          );

          return res.status(201).json({
            id: acctId,
            bankName: consent.bank.bankName,
            accountNumberMasked: consent.bank.accountNumberMasked,
            redirectUrl: null,
            transactionsSynced: synced,
          });
        }

        return res.status(201).json({
          id: acctId,
          bankName: consent.bank.bankName,
          accountNumberMasked: consent.bank.accountNumberMasked,
          redirectUrl: consent.redirectUrl,
          transactionsSynced: 0,
        });
      } catch (err) {
        return next(err);
      }
    })();
  });

  r.post("/:id/sync", requireAuth, (req, res, next) => {
    (async () => {
      try {
        const userId = req.user!.id;
        const acctId = z.string().min(1).parse(req.params.id);

        const account = await LinkedAccountModel.findOne({
          _id: acctId,
          user_id: userId,
        }).lean<any>();
        if (!account) {
          return next({ status: 404, code: "NOT_FOUND", message: "Account not found" });
        }
        if (account.status === "revoked") {
          return next({ status: 400, code: "REVOKED", message: "Account consent has been revoked" });
        }
        if (account.status === "pending_consent") {
          return next({ status: 400, code: "PENDING", message: "Consent not yet approved by bank" });
        }

        const fromDate = account.last_synced_at
          ? String(account.last_synced_at).slice(0, 10)
          : null;

        const { synced, balanceCents } = await syncTransactions(
          userId,
          acctId,
          account.provider as BankProvider,
          account.consent_id,
          account.external_account_id,
          fromDate,
        );

        return res.json({
          transactionsSynced: synced,
          balance: balanceCents != null ? centsToDollars(balanceCents) : null,
        });
      } catch (err) {
        return next(err);
      }
    })();
  });

  r.delete("/:id", requireAuth, (req, res, next) => {
    (async () => {
      try {
        const userId = req.user!.id;
        const acctId = z.string().min(1).parse(req.params.id);

        const account = await LinkedAccountModel.findOne({
          _id: acctId,
          user_id: userId,
        }).lean<any>();
        if (!account) {
          return next({ status: 404, code: "NOT_FOUND", message: "Account not found" });
        }

        try {
          const aggregator = createAggregator(account.provider as BankProvider);
          await aggregator.revokeConsent(safeDecrypt(account.consent_id));
        } catch {
          // Revoke with the external provider best-effort; local revoke still applies.
        }

        await LinkedAccountModel.updateOne(
          { _id: acctId },
          { $set: { status: "revoked" } },
        );

        return res.status(204).send();
      } catch (err) {
        return next(err);
      }
    })();
  });

  r.get("/:id/transactions", requireAuth, (req, res, next) => {
    (async () => {
      try {
        const userId = req.user!.id;
        const acctId = z.string().min(1).parse(req.params.id);
        const { page, limit } = paginationSchema.parse(req.query);

        const account = await LinkedAccountModel.findOne({
          _id: acctId,
          user_id: userId,
        }).lean();
        if (!account) {
          return next({ status: 404, code: "NOT_FOUND", message: "Account not found" });
        }

        const query = { user_id: userId, linked_account_id: acctId };
        const [rows, total] = await Promise.all([
          TransactionModel.find(query)
            .sort({ date: -1, created_at: -1 })
            .skip((page - 1) * limit)
            .limit(limit)
            .lean<any[]>(),
          TransactionModel.countDocuments(query),
        ]);

        return res.json({
          data: rows.map((t) => ({
            id: String(t._id),
            type: t.type,
            category: t.category,
            amount: centsToDollars(t.amount_cents),
            date: t.date,
            description: t.description,
            bankRef: t.bank_ref,
            source: t.source,
          })),
          pagination: {
            page,
            limit,
            total,
            pages: Math.ceil(total / limit),
          },
        });
      } catch (err) {
        return next(err);
      }
    })();
  });

  r.post("/import/statement", requireAuth, (_req, res) => {
    res.status(501).json({
      error: {
        code: "NOT_IMPLEMENTED",
        message: "Statement import is temporarily unavailable.",
      },
    });
  });

  r.post("/import/sms", requireAuth, (_req, res) => {
    res.status(501).json({
      error: {
        code: "NOT_IMPLEMENTED",
        message: "SMS import is temporarily unavailable.",
      },
    });
  });

  r.post("/sms-auto", (_req, res) => {
    res.status(501).json({
      error: {
        code: "NOT_IMPLEMENTED",
        message: "SMS auto-import is temporarily unavailable.",
      },
    });
  });

  r.post("/webhook", (_req, res) => {
    res.json({ ok: true });
  });

  return r;
}
