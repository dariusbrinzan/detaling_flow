import assert from "node:assert/strict"
import { existsSync, readFileSync } from "node:fs"
import test from "node:test"
import { coveredPanel, meshSurfaceCovered, modelForProfile, vehicles } from "../lib/simulator/catalog"
import { readMeshCatalog } from "../lib/simulator/mesh-catalog"
import bundledMeshes from "../lib/simulator/mesh-vehicles.json"
import { configuredFilms, filmSetupFromLink, filmSetupQuery, meshSurfaceFilms, repairFilmSetup } from "../lib/simulator/film-configuration"
import { inspectLocalGlb } from "../lib/simulator/local-glb"
import { films } from "../lib/simulator/films"
import { paintSurface } from "../lib/simulator/preview"
import { translate } from "../lib/strings"

test("each selectable vehicle has local visuals and an explicit coverage map", () => {
  for (const vehicle of vehicles) {
    if (vehicle.type === "mesh") {
      assert.ok(existsSync("public" + vehicle.file))
      assert.ok(Object.keys(vehicle.surfaces).length > 0)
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

test("the editable GLB manifest declares separate paint, partial coverage and trim materials", () => {
  const catalog = readMeshCatalog(bundledMeshes, vehicles.map(({ id }) => id))
  assert.equal(catalog.length, bundledMeshes.vehicles.length)
  for (const model of catalog) {
    const data = readFileSync("public" + model.file)
    assert.equal(data.toString("ascii", 0, 4), "glTF")
    const gltf: { materials: { name: string }[] } = JSON.parse(data.toString("utf8", 20, 20 + data.readUInt32LE(12)))
    const names = new Set(gltf.materials.map(({ name }) => name))
    for (const material of Object.values(model.surfaces).flat()) assert.ok(names.has(material), model.id + " " + material)
  }
  const micra = modelForProfile({ make: "Nissan", model: "Micra K14", year: 2017 }, catalog)!
  assert.equal(micra.id, "nissan-micra-k14-2017")
  assert.equal(modelForProfile({ make: "Nissan", model: "Micra EV", year: 2017 }, catalog), undefined)
  assert.deepEqual(micra.coverage, ["full", "front", "hood"])
  assert.equal(micra.supportsChrome, true)
  assert.equal(meshSurfaceCovered("hood", "hood", false), true)
  assert.equal(meshSurfaceCovered("frontFenders", "hood", false), false)
  assert.equal(meshSurfaceCovered("chrome", "full", false), false)
  assert.equal(meshSurfaceCovered("chrome", "full", true), true)
  assert.equal(meshSurfaceCovered("body", "full", true), false)
})

test("invalid or duplicate catalog entries cannot replace editable models", () => {
  const seed = bundledMeshes.vehicles[0]
  const catalog = readMeshCatalog({ version: 1, vehicles: [
    seed,
    { ...seed, id: "valid-glb", file: "https://assets.example.com/models/car.glb" },
    { ...seed, id: "unsafe-link", file: "javascript:alert(1)" },
    { ...seed, id: "missing-paint", surfaces: { chrome: ["Trim"] } },
    { ...seed, id: "mixed-material", surfaces: { body: ["Paint"], chrome: ["Paint"] } },
  ] }, [seed.id])
  assert.deepEqual(catalog.map(({ id }) => id), ["valid-glb"])
})

test("shared configurations preserve independent film selections, coverage and empty setups", () => {
  const micra = readMeshCatalog(bundledMeshes).find((model) => model.id === "nissan-micra-k14-2017")!
  const old = filmSetupFromLink(micra, { film: "xpel-stealth", coverage: "hood" })
  assert.equal(old.category, "ppf")
  assert.equal(old.setup.ppf?.coverage, "hood")
  assert.equal(old.setup.wrap, undefined)

  const saved = filmSetupFromLink(micra, {
    wrap: "avery-433", ppf: "xpel-stealth", ppfCoverage: "hood", chrome: "trim-3m-g12", category: "chrome",
  })
  const reloaded = filmSetupFromLink(micra, Object.fromEntries(filmSetupQuery(micra.id, saved.setup, saved.category, "rear")))
  assert.deepEqual(reloaded, saved)
  const layers = configuredFilms(reloaded.setup)
  assert.deepEqual(meshSurfaceFilms(layers, "hood").map(({ film }) => film.id), ["avery-433", "xpel-stealth"])
  assert.deepEqual(meshSurfaceFilms(layers, "sides").map(({ film }) => film.id), ["avery-433"])
  assert.deepEqual(meshSurfaceFilms(layers, "chrome").map(({ film }) => film.id), ["trim-3m-g12"])
  assert.deepEqual(configuredFilms(filmSetupFromLink(micra, { wrap: "", ppf: "", chrome: "" }).setup), [])
  assert.deepEqual(configuredFilms(repairFilmSetup(saved.setup, vehicles[2])).map(({ coverage }) => coverage), ["full", "full"])
})

test("local GLB import keeps the source credit and rejects models with an external texture", async () => {
  const localModel = new Blob([new Uint8Array(readFileSync("public/simulator/vehicles/nissan-micra-k14.glb"))])
  const result = await inspectLocalGlb(localModel)
  assert.equal(result.credit?.author, "Nissan France")
  assert.equal(result.credit?.license, "CC-BY-4.0")

  const json = Buffer.from(JSON.stringify({
    asset: { version: "2.0" },
    meshes: [{}],
    images: [{ uri: "https://assets.example.com/image.png" }],
  }))
  const length = Math.ceil(json.length / 4) * 4
  const glb = Buffer.alloc(20 + length, 32)
  glb.writeUInt32LE(0x46546c67, 0)
  glb.writeUInt32LE(2, 4)
  glb.writeUInt32LE(glb.length, 8)
  glb.writeUInt32LE(length, 12)
  glb.writeUInt32LE(0x4e4f534a, 16)
  json.copy(glb, 20)
  await assert.rejects(inspectLocalGlb(new Blob([new Uint8Array(glb)])), /self-contained GLB/)
})
