"use client"

import { useEffect, useRef, useState, type RefObject } from "react"
import * as THREE from "three"
import { OrbitControls } from "three/addons/controls/OrbitControls.js"
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js"
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js"
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js"
import { useTranslation } from "@/components/language"
import { type MeshVehicle, type ViewAngle } from "@/lib/simulator/catalog"
import { materialProfiles, type Film } from "@/lib/simulator/films"

type Paint = { mesh: THREE.Mesh; original: THREE.Material; preview: THREE.MeshPhysicalMaterial }
const angles: Record<ViewAngle, [number, number, number]> = {
  front: [4.85, 2.65, 5.55],
  rear: [4.85, 2.65, -5.55],
  side: [7.6, 1.95, 0],
}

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

export function MeshPreview({ model, film, angle, original, showCoverage, canvas, onReady }: {
  model: MeshVehicle; film: Film; angle: ViewAngle; original: boolean; showCoverage: boolean
  canvas: RefObject<HTMLCanvasElement | null>; onReady: (ready: boolean) => void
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
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
    loader.loadAsync(model.file).then(({ scene: car }) => {
      if (!active) { disposeCar(car); return }
      object = car
      car.updateMatrixWorld(true)
      const bounds = new THREE.Box3().setFromObject(car)
      const size = bounds.getSize(new THREE.Vector3())
      const factor = 4.8 / Math.max(size.x, size.z)
      const center = bounds.getCenter(new THREE.Vector3())
      const holder = new THREE.Group()
      car.scale.multiplyScalar(factor)
      holder.add(car)
      holder.position.set(-center.x * factor, -bounds.min.y * factor + 0.015, -center.z * factor)
      scene.add(holder)

      car.traverse((node) => {
        if (!(node instanceof THREE.Mesh) || Array.isArray(node.material)) return
        if (model.hiddenMaterials?.includes(node.material.name)) {
          node.visible = false
          return
        }
        if (!model.paintMaterials.includes(node.material.name)) return
        const base = node.material as THREE.MeshStandardMaterial
        const preview = new THREE.MeshPhysicalMaterial({
          color: base.color.clone(), normalMap: base.normalMap, normalScale: base.normalScale,
          metalness: 0.28, roughness: 0.2, clearcoat: 0.93, clearcoatRoughness: 0.08,
          envMapIntensity: 0.82,
        })
        paint.current.push({ mesh: node, original: base, preview })
      })

      if (!paint.current.length) throw new Error("Missing exterior paint surface")
      setStatus("ready")
      render()
      onReady(true)
    }).catch(() => { if (active) setStatus("error") })

    return () => {
      active = false
      resize.disconnect()
      orbit.removeEventListener("change", render)
      orbit.dispose()
      if (object) {
        for (const { mesh, original: base, preview } of paint.current) { mesh.material = base; preview.dispose() }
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
  }, [model, canvas, onReady])

  useEffect(() => {
    const orbit = controls.current
    if (orbit) {
      orbit.object.position.set(...angles[angle])
      orbit.update()
      refresh.current()
    }
  }, [angle])

  useEffect(() => {
    if (status !== "ready") return
    const finish = materialProfiles[film.finish]
    for (const { mesh, original: base, preview } of paint.current) {
      if (original) { mesh.material = base; continue }
      const basePaint = base as THREE.MeshStandardMaterial
      if (film.color) preview.color.set(film.color)
      else preview.color.copy(basePaint.color)
      if (showCoverage) preview.color.lerp(new THREE.Color("#1684fa"), 0.35)
      preview.roughness = finish.roughness
      preview.metalness = film.color ? finish.metalness : 0.22
      preview.clearcoat = finish.clearcoat
      preview.clearcoatRoughness = finish.clearcoatRoughness
      mesh.material = preview
    }
    refresh.current()
  }, [status, film, original, showCoverage])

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
