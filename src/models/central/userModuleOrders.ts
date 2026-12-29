import {
  mysqlTable,
  char,
  decimal,
  int,
  varchar,
  text,
  json,
  mysqlEnum,
  timestamp,
  index,
} from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";
import { users } from "./users";
import { modulePackages } from "./modulePackages";
import { paymentMethods } from "./paymentMethods";

export interface OrderExtraSnapshotItem {
  id: string;
  name: Record<string, string>;
  is_once: boolean;
  billing_cycle: "once" | "monthly" | "yearly";
  price: number;
}

export const userModuleOrders = mysqlTable(
  "user_module_orders",
  {
    id: char("id", { length: 36 })
      .primaryKey()
      .default(sql`(UUID())`),
    user_id: char("user_id", { length: 36 })
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    module_package_id: char("module_package_id", { length: 36 })
      .notNull()
      .references(() => modulePackages.id, { onDelete: "restrict" }),
    order_type: mysqlEnum("order_type", ["new", "renewal"]).notNull().default("new"),
    package_price: decimal("package_price", { precision: 10, scale: 2 }).notNull().default("0.00"),
    service_fees: decimal("service_fees", { precision: 10, scale: 2 }).notNull().default("0.00"),
    extras_total: decimal("extras_total", { precision: 10, scale: 2 }).notNull().default("0.00"),
    extras_snapshot: json("extras_snapshot").$type<OrderExtraSnapshotItem[]>(),
    price: decimal("price", { precision: 10, scale: 2 }).notNull(),
    duration_months: int("duration_months").notNull().default(1),
    payment_method_id: char("payment_method_id", { length: 36 }).references(
      () => paymentMethods.id,
      { onDelete: "set null" }
    ),
    payment_method: varchar("payment_method", { length: 255 }).notNull().default("manuel"),
    status: mysqlEnum("status", ["pending", "approve", "reject", "faild"])
      .notNull()
      .default("pending"),
    reject_reason: text("reject_reason"),
    receipt: varchar("receipt", { length: 500 }),
    transaction_id: varchar("transaction_id", { length: 255 }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
  },
  (table) => ({
    idxUserStatus: index("idx_umo_user_status").on(table.user_id, table.status),
  })
);
