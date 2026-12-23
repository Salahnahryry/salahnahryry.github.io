"""Copies the few numbers the site draws out of each project's own results file."""
import json
from pathlib import Path
P = Path(__file__).resolve().parents[2]
load = lambda p: json.loads((P / p / "results" / ("chaos.json" if p == "kill-nine" else "results.json")).read_text(encoding="utf-8"))
q, k, m, l = load("first-guess"), load("kill-nine"), load("wheres-my-money"), load("late-by-design")
out = {"quakes": q["points"], "kill": {"events": k["events"], "lost": k["runs"]["early"]["missing"], "twice": k["runs"]["late"]["repeated"], "exact": k["runs"]["exact"]["missing"] + k["runs"]["exact"]["repeated"]},
       "paydays": [w["payments"] for w in m["weekday"]], "slips": [[r, s] for _, r, s in l["slips"] if r and -1500 < s < 3700]}
(P / "website/data.json").write_text(json.dumps(out, separators=(",", ":")))
print({a: len(b) for a, b in out.items()}, out["kill"], out["paydays"])
