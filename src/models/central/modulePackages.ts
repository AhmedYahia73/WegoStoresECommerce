import {
  mysqlTable,
  char,
  json,
  decimal,
  int,
  boolean,
  timestamp,
} from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";

export interface ModuleFeaturesMap {
  // POS Suite Features
  pos_core?: boolean;
  branches?: boolean;
  pos_pricing?: boolean;
  financial_accounts?: boolean;
  expenses_revenues?: boolean;
  installments_receivables?: boolean;
  pos_reports_ledger?: boolean;
  // Supplier & Inventory Suite Features
  suppliers?: boolean;
  warehouses_units?: boolean;
  purchases?: boolean;
  payables?: boolean;
  transfers_stocking?: boolean;
  currencies?: boolean;
}

export const POS_FEATURE_KEYS: Array<keyof ModuleFeaturesMap> = [
  "pos_core",
  "branches",
  "pos_pricing",
  "financial_accounts",
  "expenses_revenues",
  "installments_receivables",
  "pos_reports_ledger",
];

export const SUPPLIER_FEATURE_KEYS: Array<keyof ModuleFeaturesMap> = [
  "suppliers",
  "warehouses_units",
  "purchases",
  "payables",
  "transfers_stocking",
  "currencies",
];

export const ALL_MODULE_FEATURE_KEYS: Array<keyof ModuleFeaturesMap> = [
  ...POS_FEATURE_KEYS,
  ...SUPPLIER_FEATURE_KEYS,
];

/**
 * Normalizes a package's boolean features map.
 * Any feature not explicitly set defaults to `true` when its parent flag (`pos` or `supplier`) is true, else `false`.
 */
export function normalizeModuleFeatures(
  pos: boolean,
  supplier: boolean,
  rawFeatures?: ModuleFeaturesMap | null
): Required<ModuleFeaturesMap> {
  const input = rawFeatures && typeof rawFeatures === "object" ? rawFeatures : {};
  const result: Record<string, boolean> = {};
  for (const k of POS_FEATURE_KEYS) {
    result[k] = typeof input[k] === "boolean" ? Boolean(input[k]) : Boolean(pos);
  }
  for (const k of SUPPLIER_FEATURE_KEYS) {
    result[k] = typeof input[k] === "boolean" ? Boolean(input[k]) : Boolean(supplier);
  }
  return result as unknown as Required<ModuleFeaturesMap>;
}

export const modulePackages = mysqlTable("module_packages", {
  id: char("id", { length: 36 })
    .primaryKey()
    .default(sql`(UUID())`),
  name: json("name").$type<Record<string, string>>().notNull(),
  description: json("description").$type<Record<string, string>>(),
  price: decimal("price", { precision: 10, scale: 2 }).notNull(),
  service_fees: decimal("service_fees", { precision: 10, scale: 2 }).notNull().default("0.00"),
  duration_months: int("duration_months").notNull().default(1),
  pos: boolean("pos").notNull().default(false),
  supplier: boolean("supplier").notNull().default(false),
  features: json("features").$type<ModuleFeaturesMap>().notNull(),
  status: boolean("status").notNull().default(true),
  sort: int("sort").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
});
