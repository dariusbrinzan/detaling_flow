import { expect, test } from "@playwright/test"

test("public simulator compares, annotates and downloads a vehicle photo in both languages", async ({ page }) => {
  await page.goto("/simulator")
  await expect(page.getByRole("heading", { name: "Wrap simulator" })).toBeVisible()
  await page.getByLabel("Make", { exact: true }).fill("Dacia")
  await expect(page.locator("#catalog-models option[value='DUSTER']")).toHaveCount(1)
  await page.getByLabel("Model", { exact: true }).fill("DUSTER")
  await expect(page.locator("#catalog-years option[value='2024']")).toHaveCount(1)
  await page.getByLabel("Model year", { exact: true }).fill("2024")

  const preview = page.locator("canvas")
  const readPreview = () => preview.evaluate((element: HTMLCanvasElement) =>
    element.getContext("2d")?.getImageData(500, 449, 1, 1).data.toString(),
  )
  const originalColor = await readPreview()
  await page.getByRole("button", { name: "Burgundy", exact: true }).click()
  await expect.poll(readPreview).not.toBe(originalColor)
  await page.getByLabel("Compare original and preview").fill("60")
  await expect(preview).toHaveCSS("clip-path", "inset(0px 0px 0px 60%)")
  const download = page.waitForEvent("download")
  await page.getByRole("button", { name: "Download preview" }).click()
  expect((await download).suggestedFilename()).toBe("Dacia-DUSTER-detailflow.png")

  await page.getByLabel("Upload photo").setInputFiles("public/simulator/studio-sedan.webp")
  const diagram = page.getByLabel("Trace the surface on the photo")
  await expect(diagram).toBeVisible()
  for (const [x, y] of [[0.15, 0.41], [0.51, 0.39], [0.41, 0.48], [0.22, 0.5]]) {
    const box = (await diagram.boundingBox())!
    await page.mouse.click(box.x + x * box.width, box.y + y * box.height)
  }
  await page.getByRole("button", { name: "Close outline" }).click()
  await expect(page.getByRole("button", { name: "Download preview" })).toBeEnabled()
  await page.getByRole("button", { name: "Switch to Romanian" }).click()
  await expect(page.getByRole("heading", { name: "Simulator de colantare" })).toBeVisible()
  await expect(page.getByLabel("Marcă", { exact: true })).toHaveValue("Dacia")
  await expect(page.locator("html")).toHaveAttribute("lang", "ro")
  await page.goto("/sign-in")
  await expect(page.getByRole("heading", { name: "Intră în studioul tău" })).toBeVisible()
  await page.getByRole("button", { name: "Schimbă în engleză" }).click()
  await expect(page.getByRole("heading", { name: "Sign in to your studio" })).toBeVisible()
  await expect(page.locator("html")).toHaveAttribute("lang", "en")
})
