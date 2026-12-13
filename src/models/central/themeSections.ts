import { mysqlTable, char, timestamp, uniqueIndex } from "drizzle-orm/mysql-core";
import { sql, relations } from "drizzle-orm";
import { sections } from "./sections";
import { themes } from "./themes";

export const themeSections = mysqlTable(
  "theme_sections",
  {
    id: char("id", { length: 36 })
      .primaryKey()
      .default(sql`(UUID())`),
    section_id: char("section_id", { length: 36 })
      .notNull()
      .references(() => sections.id, { onDelete: "cascade" }),
    theme_id: char("theme_id", { length: 36 })
      .notNull()
      .references(() => themes.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
  },
  (table) => [uniqueIndex("uq_theme_section").on(table.section_id, table.theme_id)]
);

export const themeSectionsRelations = relations(themeSections, ({ one }) => ({
  section: one(sections, {
    fields: [themeSections.section_id],
    references: [sections.id],
  }),
  theme: one(themes, {
    fields: [themeSections.theme_id],
    references: [themes.id],
  }),
}));
