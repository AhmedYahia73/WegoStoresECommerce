import type { PoolConnection } from "mysql2/promise";

/**
 * Ensures every tenant has a default currency (`EGP`, `is_default = 1`),
 * links `settings.currency_id` to it if null, and backfills `purchase.currency_id`
 * for any existing purchases that predate the currency module.
 */
export async function ensureDefaultCurrency(
  connection: PoolConnection,
  subdomain: string
): Promise<void> {
  const [defaultRows] = (await connection.query(
    `SELECT id, code FROM \`${subdomain}\`.\`currency\` WHERE \`is_default\` = 1 LIMIT 1;`
  )) as any[];

  let defaultCurrencyId: string | null =
    Array.isArray(defaultRows) && defaultRows.length > 0 ? defaultRows[0].id : null;

  if (!defaultCurrencyId) {
    const [egpRows] = (await connection.query(
      `SELECT id FROM \`${subdomain}\`.\`currency\` WHERE \`code\` = 'EGP' LIMIT 1;`
    )) as any[];

    if (Array.isArray(egpRows) && egpRows.length > 0) {
      defaultCurrencyId = egpRows[0].id;
      await connection.query(
        `UPDATE \`${subdomain}\`.\`currency\` SET \`is_default\` = 1, \`status\` = 'active' WHERE \`id\` = ?;`,
        [defaultCurrencyId]
      );
    } else {
      await connection.query(
        `INSERT INTO \`${subdomain}\`.\`currency\`
          (\`id\`, \`name\`, \`code\`, \`symbol\`, \`exchange_rate\`, \`is_default\`, \`status\`)
         VALUES
          (UUID(), '{"en":"Egyptian Pound","ar":"جنيه مصري"}', 'EGP', 'E£', 1.000000, 1, 'active');`
      );
      const [inserted] = (await connection.query(
        `SELECT id FROM \`${subdomain}\`.\`currency\` WHERE \`code\` = 'EGP' LIMIT 1;`
      )) as any[];
      defaultCurrencyId = Array.isArray(inserted) && inserted.length > 0 ? inserted[0].id : null;
    }
  }

  if (!defaultCurrencyId) return;

  try {
    await connection.query(
      `UPDATE \`${subdomain}\`.\`settings\` SET \`currency_id\` = ? WHERE \`currency_id\` IS NULL;`,
      [defaultCurrencyId]
    );
  } catch {
    // Ignore if settings table/column not ready
  }

  try {
    await connection.query(
      `UPDATE \`${subdomain}\`.\`purchase\` SET \`currency_id\` = ? WHERE \`currency_id\` IS NULL;`,
      [defaultCurrencyId]
    );
  } catch {
    // Ignore if purchase table/column not ready
  }
}
