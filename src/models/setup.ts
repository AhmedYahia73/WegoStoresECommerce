import mysql from "mysql2/promise";
import "dotenv/config";
import { syncCentralSchema } from "../utils/syncCentralSchema";
import { syncAffiliateSchema } from "../utils/syncAffiliateSchema";

async function createDatabaseAndTables() {
  const host = process.env.DB_HOST || "127.0.0.1";
  const port = Number(process.env.DB_PORT) || 3306;
  const user = process.env.DB_USER || "root";
  const password = process.env.DB_PASSWORD || "";
  const dbName = process.env.DB_NAME || "wegostore";

  console.log(`Connecting to MySQL on ${host}:${port} as ${user}...`);

  const connection = await mysql.createConnection({
    host,
    port,
    user,
    password,
  });

  // 1. Create central database if it does not exist
  await connection.query(
    `CREATE DATABASE IF NOT EXISTS \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`
  );
  console.log(`✓ Database "${dbName}" checked/created successfully.`);

  // 2. Select the database
  await connection.query(`USE \`${dbName}\`;`);

  // 3. Create / sync central tables
  await connection.query("SET FOREIGN_KEY_CHECKS = 0;");
  await syncCentralSchema(connection, dbName);

  // Table 1: admins
  await connection.query(`
    CREATE TABLE IF NOT EXISTS \`admins\` (
      \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
      \`name\` VARCHAR(255) NOT NULL,
      \`email\` VARCHAR(255) NOT NULL UNIQUE,
      \`password\` VARCHAR(255) NOT NULL,
      \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  // Table 2: packages
  await connection.query(`
    CREATE TABLE IF NOT EXISTS \`packages\` (
      \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
      \`name\` JSON NOT NULL,
      \`price\` DECIMAL(10, 2) NOT NULL,
      \`orders_from\` INT NOT NULL DEFAULT 0,
      \`orders_to\` INT NULL,
      \`sort\` INT NOT NULL DEFAULT 0,
      \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  // Table 3: payment_methods
  await connection.query(`
    CREATE TABLE IF NOT EXISTS \`payment_methods\` (
      \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
      \`name\` VARCHAR(255) NOT NULL,
      \`icon\` VARCHAR(500) NOT NULL,
      \`description\` TEXT,
      \`status\` BOOLEAN NOT NULL DEFAULT 1,
      \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  // Table 4: users (Tenants)
  await connection.query(`
    CREATE TABLE IF NOT EXISTS \`users\` (
      \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
      \`name\` VARCHAR(255) NOT NULL,
      \`email\` VARCHAR(255) NOT NULL UNIQUE,
      \`subdomain\` VARCHAR(255) NOT NULL UNIQUE,
      \`phone\` VARCHAR(50) NOT NULL UNIQUE,
      \`sales_name\` VARCHAR(255) NULL,
      \`password\` VARCHAR(255) NOT NULL,
      \`code\` VARCHAR(20) NULL,
      \`package_id\` CHAR(36),
      \`orders_from\` INT NOT NULL DEFAULT 0,
      \`orders_to\` INT DEFAULT 0,
      \`orders\` INT NOT NULL DEFAULT 0,
      \`upgrade_notified\` BOOLEAN NOT NULL DEFAULT 0,
      \`wallet\` DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
      \`start_date\` DATE,
      \`end_date\` DATE,
      \`date_blocked\` DATE NULL,
      \`custom_domain\` VARCHAR(255) NULL UNIQUE,
      \`custom_domain_status\` ENUM('pending_dns', 'active', 'failed', 'disabled') NULL,
      \`custom_domain_ssl\` BOOLEAN NOT NULL DEFAULT 0,
      \`custom_domain_created_at\` TIMESTAMP NULL,
      \`custom_domain_verified_at\` TIMESTAMP NULL,
      \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      CONSTRAINT \`fk_users_package\` FOREIGN KEY (\`package_id\`) REFERENCES \`packages\` (\`id\`) ON DELETE SET NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  // Table 5: orders
  await connection.query(`
    CREATE TABLE IF NOT EXISTS \`orders\` (
      \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
      \`user_id\` CHAR(36) NOT NULL,
      \`total\` DECIMAL(10, 2) NOT NULL,
      \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      CONSTRAINT \`fk_orders_user\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\` (\`id\`) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  // Table 6: user_orders
  await connection.query(`
    CREATE TABLE IF NOT EXISTS \`user_orders\` (
      \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
      \`package_id\` CHAR(36) NOT NULL,
      \`price\` DECIMAL(10, 2) NOT NULL,
      \`user_id\` CHAR(36) NOT NULL,
      \`payment_method_id\` CHAR(36),
      \`payment_method\` VARCHAR(255) NOT NULL DEFAULT 'manuel',
      \`status\` ENUM('pending', 'approve', 'reject', 'faild') NOT NULL DEFAULT 'pending',
      \`reject_reason\` TEXT,
      \`receipt\` VARCHAR(500),
      \`transaction_id\` VARCHAR(255),
      \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      CONSTRAINT \`fk_user_orders_package\` FOREIGN KEY (\`package_id\`) REFERENCES \`packages\` (\`id\`) ON DELETE RESTRICT,
      CONSTRAINT \`fk_user_orders_user\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\` (\`id\`) ON DELETE CASCADE,
      CONSTRAINT \`fk_user_orders_payment_method\` FOREIGN KEY (\`payment_method_id\`) REFERENCES \`payment_methods\` (\`id\`) ON DELETE SET NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  // Table 7: wallet_orders
  await connection.query(`
    CREATE TABLE IF NOT EXISTS \`wallet_orders\` (
      \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
      \`wallet\` DECIMAL(10, 2) NOT NULL,
      \`user_id\` CHAR(36) NOT NULL,
      \`status\` ENUM('pending', 'approve', 'reject', 'faild') NOT NULL DEFAULT 'pending',
      \`reject_reason\` TEXT,
      \`receipt\` VARCHAR(500),
      \`transaction_id\` VARCHAR(255),
      \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      CONSTRAINT \`fk_wallet_orders_user\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\` (\`id\`) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  // Table 8: paymob
  await connection.query(`
    CREATE TABLE IF NOT EXISTS \`paymob\` (
      \`id\` CHAR(36) NOT NULL DEFAULT (UUID()),
      \`name\` JSON NOT NULL,
      \`logo\` VARCHAR(500) NOT NULL,
      \`api_key\` TEXT NOT NULL,
      \`iframe_id\` VARCHAR(255) NOT NULL,
      \`integration_id\` VARCHAR(255) NOT NULL,
      \`hmac\` TEXT NOT NULL,
      \`type\` ENUM('test', 'live') NOT NULL DEFAULT 'test',
      \`status\` BOOLEAN NOT NULL DEFAULT true,
      \`callback_url\` VARCHAR(500) DEFAULT '{subdomain}/api/paymob_callback',
      \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (\`id\`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  // Table 9: settings
  await connection.query(`
    CREATE TABLE IF NOT EXISTS \`settings\` (
      \`id\` CHAR(36) NOT NULL DEFAULT (UUID()),
      \`perimission_days\` INT NOT NULL DEFAULT 0,
      \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (\`id\`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  // Table 10: themes
  await connection.query(`
    CREATE TABLE IF NOT EXISTS \`themes\` (
      \`id\` CHAR(36) NOT NULL DEFAULT (UUID()),
      \`name\` VARCHAR(255) NOT NULL UNIQUE,
      \`status\` BOOLEAN NOT NULL DEFAULT true,
      \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (\`id\`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  // Table 11: sections
  await connection.query(`
    CREATE TABLE IF NOT EXISTS \`sections\` (
      \`id\` CHAR(36) NOT NULL DEFAULT (UUID()),
      \`name\` VARCHAR(255) NOT NULL,
      \`status\` BOOLEAN NOT NULL DEFAULT true,
      \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (\`id\`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  // Table 12: theme_sections (many-to-many between sections and themes)
  await connection.query(`
    CREATE TABLE IF NOT EXISTS \`theme_sections\` (
      \`id\` CHAR(36) NOT NULL DEFAULT (UUID()),
      \`section_id\` CHAR(36) NOT NULL,
      \`theme_id\` CHAR(36) NOT NULL,
      \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (\`id\`),
      UNIQUE KEY \`uq_theme_section\` (\`section_id\`, \`theme_id\`),
      CONSTRAINT \`fk_theme_sections_section\` FOREIGN KEY (\`section_id\`) REFERENCES \`sections\` (\`id\`) ON DELETE CASCADE,
      CONSTRAINT \`fk_theme_sections_theme\` FOREIGN KEY (\`theme_id\`) REFERENCES \`themes\` (\`id\`) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  // Migrate legacy sections.theme_id -> theme_sections if column still exists
  const [legacyThemeIdCols]: any = await connection.query(
    `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'sections' AND COLUMN_NAME = 'theme_id'`,
    [dbName]
  );
  if (Array.isArray(legacyThemeIdCols) && legacyThemeIdCols.length > 0) {
    await connection.query(`
      INSERT IGNORE INTO \`theme_sections\` (\`id\`, \`section_id\`, \`theme_id\`)
      SELECT UUID(), \`id\`, \`theme_id\` FROM \`sections\` WHERE \`theme_id\` IS NOT NULL;
    `);
    const [fkRows]: any = await connection.query(
      `SELECT CONSTRAINT_NAME FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'sections' AND COLUMN_NAME = 'theme_id' AND REFERENCED_TABLE_NAME IS NOT NULL`,
      [dbName]
    );
    for (const fk of fkRows || []) {
      await connection.query(`ALTER TABLE \`sections\` DROP FOREIGN KEY \`${fk.CONSTRAINT_NAME}\`;`);
    }
    await connection.query(`ALTER TABLE \`sections\` DROP COLUMN \`theme_id\`;`);
    console.log("  ✓ Migrated legacy sections.theme_id to theme_sections");
  }

  // Table 13: section_themes
  await connection.query(`
    CREATE TABLE IF NOT EXISTS \`section_themes\` (
      \`id\` CHAR(36) NOT NULL DEFAULT (UUID()),
      \`name\` VARCHAR(255) NOT NULL,
      \`section_id\` CHAR(36) NOT NULL,
      \`status\` BOOLEAN NOT NULL DEFAULT true,
      \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (\`id\`),
      CONSTRAINT \`fk_section_themes_section\` FOREIGN KEY (\`section_id\`) REFERENCES \`sections\` (\`id\`) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  // Needed on an empty database, where syncCentralSchema ran before the base tables existed
  await syncAffiliateSchema(connection, dbName);

  await connection.query("SET FOREIGN_KEY_CHECKS = 1;");

  console.log(`✓ All central tables verified/created successfully in "${dbName}":`);
  console.log(`  - admins`);
  console.log(`  - packages`);
  console.log(`  - payment_methods`);
  console.log(`  - users`);
  console.log(`  - orders`);
  console.log(`  - user_orders`);
  console.log(`  - wallet_orders`);
  console.log(`  - paymob`);
  console.log(`  - settings`);
  console.log(`  - themes`);
  console.log(`  - sections`);
  console.log(`  - section_themes`);
  console.log(`  - affiliates, affiliate_prices, affiliate_store_extras`);
  console.log(`  - affiliate_profits, affiliate_payouts, payout_methods`);

  await connection.end();
}

createDatabaseAndTables().catch((err) => {
  console.error("❌ Fatal error setting up central database:", err);
  process.exit(1);
});
