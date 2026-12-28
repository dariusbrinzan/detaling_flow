import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"
import { findMake, findModel, type Catalog } from "../lib/simulator/catalog"
import { paintSurface } from "../lib/simulator/preview"
import { translate } from "../lib/strings"

test("the vehicle catalog searches UK and US entries without requiring accents", () => {
  const catalog: Catalog = JSON.parse(readFileSync("public/simulator/vehicles.json", "utf8"))
  assert.ok(catalog.makes.length > 800)
  assert.ok(catalog.makes.reduce((total, [, models]) => total + models.length, 0) > 8000)
  assert.ok(findModel(findMake(catalog, "dacia"), "duster")?.[1].includes(2024))
  assert.ok(findModel(findMake(catalog, "Skoda"), "Octavia")?.[1].includes(2024))
  assert.ok(findModel(findMake(catalog, "Tesla"), "Model 3"))
})

test("wrap rendering preserves untouched pixels, shadows and alpha", () => {
  const pixels = new Uint8ClampedArray([39, 38, 37, 255, 75, 75, 75, 255, 146, 146, 146, 255, 225, 225, 225, 240])
  const stencil = new Uint8ClampedArray([0, 0, 0, 0, 0, 0, 0, 255, 0, 0, 0, 255, 0, 0, 0, 255])
  paintSurface(pixels, stencil, { color: "#16493d", finish: "gloss" })
  assert.deepEqual([...pixels.slice(0, 4)], [39, 38, 37, 255])
  assert.equal(pixels[15], 240)
  assert.ok(pixels[5] < pixels[9] && pixels[9] < pixels[13])
  assert.ok(pixels[9] > pixels[8])
})

test("the language switch translates labels without changing user-entered values", () => {
  assert.equal(translate("ro", "New appointment on {0}", "Mar 7"), "Programare nouă pe Mar 7")
  assert.equal(translate("en", "Vinyl wrap"), "Vinyl wrap")
  assert.equal(translate("ro", "Dacia Duster"), "Dacia Duster")
})
