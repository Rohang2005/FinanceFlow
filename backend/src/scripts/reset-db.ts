import mongoose from "mongoose";
import { BudgetModel, GoalModel, TransactionModel, UserModel } from "../mongo.js";

async function main() {
  await Promise.all([
    UserModel.deleteMany({}),
    TransactionModel.deleteMany({}),
    BudgetModel.deleteMany({}),
    GoalModel.deleteMany({}),
  ]);

  // eslint-disable-next-line no-console
  console.log("Deleted users/transactions/budgets/goals collections");

  await mongoose.disconnect();
}

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error(err);
  process.exitCode = 1;
});

