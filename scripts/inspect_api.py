"""Print the real field paths of a few opendata.swiss datasets and save a sample.
Run: python scripts/inspect_api.py   (standard library only)"""

import json
import urllib.request

HOSTS = ["https://opendata.swiss", "https://ckan.opendata.swiss"]
UA = {"User-Agent": "OpenDataScoreCH/0.1 (student project)"}


def get(path):
    for host in HOSTS:
        try:
            req = urllib.request.Request(host + path, headers=UA)
            with urllib.request.urlopen(req, timeout=30) as r:
                return json.load(r), host
        except (OSError, ValueError) as e:
            print("failed:", host + path, e)
    raise SystemExit("API not reachable")


def flatten(obj, prefix=""):
    if isinstance(obj, dict):
        for k, v in obj.items():
            yield from flatten(v, f"{prefix}.{k}" if prefix else k)
    elif isinstance(obj, list):
        yield prefix + "[]", f"list of {len(obj)}"
        if obj:
            yield from flatten(obj[0], prefix + "[]")
    else:
        yield prefix, str(obj)[:70]


data, host = get("/api/3/action/package_search?rows=5")
print("host:", host, "| total datasets:", data["result"]["count"])
with open("docs/sample_packages.json", "w") as f:
    json.dump(data["result"]["results"], f, indent=2, ensure_ascii=False)
for path, sample in flatten(data["result"]["results"][0]):
    print(f"{path:55} {sample}")
print("\nSaved docs/sample_packages.json. Copy the paths you need into docs/fields.md.")

for rows in (100, 1000, 2000):
    try:
        d, _ = get(f"/api/3/action/package_search?rows={rows}&fl=id")
        print("rows", rows, "ok, returned", len(d["result"]["results"]))
    except SystemExit:
        print("rows", rows, "refused")
        break
