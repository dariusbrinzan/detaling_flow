import assert from "node:assert/strict"
import { existsSync } from "node:fs"
import test from "node:test"
import { coveredPanel, modelForProfile, vehicles } from "../lib/simulator/catalog"
import { films } from "../lib/simulator/films"
import { paintSurface } from "../lib/simulator/preview"
import { translate } from "../lib/strings"

test("each selectable vehicle has local visuals and an explicit coverage map", () => {
  for (const vehicle of vehicles) {
    if (vehicle.type === "mesh") {
      assert.ok(existsSync("public" + vehicle.file))
      assert.ok(vehicle.paintMaterials.length > 0)
    } else {
      for (const view of Object.values(vehicle.views)) {
        assert.ok(existsSync("public" + view.source))
        assert.ok(Object.keys(view.panels).length > 0)
        if (vehicle.supportsChrome) assert.ok(view.trim?.length)
      }
    }
  }
  assert.equal(modelForProfile({ make: "Dacia", model: "Duster", year: 2024 })?.id, "dacia-duster-iii")
  assert.equal(modelForProfile({ make: "Mercedes-Benz", model: "GLC 220 d AMG Line", year: 2024 }), undefined)
  assert.equal(modelForProfile({ make: "Volvo", model: "V60", year: 2024 }), undefined)
  assert.equal(coveredPanel("roof", "front"), false)
  assert.equal(coveredPanel("mirrors", "front"), true)
  assert.equal(coveredPanel("frontBumper", "hood"), false)
})

test("wrap rendering preserves untouched pixels, shadows and alpha", () => {
  const film = films.find((entry) => entry.code === "G217")!
  const pixels = new Uint8ClampedArray([39, 38, 37, 255, 75, 75, 75, 255, 146, 146, 146, 255, 225, 225, 225, 240])
  const stencil = new Uint8ClampedArray([0, 0, 0, 0, 0, 0, 0, 255, 0, 0, 0, 255, 0, 0, 0, 255])
  paintSurface(pixels, stencil, film, 0.79)
  assert.deepEqual([...pixels.slice(0, 4)], [39, 38, 37, 255])
  assert.equal(pixels[15], 240)
  assert.ok(pixels[5] < pixels[9] && pixels[9] < pixels[13])
  assert.ok(pixels[10] > pixels[9] && pixels[9] > pixels[8])
})

test("clear satin PPF reduces bright reflections while retaining the factory hue", () => {
  const film = films.find((entry) => entry.id === "xpel-stealth")!
  const pixels = new Uint8ClampedArray([235, 190, 160, 255])
  paintSurface(pixels, new Uint8ClampedArray([0, 0, 0, 255]), film, 0.79)
  assert.ok(pixels[0] < 235)
  assert.ok(pixels[0] > pixels[1] && pixels[1] > pixels[2])
  assert.ok(Math.abs((pixels[0] / pixels[1]) - (235 / 190)) < 0.01)
})

test("the language switch translates controls while preserving product names", () => {
  assert.equal(translate("ro", "New appointment on {0}", "Mar 7"), "Programare nouă pe Mar 7")
  assert.equal(translate("en", "Vinyl wrap"), "Vinyl wrap")
  assert.equal(translate("ro", "Hood only"), "Doar capota")
  assert.equal(translate("ro", "Deep Blue Metallic"), "Deep Blue Metallic")
})
