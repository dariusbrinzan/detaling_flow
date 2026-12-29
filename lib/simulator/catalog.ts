export type Panel = "hood" | "frontBumper" | "frontFenders" | "mirrors" | "sides" | "roof" | "tailgate" | "rearBumper"
export type Coverage = "full" | "front" | "hood"
export type ViewAngle = "front" | "rear" | "side"
export type PhotoAngle = Exclude<ViewAngle, "side">
export type Attribution = { author: string; license: string; licenseUrl: string; source: string }
export type PhotoView = {
  source: string
  width: number
  height: number
  paintReference: number
  panels: Partial<Record<Panel, readonly string[]>>
  trim?: readonly (readonly [path: string, width: number])[]
  credit: Attribution
}

type VehicleDetails = {
  id: string; make: string; name: string; generation: string; year: string
  supportsChrome: boolean
  coverage: readonly Coverage[]
}
export type PhotoVehicle = VehicleDetails & { type: "photo"; views: Record<PhotoAngle, PhotoView> }
export const meshSurfaceNames = ["body", "hood", "frontBumper", "frontFenders", "mirrors", "sides", "roof", "tailgate", "rearBumper", "chrome"] as const
export type MeshSurface = typeof meshSurfaceNames[number]
export type MeshVehicle = VehicleDetails & {
  type: "mesh"; file: string; surfaces: Partial<Record<MeshSurface, readonly string[]>>
  hiddenMaterials?: readonly string[]; rotationY?: number; credit?: Attribution
  profileMatch?: { names: readonly string[]; from: number; to: number }
}
export type ConfiguratorVehicle = PhotoVehicle | MeshVehicle

const base = "/simulator/vehicles/"
const cc0 = "https://creativecommons.org/publicdomain/zero/1.0/"
const ccBy = "https://creativecommons.org/licenses/by/4.0/"
const commons = "https://commons.wikimedia.org/wiki/File:"
const glcCredit = (angle: PhotoAngle): Attribution => ({
  author: "Tokumeigakarinoaoshima", license: "CC0 1.0", licenseUrl: cc0,
  source: commons + `Mercedes-Benz_GLC_220_d_4MATIC_Core_(X254)_${angle}.jpg`,
})
const dusterCredit = (angle: PhotoAngle): Attribution => ({
  author: "Corvettec6r", license: "CC BY 4.0", licenseUrl: ccBy,
  source: commons + `2024_Dacia_Duster_${angle}.jpg`,
})

