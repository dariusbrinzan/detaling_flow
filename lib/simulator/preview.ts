export type Surface = "body" | "trim"
export type Finish = "gloss" | "satin" | "matte"
export type Point = [number, number]
export type Region = { surface: Surface; points: Point[] }
export type FinishOptions = { color: string; finish: Finish }
export type PreviewSettings = { body: FinishOptions | null; trim: FinishOptions | null }

export const samplePhoto = "/simulator/studio-sedan.webp"

const bodyPaths = [
  "M123 498 Q177 419 334 404 L444 389 L825 386 Q860 386 875 392 Q879 407 849 418 Q691 451 609 489 L404 527 Q387 523 344 520 L151 515 Z",
  "M422 531 Q551 505 638 491 Q685 480 693 504 Q684 527 653 552 L628 562 L675 565 Q702 563 721 546 Q739 517 767 502 Q819 471 859 493 L915 527 L928 467 L912 432 L913 407 L876 393 Q888 409 853 418 Q693 451 609 489 Z",
  "M914 410 L960 401 L959 412 Q954 421 971 425 Q996 430 1005 408 L1349 380 Q1371 365 1386 371 Q1421 383 1438 412 L1436 420 L1463 451 Q1485 522 1476 594 Q1472 637 1430 654 Q1443 586 1428 533 Q1410 465 1374 471 Q1343 475 1324 522 Q1312 554 1300 617 L1287 681 L876 743 Q910 671 900 601 Q895 540 864 518 Q838 496 815 503 Q864 496 912 529 Z",
  "M77 562 L103 565 L93 588 L112 686 L116 711 L342 725 Q367 730 380 712 L429 584 L450 590 L488 572 L625 563 Q661 564 682 553 L720 549 Q702 589 697 649 L678 758 Q670 778 649 779 L427 779 L350 761 L90 748 Q68 740 69 726 L91 712 L110 698 L99 696 L77 717 L70 695 L69 631 Q66 598 77 562 Z M442 716 L504 737 L602 742 Q624 739 627 728 L613 660 Q609 641 586 638 L508 646 L479 650 Z M89 637 L71 626 L75 684 L90 707 L107 698 Z",
  "M969 368 Q987 340 1010 342 Q1048 342 1073 355 L1081 372 L1076 377 L968 383 Z",
  "M974 244 Q1011 227 1075 228 Q1244 227 1354 340 L1385 372 Q1367 366 1346 381 Q1345 352 1321 328 Q1224 243 1084 238 Q1027 235 995 256 Q959 291 913 405 L887 393 Q936 296 974 244 Z",
]

const trimPaths = [
  ["M914 401 Q938 346 965 290 Q992 235 1050 241 Q1120 234 1203 254 Q1276 274 1323 324 Q1337 339 1342 379", 9],
  ["M914 405 L960 400 M1068 389 L1341 381", 8],
  ["M122 548 Q131 533 150 525 Q210 521 293 524 L368 527 Q387 528 397 544 L415 575 Q421 583 415 601 L378 704 Q371 725 351 724 L151 711 Q125 711 117 687 L105 581 Q105 565 122 548 Z", 12],
] as const

function hex(hexColor: string): [number, number, number] {
  return [1, 3, 5].map((start) => Number.parseInt(hexColor.slice(start, start + 2), 16)) as [number, number, number]
}

export function paintSurface(pixels: Uint8ClampedArray, mask: Uint8ClampedArray, options: FinishOptions, surface: Surface = "body") {
  const color = hex(options.color)
  const luma = (color[0] * 0.2126 + color[1] * 0.7152 + color[2] * 0.0722) / 255
  const darkFinish = 1 - luma
  const reflection = surface === "trim"
    ? { gloss: 0.23, satin: 0.11, matte: 0.05 }[options.finish]
    : { gloss: 0.59, satin: 0.33, matte: 0.17 }[options.finish]
  const front = { gloss: 1, satin: 0.94, matte: 0.9 }[options.finish]

  for (let index = 0; index < pixels.length; index += 4) {
    const strength = mask[index + 3] / 255
    if (!strength) continue
    const light = (pixels[index] * 0.2126 + pixels[index + 1] * 0.7152 + pixels[index + 2] * 0.0722) / 255
    const shade = Math.min(1.34, Math.pow(light / 0.56, 1.15)) * front
    const highlight = Math.pow(Math.max(0, (light - 0.51) / 0.49), 1.42) * reflection
    const ambient = light * darkFinish * (options.finish === "matte" ? 11 : 17)
    for (let channel = 0; channel < 3; channel++) {
      const material = Math.min(255, color[channel] * shade + ambient + (255 - color[channel]) * highlight)
      pixels[index + channel] = pixels[index + channel] * (1 - strength) + material * strength
    }
  }
}

function surfaceMask(width: number, height: number, surface: Surface, sample: boolean, regions: Region[]) {
  const layer = document.createElement("canvas")
  layer.width = width
  layer.height = height
  const context = layer.getContext("2d", { willReadFrequently: true })
  if (!context) return null

  if (sample) {
    context.save()
    context.scale(width / 1536, height / 1024)
    if (surface === "body") {
      for (const shape of bodyPaths) context.fill(new Path2D(shape), "evenodd")
    } else {
      context.lineCap = "round"
      context.lineJoin = "round"
      for (const [shape, lineWidth] of trimPaths) {
        context.lineWidth = lineWidth
        context.stroke(new Path2D(shape))
      }
    }
    context.restore()
  }

  for (const region of regions) {
    if (region.surface !== surface || region.points.length < 3) continue
    const path = new Path2D()
    region.points.forEach(([x, y], index) => {
      if (index === 0) path.moveTo(x * width, y * height)
      else path.lineTo(x * width, y * height)
    })
    path.closePath()
    context.fill(path)
  }
  return context.getImageData(0, 0, width, height).data
}

export function renderPreview(canvas: HTMLCanvasElement, image: HTMLImageElement, settings: PreviewSettings, sample: boolean, regions: Region[]) {
  const scale = Math.min(1, 1800 / Math.max(image.naturalWidth, image.naturalHeight))
  const width = Math.round(image.naturalWidth * scale)
  const height = Math.round(image.naturalHeight * scale)
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width
    canvas.height = height
  }
  const context = canvas.getContext("2d", { willReadFrequently: true })
  if (!context) return
  context.drawImage(image, 0, 0, width, height)
  const data = context.getImageData(0, 0, width, height)
  for (const surface of ["body", "trim"] as const) {
    const options = settings[surface]
    if (!options) continue
    const mask = surfaceMask(width, height, surface, sample, regions)
    if (mask) paintSurface(data.data, mask, options, surface)
  }
  context.putImageData(data, 0, 0)
}
