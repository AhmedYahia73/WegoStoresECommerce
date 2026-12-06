import { mysqlTable, char, varchar, boolean, timestamp } from "drizzle-orm/mysql-core";
import { sql, relations } from "drizzle-orm";
import { themes } from "./themes";

export const sections = mysqlTable("sections", {
  id: char("id", { length: 36 })
    .primaryKey()
    .default(sql`(UUID())`),
  name: varchar("name", { length: 255 }).notNull(),
  theme_id: char("theme_id", { length: 36 })
    .notNull()
    .references(() => themes.id, { onDelete: "cascade" }),
  status: boolean("status").default(true).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
});

export const sectionsRelations = relations(sections, ({ one }) => ({
  theme: one(themes, {
    fields: [sections.theme_id],
    references: [themes.id],
  }),
}));
