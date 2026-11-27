"""002 exporter against the synthetic repo: tables, provenance, rules, failures, determinism, --check.

Scenario ids refer to specs/002-site-data/spec.md; plan §8 maps them.
"""

from __future__ import annotations

import json
import os
import subprocess
import sys
from datetime import UTC, datetime
from pathlib import Path

import pytest

from site_data import GENERATOR_VERSION
from site_data.export import build, check, export
from site_data.files import ExportError
from sitedata_repo import B0_BOX, B0_MASK, GT, WEBSITE, Fixture

NOW = datetime(2026, 11, 27, 8, 0, tzinfo=UTC)
SCRIPT = WEBSITE / "scripts/export_site_data.py"


def run(fx: Fixture, **kw) -> dict:
    return export(fx.repo, fx.paths, now=NOW, **kw)


def metrics(node, path=""):
    """Every Metric object in the output, with its path."""
    if isinstance(node, dict):
        if {"value", "unit", "split", "n", "runs", "source"} <= node.keys():
            yield path, node
            return
        for k, v in node.items():
            yield from metrics(v, f"{path}.{k}" if path else k)
    elif isinstance(node, list):
        for i, v in enumerate(node):
            yield from metrics(v, f"{path}[{i}]")


# US1 AS1, FR-002 ---------------------------------------------------------------------------------------------------


def test_writes_valid_file_with_every_table(fx: Fixture) -> None:
    data = run(fx)
    on_disk = json.loads(fx.paths.out.read_text(encoding="utf-8"))
    assert on_disk == data
    assert list(data) == [
        "schema_version", "generated_at", "generator_version", "thesis_repo_commit", "headline", "tta",
        "benchmarks", "config_changes", "config_changes_rule", "variants", "classes", "object_size",
    ]  # fmt: skip
    assert data["schema_version"] == "1.1.0"
    assert data["generator_version"] == GENERATOR_VERSION
    assert not GENERATOR_VERSION.startswith("FIXTURE")
    assert data["thesis_repo_commit"] is None  # the synthetic repo isn't a git repo (FR-005)


# US2 ---------------------------------------------------------------------------------------------------------------


def test_b0_mean_sd_and_per_seed(fx: Fixture) -> None:
    h = run(fx)["headline"]
    box, mask = h["box"]["AP"], h["mask"]["AP"]
    assert (box["value"], box["sd"], box["n"]) == (0.62, 0.02, 3)
    assert (mask["value"], mask["sd"]) == (0.52, 0.017321)
    assert box["per_seed"] == B0_BOX and mask["per_seed"] == B0_MASK
    assert box["per_seed_runs"] == ["b0_s0", "b0_s1", "b0_s2"] == box["runs"]
    assert h["model"] == {"id": "b0", "name": "Final model", "config": "CONF_X", "params_m": 352.3}
    assert set(h["box"]) == {"AP", "AP50", "AP75", "AP_S", "AP_M", "AP_L"}


def test_every_metric_has_provenance(fx: Fixture) -> None:
    data = run(fx)
    found = list(metrics(data))
    assert len(found) == 20  # 12 headline + 4 TTA + 2 benchmarks + 2 for B0 in variants
    for path, m in found:
        src = m["source"]
        assert m["runs"] and m["split"] in ("test", "val") and m["n"] >= 1, path
        assert src["file"] and src["mtime"].endswith("Z") and src["locator"], path
        assert not Path(src["file"]).is_absolute(), path
    assert data["headline"]["box"]["AP"]["source"] == {
        "file": "b0_s0.pth.eval.json",
        "mtime": data["headline"]["box"]["AP"]["source"]["mtime"],
        "locator": "results.bbox.AP",
        "ground_truth": GT,
    }


# Tables ------------------------------------------------------------------------------------------------------------


def test_tta_is_flagged_and_averaged(fx: Fixture) -> None:
    t = run(fx)["tta"]
    assert t["box"]["AP"]["tta"] is True and t["box"]["AP"]["n"] == 3
    assert t["box"]["AP"]["value"] == 0.63
    assert t["mask"]["AP50"]["value"] == 0.79
    assert t["box"]["AP"]["source"]["ground_truth"] == GT