export const vehicles: readonly ConfiguratorVehicle[] = [
  {
    id: "mercedes-glc-x254", make: "Mercedes-Benz", name: "GLC 220 d 4MATIC Core", generation: "X254", year: "2025",
    type: "photo", supportsChrome: true, coverage: ["full", "front", "hood"],
    views: {
      front: {
        source: base + "glc-front.webp", width: 1000, height: 750, paintReference: 0.79, credit: glcCredit("front"),
        panels: {
          hood: ["M110 316 C118 282 178 252 239 223 Q296 201 364 187 L788 212 Q806 223 797 252 C788 274 745 308 707 355 Q607 374 480 401 Q441 383 366 375 Q235 357 139 343 Q118 340 110 316 Z M266 329 Q272 316 283 319 Q296 321 293 329 Q289 341 274 340 Q266 338 266 329 Z"],
          frontFenders: ["M798 254 Q808 232 790 213 L821 213 L826 229 L841 218 Q842 239 851 247 L852 267 Q846 285 837 339 L818 396 Q816 377 803 368 Q779 357 753 394 L730 392 Q740 365 718 357 Q744 322 767 296 Z"],
          frontBumper: ["M100 340 L109 350 Q98 375 107 412 Q123 463 179 484 Q254 509 337 518 Q414 527 456 514 Q478 495 495 465 L506 437 Q530 452 546 466 Q570 478 597 466 L682 447 Q722 430 733 392 L753 396 Q743 412 738 437 Q720 521 712 588 Q708 632 694 641 Q648 649 588 647 Q547 613 535 608 Q528 593 521 591 L499 585 L457 589 L344 555 L319 551 L202 509 Q196 509 190 515 L131 499 Q103 489 94 510 L84 498 L88 464 L76 439 L74 419 Z M585 574 Q581 556 610 544 Q647 532 669 542 Q686 554 694 592 Q695 616 675 618 Q641 622 615 607 Q592 594 585 574 Z"],
          mirrors: ["M847 187 Q848 172 864 171 Q887 171 909 185 L913 197 Q890 204 847 205 Z"],
          sides: ["M852 268 Q865 262 872 239 Q905 228 912 205 L914 194 L908 173 L903 149 Q921 154 931 179 Q943 201 943 228 L935 270 Q924 285 916 305 L908 353 Q884 403 852 429 L818 480 L822 405 Q823 369 841 336 Z M885 236 Q891 222 897 224 Q902 232 896 247 Q891 253 885 250 Z M922 207 L928 200 L934 209 L930 216 Z"],
          roof: ["M470 84 Q480 65 509 58 Q636 47 793 55 L789 76 Q654 66 532 74 Q500 76 470 84 Z", "M791 81 Q805 52 823 52 Q859 48 884 94 L904 148 L899 154 Q876 91 855 76 Q840 63 824 74 Q811 103 819 132 L821 211 L790 210 Z"],
        },
        trim: [
          ["M114 396 Q152 406 200 426 M318 450 Q374 459 469 459", 9],
          ["M112 389 Q109 361 127 350 Q135 341 155 345 L453 393 Q477 396 487 421 Q508 450 472 483 Q450 514 410 518 Q300 524 179 484 Q119 464 111 425 Q108 408 112 389 Z", 3],
          ["M107 497 Q147 510 193 528 M324 560 Q375 571 404 578 Q442 594 489 588 Q510 601 525 621", 8],
          ["M99 516 Q85 545 119 561 Q148 575 193 582 M201 590 Q306 623 383 635 Q469 658 509 648 Q522 646 512 638 L493 618", 6],
        ],
      },
      rear: {
        source: base + "glc-rear.webp", width: 1000, height: 750, paintReference: 0.76, credit: glcCredit("rear"),
        panels: {
          roof: ["M216 79 Q320 57 492 53 Q557 51 606 49 Q782 31 842 105 Q783 62 747 71 Q694 73 667 119 Q651 144 643 184 L640 209 Q622 211 570 239 L550 234 Q578 173 583 109 Q503 92 430 93 L207 99 Q194 97 205 87 Z M252 83 L381 83 L383 90 L254 92 Z"],
          tailgate: ["M103 220 Q126 232 170 238 Q346 262 550 231 L517 297 Q379 301 233 281 L119 268 L87 252 Z M214 254 Q228 241 242 245 Q253 251 248 264 Q238 281 222 278 Q208 274 214 254 Z M425 276 L509 279 L505 292 L426 294 Z",
            "M74 307 Q101 301 128 293 L178 298 L178 377 Q243 389 290 396 Q303 357 300 316 L350 324 Q391 352 489 369 Q480 447 468 471 Q449 503 405 501 Q285 498 159 469 Q96 454 79 426 Q66 394 74 307 Z"],
          rearBumper: ["M67 309 L74 310 Q68 387 81 423 Q96 452 170 473 Q278 499 411 504 Q461 501 476 459 Q488 418 496 372 L557 383 Q641 378 672 334 Q671 397 723 415 Q700 493 690 577 L679 593 Q665 602 625 597 Q478 576 323 547 Q169 518 63 463 L55 448 Q54 418 50 397 L59 372 Z"],
          sides: ["M644 213 Q670 223 716 216 L899 203 L903 221 Q916 223 929 207 Q946 209 953 239 L942 258 Q928 284 928 314 L922 355 Q854 423 814 476 Q824 396 814 371 Q795 336 767 362 Q740 382 726 413 Q687 410 671 368 L667 339 Q694 313 673 299 Q651 280 603 291 L520 299 L553 235 Z M805 277 Q817 272 829 277 L830 291 Q819 299 807 293 Z M875 241 L894 242 L898 249 L891 257 L872 254 Z"],
          mirrors: ["M905 177 Q911 168 924 170 Q938 172 949 186 L950 193 Q941 197 907 198 Z"],
        },
        trim: [["M68 502 Q183 550 289 578 Q367 600 432 614 Q508 622 532 649", 17], ["M394 639 Q448 627 492 648 Q518 658 526 674 Q503 683 479 680 Q414 670 394 639 Z", 4]],
      },
    },
  },
  {
    id: "dacia-duster-iii", make: "Dacia", name: "Duster", generation: "III", year: "2024",
    type: "photo", supportsChrome: false, coverage: ["full", "front", "hood"],
    views: {
      front: {
        source: base + "duster-front.webp", width: 1000, height: 669, paintReference: 0.79, credit: dusterCredit("front"),
        panels: {
          hood: ["M366 251 L684 242 Q762 251 840 270 Q896 283 911 303 L919 309 Q784 318 659 322 Q628 285 565 273 Q486 249 367 257 Z"],
          frontFenders: ["M371 260 Q495 255 569 277 Q625 292 654 320 L555 313 Q552 338 576 363 L594 374 L613 387 L612 469 L580 474 Q559 414 526 373 Q490 333 436 337 Q399 340 375 388 L371 347 Z"],
          frontBumper: ["M591 373 Q653 374 729 368 Q854 363 926 347 L936 373 Q856 383 804 394 L731 404 Q685 413 663 434 L661 471 Q650 476 592 472 L612 468 L612 391 L616 390 L616 469 L621 468 L622 395 Z"],
          mirrors: ["M282 207 Q300 199 322 203 Q335 208 334 218 L333 244 Q316 252 286 239 Q277 231 280 214 Z"],
          sides: ["M94 199 Q104 221 132 240 Q204 255 330 260 Q350 262 368 255 L379 267 L373 286 L330 288 Q321 289 323 318 L341 345 L347 463 Q232 450 140 411 Q116 343 96 317 Q78 297 46 306 L37 315 L42 248 L60 226 L77 205 Z M212 292 Q215 285 228 285 L245 290 L249 297 Q247 304 235 302 L212 298 Z"],
          roof: ["M82 164 Q99 146 139 143 Q203 133 267 132 Q305 133 326 144 L394 243 L378 246 L355 213 Q325 173 302 151 Q288 140 254 143 Q173 147 133 162 Q110 170 95 194 L89 195 Z",
            "M332 130 Q458 127 528 138 Q567 145 594 166 L583 169 Q563 152 513 147 Q427 141 345 148 Z"],
        },
      },
      rear: {
        source: base + "duster-rear.webp", width: 1000, height: 712, paintReference: 0.74, credit: dusterCredit("rear"),
        panels: {
          roof: ["M112 153 Q168 143 242 136 Q307 126 371 128 L379 139 Q367 156 347 173 Q309 159 288 157 Q234 162 178 166 L126 168 Z",
            "M381 130 Q506 118 641 128 Q723 127 764 155 Q791 175 822 209 L815 217 Q783 183 753 163 Q716 140 650 145 L518 146 Q445 142 424 156 Q405 176 414 212 L384 225 Q353 244 323 259 L251 257 Q312 228 345 184 Z"],
          tailgate: ["M57 239 Q75 251 122 255 Q183 261 238 251 L239 280 L231 443 Q152 429 59 408 L49 359 L49 270 Z M81 278 L187 296 L185 318 L168 319 L167 360 L77 350 L84 306 L63 296 Z M81 270 L149 277 L145 293 L83 286 Z"],
          rearBumper: ["M242 362 L382 339 L381 307 L416 322 Q438 325 468 315 L482 357 Q437 361 410 387 Q379 417 351 468 L305 471 Q273 466 255 455 L241 448 Z"],
          sides: ["M239 257 Q272 250 319 228 L345 187 L387 214 L418 211 Q454 230 495 239 L516 357 Q468 355 429 374 Q386 397 352 470 L312 471 L243 444 L242 364 L262 354 L379 338 L382 306 L257 282 L241 279 Z",
            "M495 240 Q521 254 554 257 L702 256 Q723 329 708 437 L582 473 Q584 414 554 382 Q539 365 519 360 L505 273 Z",
            "M703 256 L814 251 L827 247 L849 250 L869 273 L832 279 L831 309 L844 327 L834 415 L710 438 Q724 351 703 256 Z M720 296 Q729 287 750 289 L759 301 Q744 314 718 307 Z"],
          frontFenders: ["M855 238 Q948 235 960 259 Q968 271 971 301 L968 323 Q952 298 925 299 Q896 299 874 323 L867 337 L871 273 L850 249 Z"],
          mirrors: ["M820 216 Q821 203 833 207 Q853 215 855 230 L849 240 L821 229 Z"],
        },
      },
    },
  },
  {
    id: "bmw-m4-g82", make: "BMW", name: "M4 Competition M Package", generation: "G82", year: "2021–2024",
    type: "mesh", file: base + "bmw-m4.glb", surfaces: { body: ["Meshesbody151Mtl", "Mesheszx1Mtl"] }, hiddenMaterials: ["Mesheslivery1Mtl"],
    supportsChrome: false, coverage: ["full"],
    credit: {
      author: "SRT Performance™", license: "CC BY 4.0", licenseUrl: ccBy,
      source: "https://sketchfab.com/3d-models/bmw-m4-competition-m-package-5c0a2dafb1ad408d9fc9eeef9aee531b",
    },
  },
]

