"use client"

import { useEffect, useRef, useState, type RefObject } from "react"
import * as THREE from "three"
import { OrbitControls } from "three/addons/controls/OrbitControls.js"
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js"
import { DRACOLoader, DRACO_GLTF_CONFIG } from "three/addons/loaders/DRACOLoader.js"
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js"
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js"
import { useTranslation } from "@/components/language"
import { type MeshSurface, type MeshVehicle, type ViewAngle } from "@/lib/simulator/catalog"
import { meshSurfaceFilms, type FilmLayer } from "@/lib/simulator/film-configuration"
import type { EditableMeshPart, PartAssignments } from "@/lib/simulator/local-glb"
import { materialProfiles, type Category } from "@/lib/simulator/films"

type Paint = {
  mesh: THREE.Mesh; index: number; id: string; surface?: MeshSurface
  original: THREE.MeshStandardMaterial; preview: THREE.MeshPhysicalMaterial
}

function applyMaterial({ mesh, index }: Paint, material: THREE.Material) {
  if (Array.isArray(mesh.material)) mesh.material[index] = material
  else mesh.material = material
}
const angles: Record<ViewAngle, [number, number, number]> = {
  front: [4.85, 2.65, 5.55],
  rear: [4.85, 2.65, -5.55],
  side: [7.6, 1.95, 0],
}

const importGroundMaterials = new Set(["floor", "ground", "ground_occlu", "ground_occlusion", "ground_plane", "ground_shadow", "gt_shadow", "shadow_plane"])

function disposeCar(object: THREE.Object3D) {
  const textures = new Set<THREE.Texture>()
  object.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return
    node.geometry.dispose()
    for (const material of Array.isArray(node.material) ? node.material : [node.material]) {
      for (const value of Object.values(material)) if (value instanceof THREE.Texture) textures.add(value)
      material.dispose()
    }
  })
  for (const texture of textures) {
    if (texture.image instanceof ImageBitmap) texture.image.close()
    texture.dispose()
  }
}

