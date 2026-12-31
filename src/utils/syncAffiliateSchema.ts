import type { Connection, RowDataPacket } from "mysql2/promise";

/**
 * Creates the affiliate tables and adds the affiliate columns to existing central tables.
 * Safe to run many times, and never drops data. A missing base table is skipped, so on an
 * empty database it must run after the base tables are created.
 */
export async function syncAffiliateSchema(connection: Connection, dbName: string): Promise<void> {
  const tableSuffix = "ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci";

  const [baseRows] = await connection.query<RowDataPacket[]>(
    `SELECT TABLE_NAME, COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = ? AND TABLE_NAME IN ('settings', 'module_extras', 'users', 'user_orders')`,
    [dbName]
  );
  const columns = new Map<string, Set<string>>();
  for (const row of baseRows) {
    const table = String(row.TABLE_NAME);
    if (!columns.has(table)) columns.set(table, new Set());
    columns.get(table)!.add(String(row.COLUMN_NAME));
  }
  if (!columns.has("users") || !columns.has("module_extras")) return;

  await connection.query(`
    CREATE TABLE IF NOT EXISTS \`affiliates\` (
      \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
      \`name\` VARCHAR(255) NOT NULL,
      \`email\` VARCHAR(255) NOT NULL UNIQUE,
      \`phone\` VARCHAR(50) NOT NULL,
      \`password\` VARCHAR(255) NOT NULL,
      \`social_links\` JSON NULL,
      \`national_id_image\` VARCHAR(255) NOT NULL,
      \`email_verified\` BOOLEAN NOT NULL DEFAULT 0,
      \`verification_token\` VARCHAR(64) NULL,
      \`verification_expires_at\` TIMESTAMP NULL,
      \`approval_status\` ENUM('pending', 'approved', 'rejected') NOT NULL DEFAULT 'pending',
      \`reject_reason\` TEXT NULL,
      \`status\` ENUM('active', 'inactive') NOT NULL DEFAULT 'active',
      \`brand_name\` VARCHAR(255) NULL,
      \`logo\` VARCHAR(500) NULL,
      \`primary_color\` VARCHAR(7) NULL,
      \`secondary_color\` VARCHAR(7) NULL,
      \`domain_type\` ENUM('subdomain', 'custom') NULL,
      \`subdomain\` VARCHAR(63) NULL UNIQUE,
      \`custom_domain\` VARCHAR(255) NULL UNIQUE,
      \`domain_status\` ENUM('pending_dns', 'active') NULL,
      \`domain_ssl\` BOOLEAN NOT NULL DEFAULT 0,
      \`domain_created_at\` TIMESTAMP NULL,
      \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ${tableSuffix};
  `);

  const addColumn = async (table: string, column: string, definition: string) => {
    const existing = columns.get(table);
    if (!existing || existing.has(column)) return;
    await connection.query(`ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${definition};`);
  };

  await addColumn("settings", "min_orders_per_website_per_month", "INT NOT NULL DEFAULT 10");
  await addColumn("settings", "min_clients_per_month", "INT NOT NULL DEFAULT 1");
  await addColumn("settings", "profit_percentage", "DECIMAL(5, 2) NOT NULL DEFAULT 0.00");

  await addColumn("module_extras", "pos", "BOOLEAN NOT NULL DEFAULT 0");

  await addColumn("users", "affiliate_id", "CHAR(36) NULL");
  await addColumn("users", "affiliate_source", "ENUM('affiliate', 'signup') NULL");
  await addColumn("users", "affiliate_joined_at", "TIMESTAMP NULL");
  const [fkRows] = await connection.query<RowDataPacket[]>(
    `SELECT CONSTRAINT_NAME FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE
     WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'users' AND COLUMN_NAME = 'affiliate_id'
       AND REFERENCED_TABLE_NAME IS NOT NULL`,
    [dbName]
  );
  if (fkRows.length === 0) {
    await connection.query(
      "ALTER TABLE `users` ADD CONSTRAINT `fk_users_affiliate` FOREIGN KEY (`affiliate_id`) REFERENCES `affiliates` (`id`) ON DELETE SET NULL;"
    );
  }

  if (columns.has("user_orders")) {
    await addColumn("user_orders", "platform_price", "DECIMAL(10, 2) NULL");
    await addColumn("user_orders", "extras_snapshot", "JSON NULL");
    // An order can contain extras only. Keep the current collation so the foreign key stays valid.
    const [pkgCol] = await connection.query<RowDataPacket[]>(
      `SELECT CHARACTER_SET_NAME AS cs, COLLATION_NAME AS co FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'user_orders' AND COLUMN_NAME = 'package_id'
         AND IS_NULLABLE = 'NO'`,
      [dbName]
    );
    if (pkgCol[0]) {
      await connection.query(
        `ALTER TABLE \`user_orders\` MODIFY COLUMN \`package_id\` CHAR(36) CHARACTER SET ${pkgCol[0].cs} COLLATE ${pkgCol[0].co} NULL;`
      );
    }
  }

  await connection.query(`
    CREATE TABLE IF NOT EXISTS \`affiliate_prices\` (
      \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
      \`affiliate_id\` CHAR(36) NOT NULL,
      \`item_type\` ENUM('package', 'extra') NOT NULL,
      \`item_id\` CHAR(36) NOT NULL,
      \`price\` DECIMAL(10, 2) NULL,
      \`monthly_price\` DECIMAL(10, 2) NULL,
      \`yearly_price\` DECIMAL(10, 2) NULL,
      \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY \`uq_affiliate_price_item\` (\`affiliate_id\`, \`item_type\`, \`item_id\`),
      FOREIGN KEY (\`affiliate_id\`) REFERENCES \`affiliates\` (\`id\`) ON DELETE CASCADE
    ) ${tableSuffix};
  `);

  await connection.query(`
    CREATE TABLE IF NOT EXISTS \`affiliate_store_extras\` (
      \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
      \`user_id\` CHAR(36) NOT NULL,
      \`extra_id\` CHAR(36) NOT NULL,
      \`billing_cycle\` ENUM('once', 'monthly', 'yearly') NOT NULL,
      \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY \`uq_affiliate_store_extra\` (\`user_id\`, \`extra_id\`),
      FOREIGN KEY (\`user_id\`) REFERENCES \`users\` (\`id\`) ON DELETE CASCADE,
      FOREIGN KEY (\`extra_id\`) REFERENCES \`module_extras\` (\`id\`) ON DELETE CASCADE
    ) ${tableSuffix};
  `);

  await connection.query(`
    CREATE TABLE IF NOT EXISTS \`affiliate_profits\` (
      \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
      \`affiliate_id\` CHAR(36) NOT NULL,
      \`user_id\` CHAR(36) NULL,
      \`client_name\` VARCHAR(255) NOT NULL,
      \`user_order_id\` CHAR(36) NOT NULL UNIQUE,
      \`order_type\` ENUM('package', 'extras') NOT NULL,
      \`platform_price\` DECIMAL(10, 2) NOT NULL,
      \`affiliate_price\` DECIMAL(10, 2) NOT NULL,
      \`profit_percentage\` DECIMAL(5, 2) NOT NULL,
      \`percentage_profit\` DECIMAL(10, 2) NOT NULL,
      \`markup_profit\` DECIMAL(10, 2) NOT NULL,
      \`profit\` DECIMAL(10, 2) NOT NULL,
      \`month\` CHAR(7) NOT NULL,
      \`status\` ENUM('pending', 'credited', 'expired') NOT NULL DEFAULT 'pending',
      \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      \`credited_at\` TIMESTAMP NULL,
      INDEX \`idx_affiliate_profit_month\` (\`affiliate_id\`, \`status\`, \`month\`),
      FOREIGN KEY (\`affiliate_id\`) REFERENCES \`affiliates\` (\`id\`) ON DELETE RESTRICT,
      FOREIGN KEY (\`user_id\`) REFERENCES \`users\` (\`id\`) ON DELETE SET NULL
    ) ${tableSuffix};
  `);

  await connection.query(`
    CREATE TABLE IF NOT EXISTS \`payout_methods\` (
      \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
      \`name\` VARCHAR(255) NOT NULL,
      \`inputs\` JSON NOT NULL,
      \`status\` ENUM('active', 'inactive') NOT NULL DEFAULT 'active',
      \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ${tableSuffix};
  `);

  await connection.query(`
    CREATE TABLE IF NOT EXISTS \`affiliate_payouts\` (
      \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
      \`affiliate_id\` CHAR(36) NOT NULL,
      \`payout_method_id\` CHAR(36) NOT NULL,
      \`amount\` DECIMAL(10, 2) NOT NULL,
      \`inputs\` JSON NOT NULL,
      \`status\` ENUM('pending', 'accepted', 'rejected') NOT NULL DEFAULT 'pending',
      \`reject_reason\` TEXT NULL,
      \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      \`decided_at\` TIMESTAMP NULL,
      INDEX \`idx_affiliate_payout_status\` (\`affiliate_id\`, \`status\`),
      FOREIGN KEY (\`affiliate_id\`) REFERENCES \`affiliates\` (\`id\`) ON DELETE RESTRICT,
      FOREIGN KEY (\`payout_method_id\`) REFERENCES \`payout_methods\` (\`id\`) ON DELETE RESTRICT
    ) ${tableSuffix};
  `);
}