def test_tta_plain_must_match_sidecars(fx: Fixture) -> None:
    d = fx.json("tta.json")
    d["checkpoints"]["b0_s1.pth"]["plain"]["bbox"]["AP"] = 0.1
    fx.write("tta.json", d)
    with pytest.raises(ExportError, match="plain bbox AP"):
        run(fx)


def test_benchmarks_keep_units_and_quotes(fx: Fixture) -> None:
    ruod, uiis = run(fx)["benchmarks"]
    assert ruod["ours"]["unit"] == "fraction" and ruod["ours"]["value"] == 0.65
    assert ruod["best_published"]["unit"] == "percent" and ruod["best_published"]["value"] == 62.0
    assert ruod["best_published"]["source"]["locator"].startswith("line 4: ")
    assert ruod["ours_params_m"] == 352.3
    assert uiis["ours"]["n"] == 2 and uiis["ours"]["value"] == 0.475
    assert uiis["ours"]["source"]["ground_truth"] == "data/uiis/test.json"


@pytest.mark.parametrize(
    ("field", "value", "match"),
    [
        ("value_quote", "UDINO-X is 99.9", "not found verbatim"),
        ("value", 61.0, "doesn't contain the value"),
    ],
)
def test_published_quote_failures(fx: Fixture, field: str, value, match: str) -> None:
    import yaml

    pub = yaml.safe_load(fx.paths.published.read_text(encoding="utf-8"))
    pub["udino"][field] = value
    fx.paths.published.write_text(yaml.safe_dump(pub), encoding="utf-8")
    with pytest.raises(ExportError, match=match):
        run(fx)


def test_config_changes_rows_and_rule(fx: Fixture) -> None:
    data = run(fx)
    rows = {r["id"]: r for r in data["config_changes"]}
    assert list(rows) == ["base", "same", "up", "down", "dapft_row"]
    base = rows["base"]
    assert base["is_baseline"] and base["reading"] == "baseline" and base["delta_box_ap"] is None
    assert rows["same"]["reading"] == "no_detectable_difference"
    assert rows["same"]["delta_mask_ap"] == 0.0 and str(rows["same"]["delta_mask_ap"]) == "0.0"
    assert rows["same"]["evidence"] == ["F95"]
    assert rows["up"]["reading"] == "improved" and rows["up"]["delta_box_ap"] == 0.06
    assert rows["down"]["reading"] == "worse"
    assert rows["dapft_row"]["reading"] == "dropped"
    assert rows["dapft_row"]["evidence"] == ["F29", "F33", "F99", "F100"]
    assert rows["up"]["runs"] == ["UP", "BASE"] and rows["up"]["control"] == "BASE"
    assert all(r["split"] == "val" and r["delta_unit"] == "fraction" for r in rows.values())
    rule = data["config_changes_rule"]
    assert rule["mde"] == 0.03 and rule["source"]["locator"].startswith("line ")


def test_header_change_fails(fx: Fixture) -> None:
    text = (fx.repo / "RUNS.md").read_text(encoding="utf-8").replace("| verdict | finding |", "| verdict | id |", 1)
    fx.write("RUNS.md", text)
    with pytest.raises(ExportError, match="table header changed"):
        run(fx)


def test_missing_row_and_wrong_control_fail(fx: Fixture) -> None:
    fx.sources["config_changes"]["rows"].append({"section": 1, "label": "NOPE", "n": 1})
    fx.save_sources()
    with pytest.raises(ExportError, match="expected one row labelled 'NOPE'"):
        run(fx)
    fx.sources["config_changes"]["rows"][-1] = {"section": 2, "label": "OTHER_CONTROL", "n": 1}
    fx.save_sources()
    with pytest.raises(ExportError, match="control is 'NOT_BASE'"):
        run(fx)


def test_rule_and_thesis_verdict_must_agree(fx: Fixture) -> None:
    text = (fx.repo / "RUNS.md").read_text(encoding="utf-8")
    fx.write("RUNS.md", text.replace("| FAVOURED on both (n=1) |", "| no detectable difference |"))
    with pytest.raises(ExportError, match="the 0.03 rule reads 'improved'"):
        run(fx)


