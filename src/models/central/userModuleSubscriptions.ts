import {
  mysqlTable,
  char,
  date,
  boolean,
  mysqlEnum,
  timestamp,
  index,
} from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";
import { users } from "./users";
import { modulePackages } from "./modulePackages";

export const userModuleSubscriptions = mysqlTable(
  "user_module_subscriptions",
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
    start_date: date("start_date", { mode: "string" }).notNull(),
    end_date: date("end_date", { mode: "string" }).notNull(),
    status: mysqlEnum("status", ["active", "expired", "canceled"])
      .notNull()
      .default("active"),
    expiry_notified: boolean("expiry_notified").notNull().default(false),
    source: mysqlEnum("source", ["order", "super_admin", "wallet"])
      .notNull()
      .default("order"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
  },
  (table) => ({
    idxUserStatus: index("idx_ums_user_status").on(table.user_id, table.status),
    idxEndDate: index("idx_ums_end_date").on(table.end_date, table.status),
  })
);
