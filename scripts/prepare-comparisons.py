"""Extract the seven preselected language varieties from Lexibank IE-CoR v1.2.1.

Usage: python scripts/prepare-comparisons.py path/to/iecor/cldf
Files are read locally. No remote tracking, database or training is required.
"""
import csv
import hashlib
import json
from pathlib import Path
import re
import sys

PINS = {
    "forms": "72e7c50c433f225ad0621642525300c790ba1e0a",
    "parameters": "6d9d4234a48dc56076e6757763c9f8b5bc2f7e28",
    "languages": "c83d14227a3df2bb2a8af733435de72c5319e7c6",
    "cognates": "6f517b33f0b23a91df5d9a9942b45c8801905c81",
}

def read(name):
    path = Path(sys.argv[1]) / (name + ".csv")
    raw = path.read_bytes()
    if hashlib.sha1(f"blob {len(raw)}\0".encode() + raw).hexdigest() != PINS[name]:
        raise ValueError(f"Expected the v1.2.1 Git blob for {name}")
    with path.open(encoding="utf8", newline="") as f:
        yield from csv.DictReader(f)

languages = {r["ID"]:r["Name"] for r in read("languages")
             if r["ID"] in {"80", "105", "110", "112", "133", "173", "302"}}
concepts = {r["ID"]:r["Name"] for r in read("parameters")}
judgments = {}
for r in read("cognates"):
    if r["Cognate_Detection_Method"] == "expert":
        judgments.setdefault(r["Form_ID"], []).append({
            "set": r["Cognateset_ID"], "doubt": r["Doubt"] != "false"})
entries = []
for r in read("forms"):
    lang, concept, key = r["Language_ID"], r["Parameter_ID"], r["ID"]
    if lang not in languages or not r["Form"]:
        continue
    # An unmarked form is not necessarily secure or independently inherited.
    flags = []
    if re.search(r"[*?/\[\](),]", r["Form"]) or r["Form"].startswith("-"):
        flags.append("marked")
    if r["Loan"].lower() not in ("", "false", "0") or re.search(
            r"\b(?:loan|loanword|borrowed|borrowing)\b", r["Comment"], re.I):
        flags.append("possible loan")
    entries.append(dict(id=key, language=lang, concept=concept, meaning=concepts[concept],
                        form=r["Form"], segments=r["Segments"].split(),
                        morphology="stem" if r["Form"].endswith("-") else "other",
                        flags=flags, judgments=judgments.get(key, [])))

data = dict(credit="Heggarty, Paul, Cormac Anderson and Matthew Scarborough (2024). "
            "Indo-European Cognate Relationships database. Leipzig, MPI-EVA. "
            "Lexibank CLDF v1.2.1, seven-variety extract with Workbench screening flags.",
            doi="https://doi.org/10.5281/zenodo.23183358",
            source="https://github.com/lexibank/iecor/tree/v1.2.1/cldf",
            licence="https://creativecommons.org/licenses/by/4.0/",
            blobs=PINS, languages=languages, entries=entries)
target = Path(__file__).resolve().parents[1] / "src/research/iecor.json"
target.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":"))+"\n",encoding="utf8")
print(len(entries), languages)
