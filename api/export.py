"""Write the API answers as JSON files, so the website can be hosted as plain static files.
Run: python -m api.export web/dist/data"""

import json
import sys
from pathlib import Path

from fastapi.encoders import jsonable_encoder

from api.main import distribution, history, org_detail, orgs, summary


def main() -> None:
    out = Path(sys.argv[1])
    for name, endpoint in {
        "summary": summary,
        "orgs": orgs,
        "history": history,
        "distribution": distribution,
    }.items():
        write(out / f"{name}.json", endpoint())
    publishers = orgs()
    for org in publishers:
        write(out / "orgs" / f"{org['slug']}.json", org_detail(org["slug"]))
    print(f"wrote 4 files and {len(publishers)} publisher files to {out}")


def write(path: Path, data) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(jsonable_encoder(data)))


if __name__ == "__main__":
    main()
