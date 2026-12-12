import { test, expect } from "@playwright/test";
import { pool, transaction } from "../src/lib/db";
const fixtureSku = "BROWSER-" + Date.now();
test.afterAll(async () => {
  await transaction(async (client) => {
    const ids = (
      await client.query("SELECT id FROM products WHERE sku=$1", [fixtureSku])
    ).rows.map((row) => row.id);
    await client.query(
      "DELETE FROM movements WHERE product_id=ANY($1::uuid[])",
      [ids],
    );
    await client.query("DELETE FROM products WHERE id=ANY($1::uuid[])", [ids]);
  });
  await pool.end();
});
test("inventory workflows render and persist, including mobile navigation", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await expect(page).toHaveURL(/login/);
  await page.getByLabel("Email address").fill(process.env.ADMIN_EMAIL!);
  await page.getByLabel("Password").fill(process.env.ADMIN_PASSWORD!);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Inventory overview" }),
  ).toBeVisible();
  await expect(page.getByText("Total products", { exact: true })).toBeVisible();
  await page.screenshot({
    path: "test-results/dashboard-desktop.png",
    fullPage: true,
  });
  await page.getByRole("link", { name: "Inventory", exact: true }).click();
  await page.getByRole("button", { name: "Add product", exact: true }).click();
  const dialog = page.getByRole("dialog");
  const name = "Browser test " + Date.now();
  await dialog.getByLabel("Product name").fill(name);
  await dialog.getByLabel("SKU").fill(fixtureSku);
  await dialog.getByLabel("Category").fill("Test category");
  await dialog.getByLabel("Unit cost (₦)").fill("1500");
  await dialog
    .getByRole("button", { name: "Add product", exact: true })
    .click();
  await expect(dialog).not.toBeVisible();
  await page.getByPlaceholder("Search products or SKU…").fill(name);
  await expect(page.getByText(name, { exact: true })).toBeVisible();
  await page
    .getByRole("button", { name: `Record movement for ${name}` })
    .click();
  await page.getByRole("dialog").getByLabel("Quantity").fill("5");
  await page
    .getByRole("dialog")
    .getByLabel("Reason")
    .fill("Browser test receipt");
  await page
    .getByRole("button", { name: "Record movement", exact: true })
    .click();
  await expect(page.getByRole("dialog")).not.toBeVisible();
  await page
    .getByRole("button", { name: `Record movement for ${name}` })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("combobox", { name: "Movement type" })
    .click();
  await page.getByRole("option", { name: "Stock out", exact: true }).click();
  await page.getByRole("dialog").getByLabel("Quantity").fill("5");
  await page
    .getByRole("dialog")
    .getByLabel("Reason")
    .fill("Browser test issue");
  await page
    .getByRole("button", { name: "Record movement", exact: true })
    .click();
  await expect(page.getByRole("dialog")).not.toBeVisible();
  await page.getByRole("button", { name: `Archive ${name}` }).click();
  await page
    .getByRole("button", { name: "Archive product", exact: true })
    .click();
  await expect(page.getByRole("dialog")).not.toBeVisible();
  await expect(page.getByText("No matching products")).toBeVisible();
  for (const [url, title] of [
    ["/movements", "Stock movements"],
    ["/forecasts", "Demand forecasts"],
    ["/alerts", "Stock alerts"],
    ["/reports", "Reports & evaluation"],
    ["/team", "People & access"],
    ["/settings", "Workspace settings"],
  ]) {
    await page.goto(url);
    await expect(
      page.getByRole("heading", { name: title, exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("alert").filter({ hasText: "Unable to complete" }),
    ).toHaveCount(0);
  }
  await page.goto("/forecasts");
  await expect(page.getByText("Actual demand & forecast")).toBeVisible();
  await page.screenshot({
    path: "test-results/forecast-desktop.png",
    fullPage: true,
  });
  await page.goto("/reports");
  await expect(
    page.getByText("Inventory snapshot", { exact: true }),
  ).toBeVisible();
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download CSV" }).first().click();
  expect((await download).suggestedFilename()).toContain("inventory");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Inventory overview" }),
  ).toBeVisible();
  await page.screenshot({
    path: "test-results/dashboard-mobile.png",
    fullPage: true,
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.getByRole("button", { name: "Open menu" }).click();
  await page.getByRole("link", { name: "Inventory", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Your inventory" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  expect(errors).toEqual([]);
});
