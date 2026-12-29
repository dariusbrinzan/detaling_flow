import { env, InferenceSession, Tensor } from "onnxruntime-web/wasm"
import { paintablePanel } from "./panel-mask"

const modelRoot = "https://huggingface.co/Acly/MobileSAM/resolve/0d3b403339b4674a82493d5e97964dd78089ddc8/"
const options: InferenceSession.SessionOptions = { executionProviders: ["wasm"] }
let sessions: Promise<readonly [InferenceSession, InferenceSession]> | undefined

function loadSessions() {
  env.wasm.numThreads = 1
  env.wasm.proxy = true
  env.wasm.wasmPaths = `https://cdn.jsdelivr.net/npm/onnxruntime-web@${env.versions.web}/dist/`
  sessions ??= Promise.all([
    InferenceSession.create(modelRoot + "mobile_sam_image_encoder.onnx", options),
    InferenceSession.create(modelRoot + "sam_mask_decoder_multi.onnx", options),
  ]).catch((error) => {
    sessions = undefined
    throw error
  })
  return sessions
}

export type PhotoPoint = { x: number; y: number }

export async function preparePanelSelection(photo: HTMLCanvasElement) {
  const scale = 1024 / Math.max(photo.width, photo.height)
  const width = Math.round(photo.width * scale)
  const height = Math.round(photo.height * scale)
  const scaled = document.createElement("canvas")
  scaled.width = width
  scaled.height = height
  const context = scaled.getContext("2d", { willReadFrequently: true })!
  context.drawImage(photo, 0, 0, width, height)
  const rgba = context.getImageData(0, 0, width, height).data
  const rgb = new Float32Array(width * height * 3)
  for (let source = 0, target = 0; source < rgba.length; source += 4, target += 3) {
    rgb[target] = rgba[source]
    rgb[target + 1] = rgba[source + 1]
    rgb[target + 2] = rgba[source + 2]
  }

  const [encoder, decoder] = await loadSessions()
  const image = new Tensor("float32", rgb, [height, width, 3])
  const result = await encoder.run({ [encoder.inputNames[0]]: image })
  const embedding = result[encoder.outputNames[0]]

  return async ({ x, y }: PhotoPoint) => {
    const { masks, iou_predictions: scores } = await decoder.run({
      image_embeddings: embedding,
      point_coords: new Tensor("float32", [x * width / photo.width, y * height / photo.height, 0, 0], [1, 2, 2]),
      point_labels: new Tensor("float32", [1, -1], [1, 2]),
      mask_input: new Tensor("float32", new Float32Array(256 * 256), [1, 1, 256, 256]),
      has_mask_input: new Tensor("float32", [0], [1]),
      orig_im_size: new Tensor("float32", [photo.height, photo.width], [2]),
    })

    const logits = masks.data as Float32Array
    const confidence = scores.data as Float32Array
    const area = photo.width * photo.height
    const anchor = Math.floor(y) * photo.width + Math.floor(x)
    const candidates = Array.from(confidence, (score, index) => {
      const offset = index * area
      let size = 0
      for (let pixel = 0; pixel < area; pixel++) if (logits[offset + pixel] > 0) size++
      return { index, score, size, includesAnchor: logits[offset + anchor] > 0 }
    }).filter((candidate) => candidate.includesAnchor && candidate.size > 6)
    if (!candidates.length) return new ImageData(photo.width, photo.height)

    const bestScore = Math.max(...candidates.map((candidate) => candidate.score))
    const largest = Math.max(...candidates.map((candidate) => candidate.size))
    // A broad whole-car silhouette also contains the glass, wheels and grille.
    // Prefer a plausible smaller part and leave ambiguous selections for the brush.
    const best = candidates.filter((candidate) => candidate.score >= Math.max(0.65, bestScore - 0.27)
      && candidate.size < largest * 0.8 && candidate.size < area * 0.22)
      .sort((a, b) => a.size - b.size)[0]
    if (!best) return new ImageData(photo.width, photo.height)
    return paintablePanel(logits.subarray(best.index * area, (best.index + 1) * area), photo.width, photo.height, anchor)
  }
}
