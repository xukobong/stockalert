import { randomUUID } from "node:crypto";
import { pool, transaction } from "../src/lib/db";
import { hashPassword } from "../src/lib/password";
const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD;
try {
  await transaction(async (c) => {
    await c.query("SELECT pg_advisory_xact_lock(734613)");
    // Bootstrap only when no administrator exists. Never reset deployed accounts.
    let admin = (
      await c.query(
        "SELECT id FROM users WHERE role='admin' AND active=true ORDER BY created_at LIMIT 1",
      )
    ).rows[0];
    if (!admin) {
      if (
        !email ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
        !password ||
        password.length < 12 ||
        password.length > 128
      )
        throw new Error(
          "Set ADMIN_EMAIL and ADMIN_PASSWORD (12–128 characters) in the environment to create the first administrator.",
        );
      if (
        (await c.query("SELECT id FROM users WHERE email=$1", [email])).rowCount
      )
        throw new Error(
          "ADMIN_EMAIL belongs to an existing non-administrator or inactive account. Restore access explicitly; seeding will not change it.",
        );
      admin = { id: randomUUID() };
      await c.query(
        "INSERT INTO users(id,name,email,password_hash,role) VALUES($1,$2,$3,$4,$5)",
        [admin.id, "Workspace admin", email, hashPassword(password), "admin"],
      );
      console.log("Created the initial administrator.");
    } else {
      console.log("Existing administrator preserved.");
    }
    if (process.argv.includes("--empty")) return;
    if (
      (
        await c.query(
          "SELECT name FROM seed_history WHERE name='sample-inventory-v1'",
        )
      ).rowCount
    ) {
      console.log(
        "Sample inventory was already initialized; existing data preserved.",
      );
      return;
    }
    // Mark populated databases too, so removing inventory later never reseeds it.
    await c.query(
      "INSERT INTO seed_history(name) VALUES('sample-inventory-v1')",
    );
    if (
      Number((await c.query("SELECT count(*) FROM products")).rows[0].count) > 0
    ) {
      console.log("Products already exist; sample data was not added.");
      return;
    }
    const items = [
      [
        "Premium long grain rice 50kg",
        "GR-001",
        "Food & beverages",
        "bags",
        78500,
        32,
        20,
        7,
        8,
      ],
      [
        "Sunflower oil 5L",
        "GR-002",
        "Food & beverages",
        "bottles",
        18500,
        84,
        24,
        5,
        7,
      ],
      [
        "Golden Penny pasta 500g",
        "GR-003",
        "Food & beverages",
        "packs",
        1250,
        320,
        50,
        5,
        14,
      ],
      [
        "Peak milk powder 400g",
        "GR-004",
        "Food & beverages",
        "tins",
        5200,
        18,
        20,
        7,
        6,
      ],
      [
        "A4 copy paper 80gsm",
        "OF-001",
        "Office supplies",
        "reams",
        6800,
        140,
        20,
        5,
        5,
      ],
      [
        "Ballpoint pen box",
        "OF-002",
        "Office supplies",
        "boxes",
        2400,
        65,
        10,
        4,
        3,
      ],
      [
        "Liquid handwash 500ml",
        "HC-001",
        "Household",
        "bottles",
        2200,
        0,
        15,
        7,
        4,
      ],
      [
        "Laundry detergent 1kg",
        "HC-002",
        "Household",
        "packs",
        3500,
        92,
        25,
        6,
        8,
      ],
      [
        "USB-C charging cable",
        "EL-001",
        "Electronics",
        "pieces",
        4200,
        180,
        15,
        10,
        3,
      ],
      ["LED bulb 12W", "EL-002", "Electronics", "pieces", 2800, 76, 20, 7, 6],
      [
        "Bottled water 75cl (pack)",
        "GR-005",
        "Food & beverages",
        "packs",
        2100,
        210,
        40,
        3,
        17,
      ],
      [
        "Kitchen tissue rolls",
        "HC-003",
        "Household",
        "packs",
        3100,
        48,
        15,
        5,
        4,
      ],
    ];
    for (const [idx, item] of items.entries()) {
      const [name, sku, category, unit, cost, quantity, min, lead, base] =
        item as [
          string,
          string,
          string,
          string,
          number,
          number,
          number,
          number,
          number,
        ];
      const id = randomUUID();
      const created = new Date();
      created.setUTCDate(created.getUTCDate() - 61);
      created.setUTCHours(8, 0, 0, 0);
      await c.query(
        "INSERT INTO products(id,name,sku,category,unit,unit_cost,quantity,reorder_level,lead_days,created_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)",
        [id, name, sku, category, unit, cost, quantity, min, lead, created],
      );
      const amounts = Array.from({ length: 60 }, (_, d) =>
        Math.max(
          0,
          Math.round(
            base +
              Math.sin(d * 1.8 + idx) * base * 0.27 +
              Math.cos(d * 0.4) * base * 0.15,
          ),
        ),
      );
      let balance = amounts.reduce((a, b) => a + b, 0) + quantity;
      await c.query(
        "INSERT INTO movements(id,product_id,type,quantity,balance_after,reason,user_id,occurred_at,request_id) VALUES($1,$2,'IN',$3,$3,'Sample opening balance',$4,$5,$6)",
        [randomUUID(), id, balance, admin.id, created, randomUUID()],
      );
      for (let d = 0; d < 60; d++) {
        if (!amounts[d]) continue;
        const date = new Date();
        date.setUTCDate(date.getUTCDate() - 60 + d);
        date.setUTCHours(9 + (idx % 7), 15, 0, 0);
        balance -= amounts[d];
        await c.query(
          "INSERT INTO movements(id,product_id,type,quantity,balance_after,reason,reference,user_id,occurred_at,request_id) VALUES($1,$2,'OUT',$3,$4,'Sample sale',$5,$6,$7,$8)",
          [
            randomUUID(),
            id,
            amounts[d],
            balance,
            `DEMO-${d + 1}`,
            admin.id,
            date,
            randomUUID(),
          ],
        );
      }
    }
    await c.query(
      "UPDATE settings SET organization='Lagos Central Store' WHERE id=1 AND organization='StockAlert workspace'",
    );
    console.log(
      "Seeded 12 sample products and 60 days of clearly labeled sample movements.",
    );
  });
  console.log("Database seed completed.");
} finally {
  await pool.end();
}
