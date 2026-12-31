import { mysqlTable, char, int, decimal, timestamp } from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";

export const settings = mysqlTable("settings", {
  id: char("id", { length: 36 })
    .primaryKey()
    .default(sql`(UUID())`),
  perimission_days: int("perimission_days").notNull().default(0),
  minOrdersPerWebsitePerMonth: int("min_orders_per_website_per_month").notNull().default(10),
  minClientsPerMonth: int("min_clients_per_month").notNull().default(1),
  profitPercentage: decimal("profit_percentage", { precision: 5, scale: 2 })
    .notNull()
    .default("0.00"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
});
