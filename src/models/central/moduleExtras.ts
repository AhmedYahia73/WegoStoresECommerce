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

export const moduleExtras = mysqlTable("module_extras", {
  id: char("id", { length: 36 })
    .primaryKey()
    .default(sql`(UUID())`),
  name: json("name").$type<Record<string, string>>().notNull(),
  description: json("description").$type<Record<string, string>>(),
  is_once: boolean("is_once").notNull().default(false),
  price: decimal("price", { precision: 10, scale: 2 }),
  monthly_price: decimal("monthly_price", { precision: 10, scale: 2 }),
  yearly_price: decimal("yearly_price", { precision: 10, scale: 2 }),
  /** Belongs to the POS, so affiliates cannot sell it. */
  pos: boolean("pos").notNull().default(false),
  status: boolean("status").notNull().default(true),
  sort: int("sort").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
});
