import {
  mysqlTable,
  char,
  varchar,
  text,
  json,
  boolean,
  decimal,
  timestamp,
  mysqlEnum,
  index,
  uniqueIndex,
} from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";
import { users } from "./users";
import { moduleExtras } from "./moduleExtras";

export interface AffiliateSocialLinks {
  facebook: string | null;
  instagram: string | null;
  x: string | null;
  tiktok: string | null;
  youtube: string | null;
  linkedin: string | null;
  snapchat: string | null;
  website: string | null;
}

export interface PayoutMethodInput {
  key: string;
  label: string;
  required: boolean;
}

/** Affiliate account, with its branding and its single white-label domain. */
export const affiliates = mysqlTable("affiliates", {
  id: char("id", { length: 36 })
    .primaryKey()
    .default(sql`(UUID())`),
  name: varchar("name", { length: 255 }).notNull(),
  email: varchar("email", { length: 255 }).notNull().unique(),
  phone: varchar("phone", { length: 50 }).notNull(),
  password: varchar("password", { length: 255 }).notNull(),
  social_links: json("social_links").$type<AffiliateSocialLinks>(),
  /** File name inside the private uploads folder. Never a public URL. */
  national_id_image: varchar("national_id_image", { length: 255 }).notNull(),
  email_verified: boolean("email_verified").notNull().default(false),
  /** SHA-256 of the token sent by email. */
  verification_token: varchar("verification_token", { length: 64 }),
  verification_expires_at: timestamp("verification_expires_at"),
  approval_status: mysqlEnum("approval_status", ["pending", "approved", "rejected"])
    .notNull()
    .default("pending"),
  reject_reason: text("reject_reason"),
  status: mysqlEnum("status", ["active", "inactive"]).notNull().default("active"),

  brand_name: varchar("brand_name", { length: 255 }),
  logo: varchar("logo", { length: 500 }),
  primary_color: varchar("primary_color", { length: 7 }),
  secondary_color: varchar("secondary_color", { length: 7 }),

  domain_type: mysqlEnum("domain_type", ["subdomain", "custom"]),
  /** Bare name without the `api-` prefix. */
  subdomain: varchar("subdomain", { length: 63 }).unique(),
  custom_domain: varchar("custom_domain", { length: 255 }).unique(),
  domain_status: mysqlEnum("domain_status", ["pending_dns", "active"]),
  domain_ssl: boolean("domain_ssl").notNull().default(false),
  domain_created_at: timestamp("domain_created_at"),

  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
});

/** Selling price set by an affiliate on a package or an extra. */
export const affiliatePrices = mysqlTable(
  "affiliate_prices",
  {
    id: char("id", { length: 36 })
      .primaryKey()
      .default(sql`(UUID())`),
    affiliate_id: char("affiliate_id", { length: 36 })
      .notNull()
      .references(() => affiliates.id, { onDelete: "cascade" }),
    item_type: mysqlEnum("item_type", ["package", "extra"]).notNull(),
    item_id: char("item_id", { length: 36 }).notNull(),
    price: decimal("price", { precision: 10, scale: 2 }),
    monthly_price: decimal("monthly_price", { precision: 10, scale: 2 }),
    yearly_price: decimal("yearly_price", { precision: 10, scale: 2 }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
  },
  (table) => [
    uniqueIndex("uq_affiliate_price_item").on(
      table.affiliate_id,
      table.item_type,
      table.item_id
    ),
  ]
);

/** Extras an affiliate chose for a store it created. They work only after the client pays. */
export const affiliateStoreExtras = mysqlTable(
  "affiliate_store_extras",
  {
    id: char("id", { length: 36 })
      .primaryKey()
      .default(sql`(UUID())`),
    user_id: char("user_id", { length: 36 })
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    extra_id: char("extra_id", { length: 36 })
      .notNull()
      .references(() => moduleExtras.id, { onDelete: "cascade" }),
    billing_cycle: mysqlEnum("billing_cycle", ["once", "monthly", "yearly"]).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [uniqueIndex("uq_affiliate_store_extra").on(table.user_id, table.extra_id)]
);

/** Profit of one accepted client payment. `user_order_id` is unique, so a payment pays once. */
export const affiliateProfits = mysqlTable(
  "affiliate_profits",
  {
    id: char("id", { length: 36 })
      .primaryKey()
      .default(sql`(UUID())`),
    affiliate_id: char("affiliate_id", { length: 36 })
      .notNull()
      .references(() => affiliates.id, { onDelete: "restrict" }),
    user_id: char("user_id", { length: 36 }).references(() => users.id, {
      onDelete: "set null",
    }),
    client_name: varchar("client_name", { length: 255 }).notNull(),
    /** Not a foreign key: the profit must survive deleting the order. */
    user_order_id: char("user_order_id", { length: 36 }).notNull().unique(),
    order_type: mysqlEnum("order_type", ["package", "extras"]).notNull(),
    platform_price: decimal("platform_price", { precision: 10, scale: 2 }).notNull(),
    affiliate_price: decimal("affiliate_price", { precision: 10, scale: 2 }).notNull(),
    profit_percentage: decimal("profit_percentage", { precision: 5, scale: 2 }).notNull(),
    percentage_profit: decimal("percentage_profit", { precision: 10, scale: 2 }).notNull(),
    markup_profit: decimal("markup_profit", { precision: 10, scale: 2 }).notNull(),
    profit: decimal("profit", { precision: 10, scale: 2 }).notNull(),
    /** Cairo calendar month of the acceptance, `YYYY-MM`. */
    month: char("month", { length: 7 }).notNull(),
    status: mysqlEnum("status", ["pending", "credited", "expired"])
      .notNull()
      .default("pending"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    credited_at: timestamp("credited_at"),
  },
  (table) => [index("idx_affiliate_profit_month").on(table.affiliate_id, table.status, table.month)]
);

/** How affiliates receive money. Separate from `payment_methods`, which clients pay with. */
export const payoutMethods = mysqlTable("payout_methods", {
  id: char("id", { length: 36 })
    .primaryKey()
    .default(sql`(UUID())`),
  name: varchar("name", { length: 255 }).notNull(),
  inputs: json("inputs").$type<PayoutMethodInput[]>().notNull(),
  status: mysqlEnum("status", ["active", "inactive"]).notNull().default("active"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
});

export const affiliatePayouts = mysqlTable(
  "affiliate_payouts",
  {
    id: char("id", { length: 36 })
      .primaryKey()
      .default(sql`(UUID())`),
    affiliate_id: char("affiliate_id", { length: 36 })
      .notNull()
      .references(() => affiliates.id, { onDelete: "restrict" }),
    payout_method_id: char("payout_method_id", { length: 36 })
      .notNull()
      .references(() => payoutMethods.id, { onDelete: "restrict" }),
    amount: decimal("amount", { precision: 10, scale: 2 }).notNull(),
    inputs: json("inputs").$type<Record<string, string>>().notNull(),
    status: mysqlEnum("status", ["pending", "accepted", "rejected"])
      .notNull()
      .default("pending"),
    reject_reason: text("reject_reason"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    decided_at: timestamp("decided_at"),
  },
  (table) => [index("idx_affiliate_payout_status").on(table.affiliate_id, table.status)]
);
