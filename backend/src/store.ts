import fs from "node:fs";
import path from "node:path";
import { env } from "./env.js";

export type UserRow = {
  id: string;
  email: string;
  password_hash: string;
  first_name: string | null;
  last_name: string | null;
  phone: string | null;
  created_at: string;
};

export type TransactionRow = {
  id: string;
  user_id: string;
  type: "income" | "expense";
  category: string;
  amount_cents: number;
  date: string;
  description: string | null;
  recurring: number; // 0/1
  created_at: string;
};

export type BudgetRow = {
  id: string;
  user_id: string;
  category: string;
  monthly_limit_cents: number;
  color: string | null;
  created_at: string;
};

export type GoalRow = {
  id: string;
  user_id: string;
  name: string;
  target_cents: number;
  current_cents: number;
  deadline: string | null;
  color: string | null;
  created_at: string;
};

type DbJson = {
  users: UserRow[];
  transactions: TransactionRow[];
  budgets: BudgetRow[];
  goals: GoalRow[];
};

const emptyDb: DbJson = { users: [], transactions: [], budgets: [], goals: [] };

function ensureParentDir(filePath: string) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
}

export type Store = {
  read(): DbJson;
  write(mutator: (db: DbJson) => void): void;
};

export function createStore(): Store {
  ensureParentDir(env.databasePath);

  let cache: DbJson | null = null;

  const load = (): DbJson => {
    if (cache) return cache;
    if (!fs.existsSync(env.databasePath)) {
      cache = structuredClone(emptyDb);
      return cache;
    }
    const raw = fs.readFileSync(env.databasePath, "utf8");
    cache = raw.trim().length ? (JSON.parse(raw) as DbJson) : structuredClone(emptyDb);
    return cache;
  };

  const persist = (db: DbJson) => {
    fs.writeFileSync(env.databasePath, JSON.stringify(db, null, 2), "utf8");
  };

  return {
    read() {
      return load();
    },
    write(mutator) {
      const db = load();
      mutator(db);
      persist(db);
    },
  };
}

