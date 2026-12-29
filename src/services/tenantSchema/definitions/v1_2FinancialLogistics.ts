import { TableDef } from "../types";

/**
 * Financial & Logistics v1.2 Tenant Tables:
 * currency, customer_receivable, customer_receivable_payment,
 * revenue_category, revenue, courier, delivery_man
 */
export const V1_2_FINANCIAL_LOGISTICS_TABLES: TableDef[] = [
  {
    name: "currency",
    columns: [
      { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
      { name: "name", definition: "JSON NOT NULL" },
      { name: "code", definition: "VARCHAR(10) NOT NULL UNIQUE" },
      { name: "symbol", definition: "VARCHAR(10) NOT NULL" },
      { name: "exchange_rate", definition: "DECIMAL(14, 6) NOT NULL DEFAULT '1.000000'" },
      { name: "is_default", definition: "BOOLEAN NOT NULL DEFAULT FALSE" },
      { name: "status", definition: "ENUM('active','inactive') NOT NULL DEFAULT 'active'" },
      { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
      { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
    ],
    createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`currency\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`name\` JSON NOT NULL,
        \`code\` VARCHAR(10) NOT NULL UNIQUE,
        \`symbol\` VARCHAR(10) NOT NULL,
        \`exchange_rate\` DECIMAL(14, 6) NOT NULL DEFAULT '1.000000',
        \`is_default\` BOOLEAN NOT NULL DEFAULT FALSE,
        \`status\` ENUM('active','inactive') NOT NULL DEFAULT 'active',
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
  },
  {
    name: "customer_receivable",
    columns: [
      { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
      { name: "reference", definition: "VARCHAR(50) NOT NULL UNIQUE" },
      { name: "customer_id", definition: "CHAR(36) NOT NULL" },
      { name: "currency_id", definition: "CHAR(36) NOT NULL" },
      { name: "total_amount", definition: "DECIMAL(14, 2) NOT NULL" },
      { name: "paid_amount", definition: "DECIMAL(14, 2) NOT NULL DEFAULT '0.00'" },
      { name: "due_date", definition: "DATE NULL" },
      { name: "note", definition: "TEXT NULL" },
      { name: "created_by", definition: "CHAR(36) NULL" },
      { name: "created_by_name", definition: "VARCHAR(255) NULL" },
      { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
      { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
    ],
    createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`customer_receivable\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`reference\` VARCHAR(50) NOT NULL UNIQUE,
        \`customer_id\` CHAR(36) NOT NULL,
        \`currency_id\` CHAR(36) NOT NULL,
        \`total_amount\` DECIMAL(14, 2) NOT NULL,
        \`paid_amount\` DECIMAL(14, 2) NOT NULL DEFAULT '0.00',
        \`due_date\` DATE NULL,
        \`note\` TEXT NULL,
        \`created_by\` CHAR(36) NULL,
        \`created_by_name\` VARCHAR(255) NULL,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX \`idx_customer_receivable_customer\` (\`customer_id\`),
        INDEX \`idx_customer_receivable_due_date\` (\`due_date\`),
        FOREIGN KEY (\`customer_id\`) REFERENCES \`${db}\`.\`customer\`(\`id\`) ON DELETE RESTRICT,
        FOREIGN KEY (\`currency_id\`) REFERENCES \`${db}\`.\`currency\`(\`id\`) ON DELETE RESTRICT
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
  },
  {
    name: "customer_receivable_payment",
    columns: [
      { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
      { name: "receivable_id", definition: "CHAR(36) NOT NULL" },
      { name: "financial_account_id", definition: "CHAR(36) NOT NULL" },
      { name: "method", definition: "ENUM('cash','visa','bank_transfer','wallet') NOT NULL DEFAULT 'cash'" },
      { name: "amount", definition: "DECIMAL(14, 2) NOT NULL" },
      { name: "date", definition: "DATE NOT NULL" },
      { name: "note", definition: "TEXT NULL" },
      { name: "created_by", definition: "CHAR(36) NULL" },
      { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
    ],
    createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`customer_receivable_payment\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`receivable_id\` CHAR(36) NOT NULL,
        \`financial_account_id\` CHAR(36) NOT NULL,
        \`method\` ENUM('cash','visa','bank_transfer','wallet') NOT NULL DEFAULT 'cash',
        \`amount\` DECIMAL(14, 2) NOT NULL,
        \`date\` DATE NOT NULL,
        \`note\` TEXT NULL,
        \`created_by\` CHAR(36) NULL,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        INDEX \`idx_crp_receivable\` (\`receivable_id\`),
        INDEX \`idx_crp_account\` (\`financial_account_id\`),
        FOREIGN KEY (\`receivable_id\`) REFERENCES \`${db}\`.\`customer_receivable\`(\`id\`) ON DELETE CASCADE,
        FOREIGN KEY (\`financial_account_id\`) REFERENCES \`${db}\`.\`financial_account\`(\`id\`) ON DELETE RESTRICT
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
  },
  {
    name: "revenue_category",
    columns: [
      { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
      { name: "name", definition: "JSON NOT NULL" },
      { name: "status", definition: "ENUM('active','inactive') NOT NULL DEFAULT 'active'" },
      { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
      { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
    ],
    createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`revenue_category\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`name\` JSON NOT NULL,
        \`status\` ENUM('active','inactive') NOT NULL DEFAULT 'active',
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
  },
  {
    name: "revenue",
    columns: [
      { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
      { name: "name", definition: "JSON NOT NULL" },
      { name: "revenue_category_id", definition: "CHAR(36) NOT NULL" },
      { name: "financial_account_id", definition: "CHAR(36) NOT NULL" },
      { name: "currency_id", definition: "CHAR(36) NOT NULL" },
      { name: "amount", definition: "DECIMAL(14, 2) NOT NULL" },
      { name: "date", definition: "DATE NOT NULL" },
      { name: "created_by", definition: "CHAR(36) NULL" },
      { name: "created_by_name", definition: "VARCHAR(255) NULL" },
      { name: "note", definition: "TEXT NULL" },
      { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
      { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
    ],
    createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`revenue\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`name\` JSON NOT NULL,
        \`revenue_category_id\` CHAR(36) NOT NULL,
        \`financial_account_id\` CHAR(36) NOT NULL,
        \`currency_id\` CHAR(36) NOT NULL,
        \`amount\` DECIMAL(14, 2) NOT NULL,
        \`date\` DATE NOT NULL,
        \`created_by\` CHAR(36) NULL,
        \`created_by_name\` VARCHAR(255) NULL,
        \`note\` TEXT NULL,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX \`idx_revenue_date\` (\`date\`),
        INDEX \`idx_revenue_account\` (\`financial_account_id\`),
        INDEX \`idx_revenue_category\` (\`revenue_category_id\`),
        FOREIGN KEY (\`revenue_category_id\`) REFERENCES \`${db}\`.\`revenue_category\`(\`id\`) ON DELETE RESTRICT,
        FOREIGN KEY (\`financial_account_id\`) REFERENCES \`${db}\`.\`financial_account\`(\`id\`) ON DELETE RESTRICT,
        FOREIGN KEY (\`currency_id\`) REFERENCES \`${db}\`.\`currency\`(\`id\`) ON DELETE RESTRICT
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
  },
  {
    name: "courier",
    columns: [
      { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
      { name: "name", definition: "VARCHAR(255) NOT NULL" },
      { name: "phone", definition: "VARCHAR(50) NOT NULL" },
      { name: "address", definition: "TEXT NULL" },
      { name: "status", definition: "ENUM('active','inactive') NOT NULL DEFAULT 'active'" },
      { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
      { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
    ],
    createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`courier\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`name\` VARCHAR(255) NOT NULL,
        \`phone\` VARCHAR(50) NOT NULL,
        \`address\` TEXT NULL,
        \`status\` ENUM('active','inactive') NOT NULL DEFAULT 'active',
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
  },
  {
    name: "delivery_man",
    columns: [
      { name: "id", definition: "CHAR(36) PRIMARY KEY DEFAULT (UUID())" },
      { name: "name", definition: "VARCHAR(255) NOT NULL" },
      { name: "email", definition: "VARCHAR(255) NOT NULL UNIQUE" },
      { name: "phone", definition: "VARCHAR(50) NOT NULL" },
      { name: "status", definition: "ENUM('active','inactive') NOT NULL DEFAULT 'active'" },
      { name: "created_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP" },
      { name: "updated_at", definition: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP" },
    ],
    createSql: (db) => `
      CREATE TABLE IF NOT EXISTS \`${db}\`.\`delivery_man\` (
        \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
        \`name\` VARCHAR(255) NOT NULL,
        \`email\` VARCHAR(255) NOT NULL UNIQUE,
        \`phone\` VARCHAR(50) NOT NULL,
        \`status\` ENUM('active','inactive') NOT NULL DEFAULT 'active',
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
  },
];
