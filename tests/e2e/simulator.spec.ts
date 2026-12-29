import { expect, test } from "@playwright/test"

test.use({ launchOptions: { args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] } })
test("a model-specific photo compares finishes, keeps surroundings intact and exports the chosen vehicle", async ({ page }) => {
  await page.goto("/simulator?model=mercedes-glc-x254&film=3m-g217&coverage=hood&view=front")
  await expect(page.getByRole("heading", { name: "Wrap simulator" })).toBeVisible()
  await expect(page.getByRole("combobox", { name: "Vehicle", exact: true })).toHaveValue("mercedes-glc-x254")
  await expect(page.getByRole("combobox", { name: "Film coverage", exact: true })).toHaveValue("hood")
  const preview = page.locator("canvas")
  const readPixels = (points: number[][]) => preview.evaluate((element: HTMLCanvasElement, coordinates) =>
    coordinates.map(([x, y]) => element.getContext("2d")?.getImageData(x, y, 1, 1).data.toString()), points,
  )
  const points = [[410, 280], [50, 100], [650, 140], [784, 570], [915, 280]]
  const downloadButton = page.getByRole("button", { name: "Download preview" })
  await expect(downloadButton).toBeEnabled()
  const wrapped = await readPixels(points)
  await page.getByRole("button", { name: "Original", exact: true }).click()
  await expect.poll(async () => (await readPixels(points))[0]).not.toBe(wrapped[0])
  const original = await readPixels(points)
  expect(wrapped[0]).not.toBe(original[0])
  expect(wrapped.slice(1)).toEqual(original.slice(1))

  const originalTrim = await readPixels([[179, 419]])
  await page.getByRole("button", { name: "Chrome delete" }).click()
  await expect.poll(() => readPixels([[179, 419]])).not.toEqual(originalTrim)
  const chrome = await readPixels(points)
  expect(chrome[0]).toBe(wrapped[0])
  await page.getByRole("button", { name: "PPF", exact: true }).click()
  await page.getByRole("button", { name: /STEALTH/ }).click()
  await page.getByRole("button", { name: "Highlight coverage" }).click()
  await expect(page.getByRole("button", { name: "Hide coverage" })).toHaveAttribute("aria-pressed", "true")
  await page.getByRole("button", { name: "Rear angle" }).click()
  await expect(downloadButton).toBeEnabled()
  await expect(page.getByRole("link", { name: /Asset by/ })).toHaveAttribute("href", /_rear.jpg$/)

  await page.getByRole("combobox", { name: "Vehicle", exact: true }).selectOption("dacia-duster-iii")
  await expect(page.getByRole("heading", { name: "Dacia Duster" })).toBeVisible()
  await expect(page.getByRole("button", { name: "Chrome delete" })).toBeDisabled()
  await expect(downloadButton).toBeEnabled()
  const download = page.waitForEvent("download")
  await downloadButton.click()
  expect((await download).suggestedFilename()).toBe("Dacia-Duster-detailflow.png")

  await page.getByRole("button", { name: "Switch to Romanian" }).click()
  await expect(page.getByRole("heading", { name: "Simulator de colantare" })).toBeVisible()
  await expect(page.getByRole("combobox", { name: "Zone de aplicare" })).toHaveValue("full")
  await expect(page.locator("html")).toHaveAttribute("lang", "ro")
  await page.goto("/sign-in")
  await expect(page.getByRole("heading", { name: "Intră în studioul tău" })).toBeVisible()
  await page.getByRole("button", { name: "Schimbă în engleză" }).click()
  await expect(page.getByRole("heading", { name: "Sign in to your studio" })).toBeVisible()
})

