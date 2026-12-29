export type Finish = "gloss" | "satin" | "matte" | "metallic"
export type Category = "wrap" | "ppf" | "chrome"
export const filmCategories = ["wrap", "ppf", "chrome"] as const
export const defaultFilmIds = { wrap: "3m-g217", ppf: "xpel-ultimate", chrome: "trim-3m-g12" } satisfies Record<Category, string>
export type Film = {
  id: string; maker: string; series: string; name: string; code?: string
  finish: Finish; color?: string; category: Category; source: string
}

const threeM = "https://multimedia.3m.com/mws/media/2533870O/3m-2080-car-wrap-film-swatch-poster-follow-your-own-road-pl.pdf"
const avery = "https://graphics.averydennison.com/ap-en/home/graphics-products/vehicle-wrapping-films/swf900-supreme-wrapping-film/range.html"

export const films: readonly Film[] = [
  { id: "3m-g217", maker: "3M", series: "Wrap Film 2080", name: "Deep Blue Metallic", code: "G217", finish: "metallic", color: "#203f70", category: "wrap", source: threeM },
  { id: "3m-g12", maker: "3M", series: "Wrap Film 2080", name: "Gloss Black", code: "G12", finish: "gloss", color: "#18191e", category: "wrap", source: "https://www.3m.com/3M/en_US/p/d/v101666042/" },
  { id: "3m-s120", maker: "3M", series: "Wrap Film 2080", name: "Satin White Aluminum", code: "S120", finish: "satin", color: "#a9adae", category: "wrap", source: threeM },
  { id: "3m-dm12", maker: "3M", series: "Wrap Film 2080", name: "Dead Matte Black", code: "DM12", finish: "matte", color: "#232426", category: "wrap", source: threeM },
  { id: "avery-682", maker: "Avery Dennison", series: "Supreme Wrapping Film", name: "Dark Blue", code: "SW900-682-O", finish: "satin", color: "#162c50", category: "wrap", source: avery },
  { id: "avery-823", maker: "Avery Dennison", series: "Supreme Wrapping Film", name: "Black Rock Grey Metallic", code: "SW900-823-M", finish: "satin", color: "#42474f", category: "wrap", source: avery },
  { id: "avery-643", maker: "Avery Dennison", series: "Supreme Wrapping Film", name: "Frosty Blue Metallic", code: "SW900-643-M", finish: "matte", color: "#748991", category: "wrap", source: avery },
  { id: "avery-433", maker: "Avery Dennison", series: "Supreme Wrapping Film", name: "Cardinal Red", code: "SW900-433-O", finish: "gloss", color: "#b61e30", category: "wrap", source: avery },
  { id: "avery-792", maker: "Avery Dennison", series: "Supreme Wrapping Film", name: "Dark Green", code: "SW900-792-O", finish: "gloss", color: "#20473c", category: "wrap", source: avery },
  { id: "avery-712", maker: "Avery Dennison", series: "Supreme Wrapping Film", name: "Khaki Green", code: "SW900-712-O", finish: "satin", color: "#6d7054", category: "wrap", source: avery },
  { id: "avery-215", maker: "Avery Dennison", series: "Supreme Wrapping Film", name: "Gold", code: "SW900-215-M", finish: "metallic", color: "#b9904f", category: "wrap", source: avery },
  { id: "xpel-ultimate", maker: "XPEL", series: "Paint Protection Film", name: "ULTIMATE PLUS", finish: "gloss", category: "ppf", source: "https://www.xpel.com/en-au/products/ultimate-plus" },
  { id: "xpel-stealth", maker: "XPEL", series: "Paint Protection Film", name: "STEALTH", finish: "satin", category: "ppf", source: "https://www.xpel.com/products/stealth" },
  { id: "xpel-black", maker: "XPEL", series: "Paint Protection Film", name: "ULTIMATE PLUS BLACK", finish: "gloss", color: "#17181d", category: "ppf", source: "https://xpel.co.uk/products/paint-protection-film/ultimate-plus-black/" },
  { id: "3m-200-gloss", maker: "3M", series: "Scotchgard PPF", name: "Pro Series 200 Gloss", finish: "gloss", category: "ppf", source: "https://www.3m.com/3M/en_US/p/dc/v101396026/" },
  { id: "3m-200-matte", maker: "3M", series: "Scotchgard PPF", name: "Pro Series 200 Matte", finish: "matte", category: "ppf", source: "https://multimedia.3m.com/mws/media/2358395O/scotchgard-paint-protection-film-pro-series-200-matte.pdf" },
  { id: "trim-3m-g12", maker: "3M", series: "Wrap Film 2080", name: "Gloss Black", code: "G12", finish: "gloss", color: "#101115", category: "chrome", source: "https://www.3m.com/3M/en_US/p/d/v101666042/" },
  { id: "trim-avery-197", maker: "Avery Dennison", series: "Supreme Wrapping Film", name: "Satin Black", code: "SW900-197-O", finish: "satin", color: "#202125", category: "chrome", source: avery },
  { id: "trim-3m-dm12", maker: "3M", series: "Wrap Film 2080", name: "Dead Matte Black", code: "DM12", finish: "matte", color: "#232426", category: "chrome", source: threeM },
]

export const finishLabels: Record<Finish, string> = { gloss: "Gloss", satin: "Satin", matte: "Matte", metallic: "Metallic" }

export const materialProfiles = {
  gloss: { roughness: 0.21, metalness: 0.19, clearcoat: 0.98, clearcoatRoughness: 0.08, reflection: 0.65 },
  satin: { roughness: 0.45, metalness: 0.12, clearcoat: 0.35, clearcoatRoughness: 0.37, reflection: 0.33 },
  matte: { roughness: 0.69, metalness: 0.08, clearcoat: 0.06, clearcoatRoughness: 0.69, reflection: 0.15 },
  metallic: { roughness: 0.27, metalness: 0.48, clearcoat: 0.91, clearcoatRoughness: 0.12, reflection: 0.57 },
} as const