def test_mixed_row_needs_a_decision(fx: Fixture) -> None:
    text = (fx.repo / "RUNS.md").read_text(encoding="utf-8")
    fx.write("RUNS.md", text.replace("| -0.0400 / -0.0400 |", "| +0.0400 / -0.0400 |"))
    with pytest.raises(ExportError, match="needs a decision"):
        run(fx)


def test_variants_pending_and_trained(fx: Fixture) -> None:
    b0, seg = run(fx)["variants"]
    assert b0["status"] == "trained" and b0["checkpoint_id"] == "b0_s0"
    assert b0["test_box_ap"]["n"] == 3 and b0["test_box_ap"]["value"] == 0.62
    assert b0["test_miou"] is None
    assert seg["status"] == "pending"
    assert seg["test_box_ap"] is None and seg["test_mask_ap"] is None and seg["test_miou"] is None


def test_variant_without_a_head_has_no_metric(fx: Fixture) -> None:
    v = fx.variants()
    v["variants"][1]["checkpoint_id"] = "b0_s1"
    fx.save_variants(v)
    seg = run(fx)["variants"][1]
    assert seg["test_box_ap"] is None and seg["test_mask_ap"]["n"] == 1


def test_missing_what_changed_fails_naming_the_variant(fx: Fixture) -> None:
    v = fx.variants()
    del v["variants"][1]["what_changed"]
    del v["variants"][0]["component"]
    fx.save_variants(v)
    with pytest.raises(ExportError, match="b0: component, seg_only: what_changed"):
        run(fx)


def test_classes(fx: Fixture) -> None:
    classes = run(fx)["classes"]
    assert [(c["id"], c["name"], c["frequency_rank"], c["instances"]) for c in classes] == [
        (1, "fish", 2, 2),
        (2, "crab", 1, 3),
        (3, "shrimp", 3, 1),
    ]
    assert all(c["reviewed_fraction"] is None for c in classes)


def test_classes_file_must_match_variants_yaml(fx: Fixture) -> None:
    fx.sources["classes"]["names_from"] = "data/jodd/annotations/train_gt.json"
    fx.save_sources()
    with pytest.raises(ExportError, match="same file"):
        run(fx)


# US1 AS2 and edge cases: failures ----------------------------------------------------------------------------------


def test_missing_seed_fails_and_keeps_old_file(fx: Fixture) -> None:
    run(fx)
    before = fx.paths.out.read_bytes()
    (fx.repo / "b0_s2.pth.eval.json").unlink()
    with pytest.raises(ExportError, match=r"b0_s2\.pth\.eval\.json: file not found"):
        run(fx)
    assert fx.paths.out.read_bytes() == before
    assert sorted(p.name for p in fx.paths.out.parent.iterdir()) == ["site_data.json"]


def test_allow_partial_records_smaller_n(fx: Fixture) -> None:
    (fx.repo / "b0_s2.pth.eval.json").unlink()
    d = fx.json("tta.json")
    del d["checkpoints"]["b0_s2.pth"]
    fx.write("tta.json", d)
    fx.sources["tta"]["checkpoints"] = ["b0_s0.pth", "b0_s1.pth"]
    fx.save_sources()
    box = run(fx, allow_partial=True)["headline"]["box"]["AP"]
    assert box["n"] == 2 and box["runs"] == ["b0_s0", "b0_s1"]


def test_malformed_json_names_the_file(fx: Fixture) -> None:
    fx.write("b0_s1.pth.eval.json", "{not json")
    with pytest.raises(ExportError, match=r"b0_s1\.pth\.eval\.json: not valid JSON"):
        run(fx)


def test_seeds_on_different_gt_fail(fx: Fixture) -> None:
    d = fx.json("b0_s1.pth.eval.json")
    d["ann"] = "data/jodd/annotations/other.json"
    fx.write("b0_s1.pth.eval.json", d)
    with pytest.raises(ExportError, match="disagree on ann"):
        run(fx)


