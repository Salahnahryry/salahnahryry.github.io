import json, shutil, subprocess
import numpy as np, pytest
import config as c, model

H = model.P["horizon_h"]


def hang(t=28.0, rh=60.0, wind=2.0, sun=300.0, rain=0.0, setup="line", load="tshirt"):
    return model.every_start(*[np.full(H, float(v)) for v in (t, rh, wind, sun, rain)], setup, load)[0]


@pytest.mark.parametrize("better, worse", [
    (dict(sun=600), dict(sun=100)), (dict(wind=5), dict(wind=1)), (dict(rh=40), dict(rh=75)),
    (dict(t=35), dict(t=18)), (dict(load="tshirt"), dict(load="jeans")),
    (dict(setup="line"), dict(setup="indoors"))])
def test_moves_the_way_laundry_does(better, worse):
    assert hang(**better) < hang(**worse)


def test_saturated_air_never_dries_cotton():
    assert np.isnan(hang(rh=95, sun=0))


def test_rain_hurts_the_line_but_not_the_balcony():
    assert np.isnan(hang(rain=5)) or hang(rain=5) > hang()
    assert hang(rain=5, setup="balcony") == hang(setup="balcony")


def test_never_evaporates_more_energy_than_arrives():
    """Constant-phase rate times latent heat equals the Penman flux, so no free drying at zero sun and VPD."""
    rate, _, _ = model.hourly_terms(*[np.array([v]) for v in (25.0, 100.0, 3.0, 0.0, 0.0)])
    assert rate[0] == pytest.approx(0)


@pytest.mark.skipif(not shutil.which("node"), reason="needs node")
def test_browser_and_pipeline_agree(tmp_path):
    rng = np.random.default_rng(1)
    n = 300
    w = dict(t=rng.uniform(5, 42, (n, H)), rh=rng.uniform(25, 100, (n, H)), wind=rng.uniform(0, 9, (n, H)),
             sun=rng.uniform(0, 900, (n, H)), rain=rng.choice([0, 0, 0, .3, 4], (n, H)))
    cases = [[{k: w[k][i, h] for k in w} for h in range(H)] for i in range(n)]
    (tmp_path / "cases.json").write_text(json.dumps(cases, default=float))
    script = tmp_path / "run.mjs"
    script.write_text(f"""import fs from 'fs'; import {{dry}} from '{(c.SITE / 'sukhega/model.js').as_uri()}';
const p=JSON.parse(fs.readFileSync(process.argv[2])),cs=JSON.parse(fs.readFileSync(process.argv[3])),o={{}};
for(const s in p.setups)for(const l in p.loads)o[s+'/'+l]=cs.map(x=>dry(x,p,s,l).hours);console.log(JSON.stringify(o));""")
    (tmp_path / "package.json").write_text('{"type":"module"}')
    shutil.copy(c.SITE / "sukhega/model.js", tmp_path / "model.mjs")
    script.write_text(script.read_text().replace((c.SITE / 'sukhega/model.js').as_uri(), "./model.mjs"))
    r = subprocess.run(["node", script, c.SITE / "sukhega/data/params.json", tmp_path / "cases.json"],
                       capture_output=True, text=True, check=True)
    for key, js in json.loads(r.stdout).items():
        setup, load = key.split("/")
        py = model.drying_hours(*model.hourly_terms(w["t"], w["rh"], w["wind"], w["sun"], w["rain"], setup, load), load)
        np.testing.assert_allclose(np.array(js, float), py, atol=1e-9, err_msg=key)
