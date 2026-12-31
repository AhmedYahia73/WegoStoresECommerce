import { mysqlTable, char, decimal, timestamp, mysqlEnum, text, varchar, json } from "drizzle-orm/mysql-core";
import { sql, relations } from "drizzle-orm";
import { users } from "./users";
import { packages } from "./packages";
import { paymentMethods } from "./paymentMethods";

export interface UserOrderExtraItem {
  id: string;
  name: Record<string, string>;
  is_once: boolean;
  billing_cycle: "once" | "monthly" | "yearly";
  /** Price the client pays. */
  price: number;
  platform_price: number;
}

export const userOrderStatusEnum = mysqlEnum("status", ["pending", "approve", "reject", "faild"]);

export const userOrders = mysqlTable("user_orders", {
  id: char("id", { length: 36 })
    .primaryKey()
    .default(sql`(UUID())`),
  /** null when the order contains extras only. */
  package_id: char("package_id", { length: 36 }).references(() => packages.id, {
    onDelete: "restrict",
  }),
  /** Total the client pays: package + extras. */
  price: decimal("price", { precision: 10, scale: 2 }).notNull(),
  /** Platform total of the same items when the order was created. */
  platform_price: decimal("platform_price", { precision: 10, scale: 2 }),
  extras_snapshot: json("extras_snapshot").$type<UserOrderExtraItem[]>(),
  user_id: char("user_id", { length: 36 })
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  payment_method_id: char("payment_method_id", { length: 36 }).references(
    () => paymentMethods.id,
    { onDelete: "set null" }
  ),
  payment_method: varchar("payment_method", { length: 255 }).notNull().default("manuel"),
  status: mysqlEnum("status", ["pending", "approve", "reject", "faild"]).notNull().default("pending"),
  reject_reason: text("reject_reason"),
  receipt: varchar("receipt", { length: 500 }),
  transaction_id: varchar("transaction_id", { length: 255 }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
});

export const userOrdersRelations = relations(userOrders, ({ one }) => ({
  user: one(users, {
    fields: [userOrders.user_id],
    references: [users.id],
  }),
  package: one(packages, {
    fields: [userOrders.package_id],
    references: [packages.id],
  }),
  paymentMethod: one(paymentMethods, {
    fields: [userOrders.payment_method_id],
    references: [paymentMethods.id],
  }),
}));
