import type { Connection, RowDataPacket } from "mysql2/promise";
import { syncAffiliateSchema } from "./syncAffiliateSchema";

/**
 * Inspects INFORMATION_SCHEMA for the central database and alters existing
 * central tables (`packages`, `users`, `user_orders`) so they match the
 * latest schema definitions without losing existing data.
 */
export async function syncCentralSchema(connection: Connection, dbName: string): Promise<void> {
  const [rows] = await connection.query<RowDataPacket[]>(
    `
    SELECT TABLE_NAME, COLUMN_NAME
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = ?
      AND TABLE_NAME IN ('packages', 'users', 'user_orders', 'wallet_orders', 'discounts')
    `,
    [dbName]
  );

  const tableCols = new Map<string, Set<string>>();
  for (const row of rows) {
    const tableName = String(row.TABLE_NAME);
    const colName = String(row.COLUMN_NAME);
    if (!tableCols.has(tableName)) {
      tableCols.set(tableName, new Set());
    }
    tableCols.get(tableName)!.add(colName);
  }

  // 1. Sync `packages`
  const pkgCols = tableCols.get("packages");
  if (pkgCols) {
    if (!pkgCols.has("orders_from")) {
      await connection.query(
        "ALTER TABLE `packages` ADD COLUMN `orders_from` INT NOT NULL DEFAULT 0;"
      );
    }
    if (!pkgCols.has("orders_to")) {
      await connection.query(
        "ALTER TABLE `packages` ADD COLUMN `orders_to` INT NULL;"
      );
    } else {
      await connection.query(
        "ALTER TABLE `packages` MODIFY COLUMN `orders_to` INT NULL;"
      );
    }
    if (!pkgCols.has("sort")) {
      await connection.query(
        "ALTER TABLE `packages` ADD COLUMN `sort` INT NOT NULL DEFAULT 0;"
      );
    }
    if (pkgCols.has("type")) {
      await connection.query("ALTER TABLE `packages` DROP COLUMN `type`;");
    }
    if (pkgCols.has("status")) {
      await connection.query("ALTER TABLE `packages` DROP COLUMN `status`;");
    }
  }

  // 2. Sync `users`
  const userCols = tableCols.get("users");
  if (userCols) {
    if (!userCols.has("orders_from")) {
      await connection.query(
        "ALTER TABLE `users` ADD COLUMN `orders_from` INT NOT NULL DEFAULT 0;"
      );
    }
    if (!userCols.has("orders_to")) {
      await connection.query(
        "ALTER TABLE `users` ADD COLUMN `orders_to` INT DEFAULT 0;"
      );
    } else {
      await connection.query(
        "ALTER TABLE `users` MODIFY COLUMN `orders_to` INT DEFAULT 0;"
      );
    }
    if (!userCols.has("orders")) {
      await connection.query(
        "ALTER TABLE `users` ADD COLUMN `orders` INT NOT NULL DEFAULT 0;"
      );
    }
    if (!userCols.has("upgrade_notified")) {
      await connection.query(
        "ALTER TABLE `users` ADD COLUMN `upgrade_notified` BOOLEAN NOT NULL DEFAULT 0;"
      );
    }
    if (!userCols.has("wallet")) {
      await connection.query(
        "ALTER TABLE `users` ADD COLUMN `wallet` DECIMAL(10, 2) NOT NULL DEFAULT 0.00;"
      );
    }
    if (!userCols.has("date_blocked")) {
      await connection.query(
        "ALTER TABLE `users` ADD COLUMN `date_blocked` DATE NULL;"
      );
    }
    if (!userCols.has("custom_domain")) {
      await connection.query(
        "ALTER TABLE `users` ADD COLUMN `custom_domain` VARCHAR(255) NULL UNIQUE;"
      );
    }
    if (!userCols.has("custom_domain_status")) {
      await connection.query(
        "ALTER TABLE `users` ADD COLUMN `custom_domain_status` ENUM('pending_dns', 'active', 'failed', 'disabled') NULL;"
      );
    }
    if (!userCols.has("custom_domain_ssl")) {
      await connection.query(
        "ALTER TABLE `users` ADD COLUMN `custom_domain_ssl` BOOLEAN NOT NULL DEFAULT 0;"
      );
    }
    if (!userCols.has("custom_domain_created_at")) {
      await connection.query(
        "ALTER TABLE `users` ADD COLUMN `custom_domain_created_at` TIMESTAMP NULL;"
      );
    }
    if (!userCols.has("custom_domain_verified_at")) {
      await connection.query(
        "ALTER TABLE `users` ADD COLUMN `custom_domain_verified_at` TIMESTAMP NULL;"
      );
    }
    if (!userCols.has("pos_override")) {
      await connection.query(
        "ALTER TABLE `users` ADD COLUMN `pos_override` BOOLEAN NOT NULL DEFAULT 0;"
      );
    }
    if (!userCols.has("supplier_override")) {
      await connection.query(
        "ALTER TABLE `users` ADD COLUMN `supplier_override` BOOLEAN NOT NULL DEFAULT 0;"
      );
    }
    if (!userCols.has("sales_name")) {
      await connection.query(
        "ALTER TABLE `users` ADD COLUMN `sales_name` VARCHAR(255) NULL;"
      );
    }
  }

  // 3. Sync `user_orders`
  const uoCols = tableCols.get("user_orders");
  if (uoCols) {
    if (uoCols.has("discount_id")) {
      const [fkRows] = await connection.query<RowDataPacket[]>(
        `
        SELECT CONSTRAINT_NAME
        FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE
        WHERE TABLE_SCHEMA = ?
          AND TABLE_NAME = 'user_orders'
          AND COLUMN_NAME = 'discount_id'
          AND REFERENCED_TABLE_NAME IS NOT NULL
        `,
        [dbName]
      );
      for (const fk of fkRows) {
        await connection.query(
          `ALTER TABLE \`user_orders\` DROP FOREIGN KEY \`${fk.CONSTRAINT_NAME}\`;`
        );
      }
      await connection.query("ALTER TABLE `user_orders` DROP COLUMN `discount_id`;");
    }
    if (uoCols.has("discount")) {
      await connection.query("ALTER TABLE `user_orders` DROP COLUMN `discount`;");
    }
    if (uoCols.has("final_price")) {
      await connection.query("ALTER TABLE `user_orders` DROP COLUMN `final_price`;");
    }
    if (!uoCols.has("receipt")) {
      await connection.query(
        "ALTER TABLE `user_orders` ADD COLUMN `receipt` VARCHAR(500) NULL;"
      );
    }
    if (!uoCols.has("transaction_id")) {
      await connection.query(
        "ALTER TABLE `user_orders` ADD COLUMN `transaction_id` VARCHAR(255) NULL;"
      );
    }
    if (!uoCols.has("payment_method_id")) {
      await connection.query(
        "ALTER TABLE `user_orders` ADD COLUMN `payment_method_id` CHAR(36) NULL;"
      );
    }
    if (!uoCols.has("payment_method")) {
      await connection.query(
        "ALTER TABLE `user_orders` ADD COLUMN `payment_method` VARCHAR(255) NOT NULL DEFAULT 'manuel';"
      );
    }
    await connection.query(
      "ALTER TABLE `user_orders` MODIFY COLUMN `status` ENUM('pending', 'approve', 'reject', 'faild') NOT NULL DEFAULT 'pending';"
    );
  }

  // 4. Sync `wallet_orders`
  const woCols = tableCols.get("wallet_orders");
  if (woCols) {
    if (!woCols.has("transaction_id")) {
      await connection.query(
        "ALTER TABLE `wallet_orders` ADD COLUMN `transaction_id` VARCHAR(255) NULL;"
      );
    }
    await connection.query(
      "ALTER TABLE `wallet_orders` MODIFY COLUMN `status` ENUM('pending', 'approve', 'reject', 'faild') NOT NULL DEFAULT 'pending';"
    );
  }

  // 5. Drop obsolete central `discounts` table if present
  if (tableCols.has("discounts")) {
    await connection.query("DROP TABLE IF EXISTS `discounts`;");
  }

  // 6. Ensure central module package tables exist
  await connection.query(`
    CREATE TABLE IF NOT EXISTS \`module_packages\` (
      \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
      \`name\` JSON NOT NULL,
      \`description\` JSON NULL,
      \`price\` DECIMAL(10, 2) NOT NULL,
      \`service_fees\` DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
      \`duration_months\` INT NOT NULL DEFAULT 1,
      \`pos\` BOOLEAN NOT NULL DEFAULT 0,
      \`supplier\` BOOLEAN NOT NULL DEFAULT 0,
      \`features\` JSON NOT NULL,
      \`status\` BOOLEAN NOT NULL DEFAULT 1,
      \`sort\` INT NOT NULL DEFAULT 0,
      \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  await connection.query(`
    CREATE TABLE IF NOT EXISTS \`module_extras\` (
      \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
      \`name\` JSON NOT NULL,
      \`description\` JSON NULL,
      \`is_once\` BOOLEAN NOT NULL DEFAULT 0,
      \`price\` DECIMAL(10, 2) NULL,
      \`monthly_price\` DECIMAL(10, 2) NULL,
      \`yearly_price\` DECIMAL(10, 2) NULL,
      \`status\` BOOLEAN NOT NULL DEFAULT 1,
      \`sort\` INT NOT NULL DEFAULT 0,
      \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  await connection.query(`
    CREATE TABLE IF NOT EXISTS \`user_module_subscriptions\` (
      \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
      \`user_id\` CHAR(36) NOT NULL,
      \`module_package_id\` CHAR(36) NOT NULL,
      \`start_date\` DATE NOT NULL,
      \`end_date\` DATE NOT NULL,
      \`status\` ENUM('active', 'expired', 'canceled') NOT NULL DEFAULT 'active',
      \`expiry_notified\` BOOLEAN NOT NULL DEFAULT 0,
      \`source\` ENUM('order', 'super_admin', 'wallet') NOT NULL DEFAULT 'order',
      \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX \`idx_ums_user_status\` (\`user_id\`, \`status\`),
      INDEX \`idx_ums_end_date\` (\`end_date\`, \`status\`),
      FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`id\`) ON DELETE CASCADE,
      FOREIGN KEY (\`module_package_id\`) REFERENCES \`module_packages\`(\`id\`) ON DELETE RESTRICT
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  await connection.query(`
    CREATE TABLE IF NOT EXISTS \`user_module_extra_subscriptions\` (
      \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
      \`user_id\` CHAR(36) NOT NULL,
      \`extra_id\` CHAR(36) NOT NULL,
      \`billing_cycle\` ENUM('once', 'monthly', 'yearly') NOT NULL,
      \`start_date\` DATE NOT NULL,
      \`end_date\` DATE NULL,
      \`status\` ENUM('active', 'expired', 'canceled') NOT NULL DEFAULT 'active',
      \`expiry_notified\` BOOLEAN NOT NULL DEFAULT 0,
      \`source\` ENUM('order', 'super_admin', 'wallet') NOT NULL DEFAULT 'order',
      \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX \`idx_umes_user_status\` (\`user_id\`, \`status\`),
      INDEX \`idx_umes_end_date\` (\`end_date\`, \`status\`),
      FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`id\`) ON DELETE CASCADE,
      FOREIGN KEY (\`extra_id\`) REFERENCES \`module_extras\`(\`id\`) ON DELETE RESTRICT
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  await connection.query(`
    CREATE TABLE IF NOT EXISTS \`user_module_orders\` (
      \`id\` CHAR(36) PRIMARY KEY DEFAULT (UUID()),
      \`user_id\` CHAR(36) NOT NULL,
      \`module_package_id\` CHAR(36) NOT NULL,
      \`order_type\` ENUM('new', 'renewal') NOT NULL DEFAULT 'new',
      \`package_price\` DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
      \`service_fees\` DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
      \`extras_total\` DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
      \`extras_snapshot\` JSON NULL,
      \`price\` DECIMAL(10, 2) NOT NULL,
      \`duration_months\` INT NOT NULL DEFAULT 1,
      \`payment_method_id\` CHAR(36) NULL,
      \`payment_method\` VARCHAR(255) NOT NULL DEFAULT 'manuel',
      \`status\` ENUM('pending', 'approve', 'reject', 'faild') NOT NULL DEFAULT 'pending',
      \`reject_reason\` TEXT NULL,
      \`receipt\` VARCHAR(500) NULL,
      \`transaction_id\` VARCHAR(255) NULL,
      \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX \`idx_umo_user_status\` (\`user_id\`, \`status\`),
      FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`id\`) ON DELETE CASCADE,
      FOREIGN KEY (\`module_package_id\`) REFERENCES \`module_packages\`(\`id\`) ON DELETE RESTRICT,
      FOREIGN KEY (\`payment_method_id\`) REFERENCES \`payment_methods\`(\`id\`) ON DELETE SET NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  // Add new columns to existing module_packages & user_module_orders if already created
  const [modColRows] = await connection.query<RowDataPacket[]>(
    `
    SELECT TABLE_NAME, COLUMN_NAME
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = ?
      AND TABLE_NAME IN ('module_packages', 'user_module_orders')
    `,
    [dbName]
  );
  const modCols = new Map<string, Set<string>>();
  for (const r of modColRows) {
    const t = String(r.TABLE_NAME);
    if (!modCols.has(t)) modCols.set(t, new Set());
    modCols.get(t)!.add(String(r.COLUMN_NAME));
  }
  const mpCols = modCols.get("module_packages");
  if (mpCols && !mpCols.has("service_fees")) {
    await connection.query(
      "ALTER TABLE `module_packages` ADD COLUMN `service_fees` DECIMAL(10, 2) NOT NULL DEFAULT 0.00;"
    );
  }
  const umoCols = modCols.get("user_module_orders");
  if (umoCols) {
    if (!umoCols.has("package_price")) {
      await connection.query(
        "ALTER TABLE `user_module_orders` ADD COLUMN `package_price` DECIMAL(10, 2) NOT NULL DEFAULT 0.00;"
      );
    }
    if (!umoCols.has("service_fees")) {
      await connection.query(
        "ALTER TABLE `user_module_orders` ADD COLUMN `service_fees` DECIMAL(10, 2) NOT NULL DEFAULT 0.00;"
      );
    }
    if (!umoCols.has("extras_total")) {
      await connection.query(
        "ALTER TABLE `user_module_orders` ADD COLUMN `extras_total` DECIMAL(10, 2) NOT NULL DEFAULT 0.00;"
      );
    }
    if (!umoCols.has("extras_snapshot")) {
      await connection.query(
        "ALTER TABLE `user_module_orders` ADD COLUMN `extras_snapshot` JSON NULL;"
      );
    }
  }

  // 7. Affiliate tables and columns (skipped until the base tables exist)
  await syncAffiliateSchema(connection, dbName);
}
