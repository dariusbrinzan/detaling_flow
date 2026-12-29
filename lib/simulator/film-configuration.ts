import { meshSurfaceCovered, type ConfiguratorVehicle, type Coverage, type MeshSurface, type ViewAngle } from "./catalog"
import { defaultFilmIds, filmCategories, films, type Category, type Film } from "./films"

export type FilmLayer = { film: Film; coverage: Coverage }
export type FilmSetup = Partial<Record<Category, FilmLayer | null>>
export type SharedConfiguration = {
  model?: string; view?: string
  film?: string; coverage?: string
  wrap?: string; wrapCoverage?: string; ppf?: string; ppfCoverage?: string; chrome?: string; category?: string
}

export function configuredFilms(setup: FilmSetup) {
  return filmCategories.flatMap((category) => setup[category] ?? [])
}

export function filmLabel(film: Film) {
  return `${film.maker} ${film.code ?? film.name}`
}

export function filmSetupFromLink(model: ConfiguratorVehicle | undefined, shared: SharedConfiguration | undefined) {
  const availableFilm = (id: string | undefined) => films.find((film) =>
    film.id === id && (film.category !== "chrome" || model?.supportsChrome))
  const coverage = (value: string | undefined) => model?.coverage.find((item) => item === value) ?? "full"
  const setup: FilmSetup = {}
  if (shared && (shared.wrap !== undefined || shared.ppf !== undefined || shared.chrome !== undefined)) {
    for (const category of filmCategories) {
      const film = availableFilm(shared[category])
      setup[category] = null
      if (film?.category === category) {
        const area = category === "wrap" ? shared.wrapCoverage : category === "ppf" ? shared.ppfCoverage : undefined
        setup[category] = { film, coverage: coverage(area) }
      }
    }
    const category = filmCategories.find((item) => item === shared.category && (item !== "chrome" || model?.supportsChrome))
    return { setup, category: category ?? configuredFilms(setup)[0]?.film.category ?? "wrap" }
  }
  const film = availableFilm(shared?.film) ?? films.find((item) => item.id === defaultFilmIds.wrap)!
  setup[film.category] = { film, coverage: coverage(shared?.coverage) }
  return { setup, category: film.category }
}

export function filmSetupQuery(model: string, setup: FilmSetup, category: Category, view: ViewAngle) {
  return new URLSearchParams({
    model, view, category,
    wrap: setup.wrap?.film.id ?? "", wrapCoverage: setup.wrap?.coverage ?? "full",
    ppf: setup.ppf?.film.id ?? "", ppfCoverage: setup.ppf?.coverage ?? "full",
    chrome: setup.chrome?.film.id ?? "",
  })
}

export function repairFilmSetup(setup: FilmSetup, model: ConfiguratorVehicle | undefined) {
  const result: FilmSetup = { ...setup }
  for (const { film, coverage } of configuredFilms(setup)) {
    if (film.category === "chrome" && !model?.supportsChrome) {
      delete result.chrome
      continue
    }
    result[film.category] = { film, coverage: model?.coverage.includes(coverage) ? coverage : "full" }
  }
  return result
}

export function meshSurfaceFilms(layers: readonly FilmLayer[], surface: MeshSurface) {
  return layers.filter(({ film, coverage }) => meshSurfaceCovered(surface, coverage, film.category === "chrome"))
}
