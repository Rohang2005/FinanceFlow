/**
 * Create or promote an admin user. Do not commit secrets.
 *
 * Usage (PowerShell):
 *   $env:ADMIN_PASSWORD="YourPassword"; $env:ADMIN_EMAIL="you@example.com"; npm run admin:create
 *
 * Defaults ADMIN_EMAIL to admin@example.com if unset.
 */
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import { id, nowIso } from "../ids.js";
import { UserModel } from "../mongo.js";

const email = (process.env.ADMIN_EMAIL ?? "admin@example.com").toLowerCase().trim();
const password = process.env.ADMIN_PASSWORD?.trim();

async function main() {
  if (!password || password.length < 8) {
    console.error("Set ADMIN_PASSWORD (min 8 chars), e.g.:");
    console.error('  $env:ADMIN_PASSWORD="..."; npm run admin:create');
    process.exitCode = 1;
    return;
  }

  const password_hash = bcrypt.hashSync(password, 10);
  const existing = await UserModel.findOne({ email }).lean();

  if (existing) {
    await UserModel.updateOne(
      { email },
      { $set: { role: "admin", password_hash, currency: existing.currency ?? "USD" } },
    );
    console.log(`Updated: ${email} is now admin (password reset).`);
  } else {
    await UserModel.create({
      _id: id("usr"),
      email,
      password_hash,
      role: "admin",
      first_name: null,
      last_name: null,
      phone: null,
      created_at: nowIso(),
      currency: "USD",
    });
    console.log(`Created admin: ${email}`);
  }

  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