def test_skipped_tensors_fail(fx: Fixture) -> None:
    d = fx.json("b0_s0.pth.eval.json")
    d["skipped"] = 3
    fx.write("b0_s0.pth.eval.json", d)
    with pytest.raises(ExportError, match="skipped tensors 3"):
        run(fx)


def test_unknown_key_in_sources_fails(fx: Fixture) -> None:
    fx.sources["headlin"] = {}
    fx.save_sources()
    with pytest.raises(ExportError, match="expected shape"):
        run(fx)


def test_repo_must_be_the_thesis_repo(fx: Fixture, tmp_path: Path) -> None:
    with pytest.raises(ExportError, match="must point at the thesis repo"):
        export(tmp_path, fx.paths, now=NOW)


# US1 AS3: determinism ----------------------------------------------------------------------------------------------


def test_two_runs_equal_except_generated_at(fx: Fixture) -> None:
    a = build(fx.repo, fx.paths, now=NOW)
    b = build(fx.repo, fx.paths, now=datetime(2026, 12, 1, tzinfo=UTC))
    assert a.pop("generated_at") != b.pop("generated_at")
    assert json.dumps(a) == json.dumps(b)


def test_commit_from_git_when_readable(fx: Fixture) -> None:
    env = {**os.environ, "GIT_CONFIG_GLOBAL": "/dev/null", "GIT_CONFIG_SYSTEM": "/dev/null"}
    subprocess.run(["git", "init", "-q", str(fx.repo)], check=True, env=env)
    data = run(fx)
    assert data["thesis_repo_commit"] is None  # no commit yet: rev-parse fails, so null rather than an error


# FR-007: --check and the CLI ---------------------------------------------------------------------------------------


def cli(fx: Fixture, *args: str, repo: Path | None = None) -> subprocess.CompletedProcess:
    env = {k: v for k, v in os.environ.items() if k != "SEABEDNET_REPO"}
    if repo is not None:
        env["SEABEDNET_REPO"] = str(repo)
    paths = ["--out", str(fx.paths.out), "--sources", str(fx.paths.sources), "--published",
             str(fx.paths.published), "--variants", str(fx.paths.variants)]  # fmt: skip
    return subprocess.run(
        [sys.executable, str(SCRIPT), *paths, *args],
        capture_output=True,
        text=True,
        env=env,
        check=False,
    )


def test_cli_exports_from_env_then_checks(fx: Fixture) -> None:
    res = cli(fx, repo=fx.repo)
    assert res.returncode == 0, res.stderr
    assert "wrote" in res.stdout
    res = cli(fx, "--check")
    assert res.returncode == 0, res.stderr


def test_cli_error_exit_code_names_file(fx: Fixture) -> None:
    (fx.repo / "tta.json").unlink()
    res = cli(fx, repo=fx.repo)
    assert res.returncode == 1
    assert "tta.json: file not found" in res.stderr


def test_cli_without_repo_is_a_usage_error(fx: Fixture) -> None:
    assert cli(fx).returncode == 2


def test_check_refuses_fixture_and_invalid_data(fx: Fixture) -> None:
    fixture = WEBSITE / "frontend/tests/fixtures/site_data.fixture.json"
    fx.paths.out.parent.mkdir(parents=True)
    fx.paths.out.write_bytes(fixture.read_bytes())
    with pytest.raises(ExportError, match="fixture data"):
        check(fx.paths)
    data = json.loads(fixture.read_text(encoding="utf-8"))
    del data["headline"]
    fx.paths.out.write_text(json.dumps(data), encoding="utf-8")
    with pytest.raises(ExportError, match="headline"):
        check(fx.paths)


def test_package_writes_only_in_write_module() -> None:
    pkg = WEBSITE / "scripts/site_data"
    for f in pkg.rglob("*.py"):
        text = f.read_text(encoding="utf-8")
        if f.name == "write.py":
            continue
        for bad in ('"w"', "'w'", '"a"', "write_text", "write_bytes", ".unlink(", "os.replace"):
            assert bad not in text, f"{f.relative_to(WEBSITE)} contains {bad}"
