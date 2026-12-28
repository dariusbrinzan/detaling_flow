"""Refresh the simulator's make/model index from public transport datasets."""
import csv
import io
import json
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path
from urllib.request import urlopen

VPIC = "https://vpic.nhtsa.dot.gov/api/vehicles/"
UK_FILES = [
    "https://assets.publishing.service.gov.uk/media/69ef3c3a20a498c16734afd1/df_VEH0124_AM.csv",
    "https://assets.publishing.service.gov.uk/media/69ef3c8520a498c16734afd2/df_VEH0124_NZ.csv",
]
EXCLUDED = {"", "MISSING", "OTHER", "UNKNOWN", "NOT RECORDED", "UNDEFINED", "[X]", "[Z]"}
NAMES = {"BMW", "BYD", "DS", "GMC", "GWM", "MG", "MINI", "NIO", "RAM", "SEAT", "TVR", "VW", "XPENG"}
ALIASES = {"MERCEDES BENZ": "MERCEDES-BENZ", "VW": "VOLKSWAGEN", "SKODA": "ŠKODA", "ROLLS ROYCE": "ROLLS-ROYCE"}


def vpic(path):
    with urlopen(f"{VPIC}{path}?format=json", timeout=90) as response:
        return json.load(response)["Results"]


def uk_catalog(url):
    result = set()
    with urlopen(url, timeout=90) as response:
        rows = csv.DictReader(io.TextIOWrapper(response, encoding="cp1252"))
        for row in rows:
            if row["BodyType"] not in {"Cars", "Light goods vehicles"}:
                continue
            make = row["Make"].strip()
            model = row["GenModel"].strip()
            year = row["YearManufacture"]
            result.add((make, model, int(year) if year.isdecimal() and 1886 <= int(year) <= 2100 else None))
    return result


def branded_make(make):
    if make in NAMES:
        return make
    return make.title()


def add(catalog, make, model, year=None):
    original_make = make.upper().strip()
    make = ALIASES.get(original_make, original_make)
    model = " ".join(model.split())
    if model.upper().startswith(original_make + " "):
        model = model[len(original_make) + 1:]
    if make in EXCLUDED or model.upper() in EXCLUDED or len(model) > 85:
        return
    models = catalog.setdefault(make, {})
    entry = models.setdefault(model.casefold(), [model, set()])
    if year:
        entry[1].add(year)


def main():
    with ThreadPoolExecutor() as pool:
        vpic_rows = pool.submit(vpic, "GetModelsForMake/%2A")
        types = [pool.submit(vpic, f"GetMakesForVehicleType/{kind}") for kind in ("car", "mpv", "truck")]
        uk_rows = [pool.submit(uk_catalog, url) for url in UK_FILES]
        allowed = {row["MakeId"] for result in types for row in result.result()}
        catalog = {}
        for record in vpic_rows.result():
            if record["Make_ID"] in allowed:
                add(catalog, record["Make_Name"], record["Model_Name"])
        for source in uk_rows:
            for make, model, year in sorted(source.result(), key=lambda row: (row[0], row[1], row[2] or 0)):
                add(catalog, make, model, year)

    payload = {
        "updated": datetime.now(timezone.utc).date().isoformat(),
        "makes": [
            [branded_make(make), [[model, sorted(years, reverse=True)] for model, years in sorted(models.values(), key=lambda row: row[0].casefold())]]
            for make, models in sorted(catalog.items())
        ],
    }
    if len(catalog) < 300 or sum(len(models) for models in catalog.values()) < 4000:
        raise RuntimeError("The sources returned an incomplete snapshot")
    path = Path(__file__).resolve().parents[1] / "public" / "simulator" / "vehicles.json"
    path.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"{len(catalog)} makes, {sum(len(models) for models in catalog.values())} models")


if __name__ == "__main__":
    main()
