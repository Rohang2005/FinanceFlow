import mongoose from "mongoose";
import { env } from "./env.js";

await mongoose.connect(process.env.MONGODB_URI ?? env.mongodbUri);

const userSchema = new mongoose.Schema({
  _id: { type: String },
  email: { type: String, unique: true },
  password_hash: String,
  role: { type: String, enum: ["user", "admin"], default: "user" },
  first_name: String,
  last_name: String,
  phone: String,
  created_at: String,
  currency: { type: String, enum: ["USD", "INR", "EUR"], default: "USD" },
  language: { type: String, enum: ["en", "es", "fr", "de"], default: "en" },
  dark_mode: { type: Boolean, default: false },
  email_notifications: { type: Boolean, default: true },
  budget_alerts: { type: Boolean, default: true },
  goal_milestones: { type: Boolean, default: true },
  weekly_summary: { type: Boolean, default: false },
  sms_webhook_key: { type: String, default: null },
});

const transactionSchema = new mongoose.Schema({
  _id: { type: String },
  user_id: { type: String, index: true },
  type: { type: String, enum: ["income", "expense"] },
  category: String,
  amount_cents: Number,
  date: String,
  description: String,
  recurring: Number,
  created_at: String,
  source: { type: String, enum: ["manual", "bank_sync"], default: "manual" },
  linked_account_id: { type: String, default: null, index: true },
  bank_ref: { type: String, default: null },
});
transactionSchema.index({ user_id: 1, bank_ref: 1 }, { unique: true, sparse: true });

const linkedAccountSchema = new mongoose.Schema({
  _id: { type: String },
  user_id: { type: String, index: true },
  provider: { type: String, enum: ["setu_aa", "plaid", "mock"] },
  bank_name: String,
  account_type: { type: String, enum: ["savings", "current", "credit_card", "wallet"] },
  account_number_masked: String,
  upi_id: { type: String, default: null },
  ifsc: { type: String, default: null },
  consent_id: { type: String, default: null },
  external_account_id: { type: String, default: null },
  status: {
    type: String,
    enum: ["pending_consent", "active", "sync_error", "revoked"],
    default: "pending_consent",
  },
  balance_cents: { type: Number, default: null },
  last_synced_at: { type: String, default: null },
  created_at: String,
});
linkedAccountSchema.index({ user_id: 1, status: 1 });

const budgetSchema = new mongoose.Schema({
  _id: { type: String },
  user_id: String,
  category: String,
  monthly_limit_cents: Number,
  color: String,
  created_at: String,
});

const goalSchema = new mongoose.Schema({
  _id: { type: String },
  user_id: String,
  name: String,
  target_cents: Number,
  current_cents: Number,
  deadline: String,
  color: String,
  created_at: String,
});

export const UserModel = mongoose.model("User", userSchema);
export const TransactionModel = mongoose.model("Transaction", transactionSchema);
export const BudgetModel = mongoose.model("Budget", budgetSchema);
export const GoalModel = mongoose.model("Goal", goalSchema);
export const LinkedAccountModel = mongoose.model("LinkedAccount", linkedAccountSchema);