export const frontPanels: readonly Panel[] = ["hood", "frontBumper", "frontFenders", "mirrors"]

export function coveredPanel(panel: Panel, coverage: Coverage) {
  return coverage === "full" || (coverage === "hood" ? panel === "hood" : frontPanels.includes(panel))
}

export type VehicleIdentity = { make: string; model: string; year: number | null }

export function meshCoverage(surfaces: Iterable<MeshSurface>): Coverage[] {
  const available = new Set(surfaces)
  const coverage: Coverage[] = ["full"]
  if (available.has("hood") && available.has("frontBumper") && available.has("frontFenders")) coverage.push("front")
  if (available.has("hood")) coverage.push("hood")
  return coverage
}

export function meshSurfaceCovered(surface: MeshSurface, coverage: Coverage, chrome: boolean) {
  if (chrome) return surface === "chrome"
  if (surface === "chrome") return false
  return surface === "body" ? coverage === "full" : coveredPanel(surface, coverage)
}

export function modelForProfile(profile: VehicleIdentity, catalog: readonly ConfiguratorVehicle[] = vehicles) {
  const name = `${profile.make} ${profile.model}`.toLowerCase().replace(/[- ]+/g, " ")
  if (!profile.year) return undefined
  const year = profile.year
  const fromCatalog = catalog.find((entry) => entry.type === "mesh" && entry.profileMatch
    && entry.make.toLowerCase().trim() === profile.make.toLowerCase().trim()
    && entry.profileMatch.names.some((alias) => alias.toLowerCase().trim() === profile.model.toLowerCase().trim())
    && year >= entry.profileMatch.from && year <= entry.profileMatch.to)
  if (fromCatalog) return fromCatalog
  if (/dacia duster/.test(name) && profile.year >= 2024) return vehicles[1]
  if (/mercedes(?: benz)? glc.*220\s*d.*core/.test(name) && profile.year >= 2023) return vehicles[0]
  if (/bmw m4 competition/.test(name) && profile.year >= 2021 && profile.year <= 2024) return vehicles[2]
  return undefined
}