test("the BMW body changes color without recoloring the surrounding scene", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.goto("/simulator?model=bmw-m4-g82")
  await expect(page.getByText("Drag to rotate")).toBeVisible({ timeout: 20_000 })
  const canvas = page.locator("canvas")
  const readPixels = () => canvas.evaluate((element: HTMLCanvasElement) => {
    const gl = element.getContext("webgl2")!
    return [[0.35, 0.53], [0.05, 0.1]].map(([x, y]) => {
      const pixel = new Uint8Array(4)
      gl.readPixels(Math.floor(x * element.width), Math.floor((1 - y) * element.height), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
      return Array.from(pixel)
    })
  })
  const blue = await readPixels()
  expect(blue[0][2]).toBeGreaterThan(blue[0][0])
  await page.getByRole("button", { name: /Cardinal Red/ }).click()
  await expect.poll(async () => (await readPixels())[0][0]).toBeGreaterThan(blue[0][0])
  const red = await readPixels()
  expect(red[0][0]).toBeGreaterThan(red[0][2])
  expect(red[1]).toEqual(blue[1])
  await page.getByRole("button", { name: "Rear angle" }).click()
  await expect(page.getByRole("button", { name: "Rear angle" })).toHaveAttribute("aria-pressed", "true")
  await expect.poll(readPixels).not.toEqual(red)
})

test("the public catalog opens jfnetwork and links to the existing film previews in both languages", async ({ page }) => {
  await page.goto("/simulator")
  const catalog = page.getByRole("link", { name: "3D vehicle catalog" })
  await catalog.click()
  await expect(catalog).toHaveAttribute("aria-current", "page")
  await expect(page.getByRole("heading", { name: "3D viewer by jfnetwork" })).toBeVisible()
  await expect(page.getByRole("link", { name: /Open the jfnetwork demo|Open viewer in a new tab/ })).toHaveAttribute("target", "_blank")
  await page.getByRole("link", { name: "Ready-to-wrap models" }).click()
  await expect(page.getByRole("combobox", { name: "Vehicle", exact: true })).toBeVisible()
  await catalog.click()
  await page.getByRole("button", { name: "Switch to Romanian" }).click()
  await expect(page.getByRole("link", { name: "Catalog auto 3D" })).toHaveAttribute("aria-current", "page")
  await expect(page.getByRole("heading", { name: "Vizualizator 3D jfnetwork" })).toBeVisible()
})

test("the photo editor applies a named body film and independently removes chrome on the uploaded car", async ({ page }) => {
  await page.goto("/simulator")
  await expect(page.getByRole("link", { name: "Wrap your photo" })).toHaveAttribute("aria-current", "page")
  await page.getByLabel("Upload vehicle photo", { exact: true }).setInputFiles("public/simulator/vehicles/glc-front.webp")
  const canvas = page.getByLabel("Vehicle photo film preview")
  const points = [[400, 280], [180, 420], [650, 140], [20, 100]]
  const pixels = () => canvas.evaluate((element: HTMLCanvasElement, coordinates) =>
    coordinates.map(([x, y]) => Array.from(element.getContext("2d")!.getImageData(x, y, 1, 1).data)), points,
  )
  const original = await pixels()
  const position = async (x: number, y: number) => {
    const box = (await canvas.boundingBox())!
    return { position: { x: x * box.width / 1000, y: y * box.height / 750 } }
  }

  await page.getByRole("button", { name: "Brush", exact: true }).click()
  const products = page.getByRole("combobox", { name: "Film product" })
  await products.selectOption("avery-433")
  await canvas.click(await position(400, 280))
  await expect.poll(async () => (await pixels())[0]).not.toEqual(original[0])
  expect((await pixels())[0][0]).toBeGreaterThan((await pixels())[0][1] + 20)
  const wrapped = await pixels()
  expect(wrapped[0]).not.toEqual(original[0])
  expect(wrapped.slice(1)).toEqual(original.slice(1))

  await page.getByRole("button", { name: "PPF", exact: true }).click()
  await products.selectOption("xpel-stealth")
  await expect.poll(pixels).toEqual(wrapped)
  await canvas.click(await position(400, 280))
  await expect.poll(pixels).not.toEqual(wrapped)
  expect((await pixels())[0][0]).toBeGreaterThan((await pixels())[0][1] + 20)
  const protectedPaint = await pixels()
  await page.getByRole("button", { name: "Chrome delete" }).click()
  await canvas.click(await position(180, 420))
  await expect.poll(async () => (await pixels())[1][0]).toBeLessThan(original[1][0])
  expect((await pixels())[0]).toEqual(protectedPaint[0])
  expect((await pixels()).slice(2)).toEqual(original.slice(2))

  await page.getByRole("button", { name: "Show original" }).click()
  await expect.poll(pixels).toEqual(original)
  await page.getByRole("button", { name: "Show preview" }).click()
  await page.getByRole("button", { name: "Undo selection" }).click()
  await expect.poll(pixels).toEqual(protectedPaint)
  const download = page.waitForEvent("download")
  await page.getByRole("button", { name: "Download preview" }).click()
  expect((await download).suggestedFilename()).toBe("Vehicle-photo-detailflow.png")
})

