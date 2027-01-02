import { expect, test } from "@playwright/test";

test.describe("demo workspace flows", () => {
  test("loads interactive demo dashboard and navigates across core modules", async ({ page }) => {
    await page.goto("/demo");
    await expect(page.getByRole("heading", { name: /dashboard/i })).toBeVisible();

    // Navigate to Wealth in sidebar
    await page
      .getByRole("link", { name: /wealth/i })
      .first()
      .click();
    await expect(page.getByRole("heading", { name: /wealth/i })).toBeVisible();

    // Navigate to Documents in sidebar
    await page
      .getByRole("link", { name: /documents/i })
      .first()
      .click();
    await expect(page.getByRole("heading", { name: /documents/i }).first()).toBeVisible();

    // Navigate to Reminders in sidebar
    await page
      .getByRole("link", { name: /reminders/i })
      .first()
      .click();
    await expect(page.getByRole("heading", { name: /reminders/i })).toBeVisible();

    // Navigate to Notes in sidebar
    await page.getByRole("link", { name: /notes/i }).first().click();
    await expect(page.getByRole("heading", { name: /notes/i })).toBeVisible();
  });

  test("toggles global privacy mask from top navbar", async ({ page }) => {
    await page.goto("/demo");
    const maskButton = page.getByRole("button", { name: /mask sensitive amounts/i });
    await expect(maskButton).toBeVisible();
    await maskButton.click();

    await expect(page.locator("html")).toHaveAttribute("data-privacy", "masked");
    await expect(page.getByRole("button", { name: /show sensitive amounts/i })).toBeVisible();
  });
});