export function MeshPreview({
  model, layers, angle, original, highlightedCategory, canvas, onReady,
  onParts, onPick, assignments, selectedPart, yaw = 0,
}: {
  model: MeshVehicle; layers: readonly FilmLayer[]; angle: ViewAngle; original: boolean; highlightedCategory?: Category
  canvas: RefObject<HTMLCanvasElement | null>; onReady: (ready: boolean) => void
  onParts?: (parts: EditableMeshPart[]) => void; onPick?: (id: string) => void
  assignments?: PartAssignments; selectedPart?: string; yaw?: number
}) {
  const t = useTranslation()
  const host = useRef<HTMLDivElement>(null)
  const controls = useRef<OrbitControls>(null)
  const paint = useRef<Paint[]>([])
  const refresh = useRef<() => void>(() => {})
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading")

  useEffect(() => {
    const target = canvas.current
    const element = host.current
    if (!target || !element) return
    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({ canvas: target, antialias: true, preserveDrawingBuffer: true })
    } catch {
      setStatus("error")
      return
    }
    const scene = new THREE.Scene()
    scene.background = new THREE.Color("#252b35")
    const camera = new THREE.PerspectiveCamera(33, 1, 0.1, 45)
    const orbit = new OrbitControls(camera, target)
    controls.current = orbit
    orbit.enablePan = false
    orbit.maxPolarAngle = Math.PI / 2
    orbit.minDistance = 5
    orbit.maxDistance = 14
    orbit.target.set(0, 0.75, 0)
    camera.position.set(...angles.front)
    orbit.update()

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.65))
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.1
    const studio = new RoomEnvironment()
    const pmrem = new THREE.PMREMGenerator(renderer)
    const environment = pmrem.fromScene(studio, 0.055)
    scene.environment = environment.texture
    studio.dispose()
    pmrem.dispose()

    scene.fog = new THREE.FogExp2(scene.background, 0.095)

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshBasicMaterial({ color: "#363e4c", toneMapped: false }))
    floor.rotation.x = -Math.PI / 2
    scene.add(floor)

    const shadowImage = document.createElement("canvas")
    shadowImage.width = shadowImage.height = 64
    const shadowContext = shadowImage.getContext("2d")!
    const tint = shadowContext.createRadialGradient(32, 32, 14, 32, 32, 31)
    tint.addColorStop(0, "rgba(0,0,0,.65)")
    tint.addColorStop(1, "rgba(0,0,0,0)")
    shadowContext.fillStyle = tint
    shadowContext.fillRect(0, 0, 64, 64)
    const shadowMap = new THREE.CanvasTexture(shadowImage)
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(3.9, 6.9), new THREE.MeshBasicMaterial({
      map: shadowMap, transparent: true, depthWrite: false,
    }))
    shadow.position.y = 0.012
    shadow.rotation.x = -Math.PI / 2
    scene.add(shadow)

    const render = () => renderer.render(scene, camera)
    refresh.current = render
    orbit.addEventListener("change", render)
    const resize = new ResizeObserver(() => {
      const { clientWidth: width, clientHeight: height } = element
      if (!width || !height) return
      camera.aspect = width / height
      camera.fov = width < height ? 47 : 33
      camera.updateProjectionMatrix()
      renderer.setSize(width, height, false)
      render()
    })
    resize.observe(element)

    let active = true
    let object: THREE.Group | undefined
    const manager = new THREE.LoadingManager()
    if (onParts) manager.setURLModifier((url) => {
      if (!url.startsWith("blob:") && !url.startsWith("data:")) throw new Error("External model resource")
      return url
    })
    const draco = new DRACOLoader().setDecoderPath(DRACO_GLTF_CONFIG)
    const loader = new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder).setDRACOLoader(draco)
    const parts: EditableMeshPart[] = []
    const meshParts = new Map<THREE.Object3D, Map<number, string>>()
    const comparableMeshes: THREE.Object3D[] = []
    const raycaster = new THREE.Raycaster()
    const cursor = new THREE.Vector2()
    let press: { x: number; y: number; id: number } | undefined
    const onPress = (event: PointerEvent) => {
      if (event.isPrimary && event.button === 0) press = { x: event.clientX, y: event.clientY, id: event.pointerId }
    }
    const onMove = (event: PointerEvent) => {
      if (press?.id === event.pointerId && Math.hypot(event.clientX - press.x, event.clientY - press.y) > 5) press = undefined
    }
    const onCancel = (event: PointerEvent) => {
      if (press?.id === event.pointerId) press = undefined
    }
    const onRelease = (event: PointerEvent) => {
      const start = press
      press = undefined
      if (!start || start.id !== event.pointerId || Math.hypot(event.clientX - start.x, event.clientY - start.y) > 5) return
      const { left, top, width, height } = target.getBoundingClientRect()
      cursor.set((event.clientX - left) / width * 2 - 1, 1 - (event.clientY - top) / height * 2)
      raycaster.setFromCamera(cursor, camera)
      const hit = raycaster.intersectObjects(comparableMeshes, false)[0]
      const id = hit && meshParts.get(hit.object)?.get(hit.face?.materialIndex ?? 0)
      if (id) onPick?.(id)
    }
    if (onPick) {
      target.addEventListener("pointerdown", onPress)
      target.addEventListener("pointermove", onMove)
      target.addEventListener("pointercancel", onCancel)
      target.addEventListener("pointerup", onRelease)
    }

    loader.loadAsync(model.file).then(({ scene: car }) => {
      if (!active) { disposeCar(car); return }
      object = car
      car.rotation.y += THREE.MathUtils.degToRad(model.rotationY ?? 0)
      car.updateMatrixWorld(true)
      const mappedMaterials = new Map<string, MeshSurface>()
      for (const [surface, names] of Object.entries(model.surfaces)) {
        for (const name of names) mappedMaterials.set(name, surface as MeshSurface)
      }
      const resolved = new Set<string>()
      car.traverse((node) => {
        if (!(node instanceof THREE.Mesh)) return
        const baseMaterials = Array.isArray(node.material) ? node.material : [node.material]
        if (baseMaterials.every((base) => model.hiddenMaterials?.includes(base.name) || (onParts && importGroundMaterials.has(base.name.toLowerCase())))) {
          node.visible = false
          return
        }

        for (const [index, base] of baseMaterials.entries()) {
          const surface = mappedMaterials.get(base.name)
          if ((!surface && !onParts) || !(base instanceof THREE.MeshStandardMaterial)) continue
          if (surface) resolved.add(base.name)
          const id = `part-${paint.current.length + 1}`
          if (onParts) {
            parts.push({ id, name: node.name, materialName: base.name })
            if (!meshParts.has(node)) meshParts.set(node, new Map())
            meshParts.get(node)!.set(index, id)
          }
          const preview = new THREE.MeshPhysicalMaterial({
            color: base.color.clone(), normalMap: base.normalMap, normalScale: base.normalScale,
            aoMap: base.aoMap, aoMapIntensity: base.aoMapIntensity,
            roughness: 0.2, clearcoat: 0.93, clearcoatRoughness: 0.08,
            envMapIntensity: 0.82, side: base.side,
          })
          paint.current.push({ mesh: node, index, id, surface, original: base, preview })
        }
      })

      if (!paint.current.length || (!onParts && resolved.size !== mappedMaterials.size)) throw new Error("Missing mapped exterior surfaces")
      const bounds = new THREE.Box3()
      car.traverseVisible((node) => {
        if (!(node instanceof THREE.Mesh)) return
        bounds.expandByObject(node)
        if (onPick) comparableMeshes.push(node)
      })
      const size = bounds.getSize(new THREE.Vector3())
      if (bounds.isEmpty() || Math.max(size.x, size.z) <= 0) throw new Error("Empty model bounds")
      const factor = 4.8 / Math.max(size.x, size.z)
      const center = bounds.getCenter(new THREE.Vector3())
      const holder = new THREE.Group()
      car.scale.multiplyScalar(factor)
      holder.add(car)
      holder.position.set(-center.x * factor, -bounds.min.y * factor + 0.015, -center.z * factor)
      scene.add(holder)

      setStatus("ready")
      render()
      onParts?.(parts)
      onReady(true)
    }).catch(() => { if (active) setStatus("error") })

    return () => {
      active = false
      target.removeEventListener("pointerdown", onPress)
      target.removeEventListener("pointermove", onMove)
      target.removeEventListener("pointercancel", onCancel)
      target.removeEventListener("pointerup", onRelease)
      draco.dispose()
      resize.disconnect()
      orbit.removeEventListener("change", render)
      orbit.dispose()
      if (object) {
        for (const binding of paint.current) { applyMaterial(binding, binding.original); binding.preview.dispose() }
        disposeCar(object)
      }
      paint.current = []
      controls.current = null
      refresh.current = () => {}
      floor.geometry.dispose()
      floor.material.dispose()
      shadow.geometry.dispose()
      shadow.material.dispose()
      shadowMap.dispose()
      environment.dispose()
      renderer.dispose()
    }
  }, [model, canvas, onReady, onParts, onPick])

  useEffect(() => {
    const orbit = controls.current
    if (orbit) {
      orbit.object.position.set(...angles[angle]).applyAxisAngle(new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(yaw))
      orbit.update()
      refresh.current()
    }
  }, [angle, yaw])

  useEffect(() => {
    if (status !== "ready") return
    for (const binding of paint.current) {
      const { original: base, preview, id } = binding
      const surface = binding.surface ?? assignments?.[id]
      const applied = surface ? meshSurfaceFilms(layers, surface) : []
      const selected = id === selectedPart && !original
      const top = applied.at(-1)?.film
      if (original || (!top && !selected)) {
        applyMaterial(binding, base)
        continue
      }

      const pigment = applied.findLast(({ film }) => Boolean(film.color))?.film
      const finish = top ? materialProfiles[top.finish] : null
      if (pigment?.color) preview.color.set(pigment.color)
      else preview.color.copy(base.color)
      if (selected || (highlightedCategory && applied.some(({ film }) => film.category === highlightedCategory))) {
        preview.color.lerp(new THREE.Color("#1684fa"), 0.35)
      }
      const map = pigment ? null : base.map
      if (preview.map !== map) {
        preview.map = map
        preview.needsUpdate = true
      }
      preview.roughness = finish?.roughness ?? base.roughness
      preview.metalness = pigment ? materialProfiles[pigment.finish].metalness : base.metalness
      preview.clearcoat = finish?.clearcoat ?? 0
      preview.clearcoatRoughness = finish?.clearcoatRoughness ?? 0
      applyMaterial(binding, preview)
    }
    refresh.current()
  }, [status, layers, original, highlightedCategory, assignments, selectedPart])

  return <div ref={host} className="relative h-full w-full bg-[#252b35]">
    <canvas ref={canvas} className="block h-full w-full cursor-grab touch-none active:cursor-grabbing"
      aria-label={t("Interactive 3D vehicle preview")} />
    {status !== "ready" && <div className="pointer-events-none absolute inset-0 grid place-items-center bg-[#252b35]">
      <p className="px-4 text-center text-sm text-white" role="status">
        {t(status === "error" ? "The 3D model could not be loaded on this device." : "Loading vehicle…")}
      </p>
    </div>}
  </div>
}