test("the Nissan 3D catalog combines and shares a wrap, selective PPF and chrome delete", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"])
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.goto("/simulator?mode=films")
  const search = page.getByRole("searchbox", { name: "Search configured vehicles" })
  await search.fill("nissan micra")
  const vehicle = page.getByRole("combobox", { name: "Vehicle", exact: true })
  await expect(vehicle.locator("option")).toHaveCount(2)
  await vehicle.selectOption("nissan-micra-k14-2017")
  await expect(page.getByText("Drag to rotate")).toBeVisible({ timeout: 20_000 })
  const canvas = page.getByLabel("Interactive 3D vehicle preview")
  const points = [[0.68, 0.47], [0.35, 0.52], [0.56, 0.37], [0.810, 0.616]]
  const pixels = () => canvas.evaluate((element: HTMLCanvasElement, coordinates) => {
    const gl = element.getContext("webgl2")!
    return coordinates.map(([x, y]) => {
      const pixel = new Uint8Array(4)
      gl.readPixels(Math.floor(x * element.width), Math.floor((1 - y) * element.height), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
      return Array.from(pixel)
    })
  }, points)

  const applied = page.getByRole("list", { name: "Applied films" })
  await page.getByRole("button", { name: /Dark Green/ }).click()
  await expect(applied).toContainText("Avery Dennison SW900-792-O")
  const wrap = await pixels()
  await page.getByRole("button", { name: "Original", exact: true }).click()
  await expect.poll(pixels).not.toEqual(wrap)
  const original = await pixels()

  await page.getByRole("button", { name: "PPF", exact: true }).click()
  await page.getByRole("button", { name: /ULTIMATE PLUS BLACK/ }).click()
  await page.getByRole("combobox", { name: "Film coverage", exact: true }).selectOption("hood")
  await expect.poll(async () => (await pixels())[0]).not.toEqual(wrap[0])
  const ppf = await pixels()
  expect(ppf.slice(1)).toEqual(wrap.slice(1))

  await page.getByRole("button", { name: "Chrome delete" }).click()
  await expect.poll(async () => (await pixels())[3]).not.toEqual(original[3])
  const combined = await pixels()
  expect(combined.slice(0, 3)).toEqual(ppf.slice(0, 3))
  await expect(applied.getByRole("listitem")).toHaveCount(3)

  await page.getByRole("button", { name: "Copy link" }).click()
  await expect(page.getByRole("button", { name: "Link copied" })).toBeVisible()
  const url = await page.evaluate(() => navigator.clipboard.readText())
  await page.goto(url)
  await expect(page.getByText("Drag to rotate")).toBeVisible({ timeout: 20_000 })
  await expect.poll(pixels).toEqual(combined)
  await page.getByRole("button", { name: /Remove Paint protection film/ }).click()
  await expect.poll(async () => (await pixels())[0]).toEqual(wrap[0])
  expect((await pixels())[3]).toEqual(combined[3])
  await expect(applied.getByRole("listitem")).toHaveCount(2)
})
