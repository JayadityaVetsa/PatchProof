import { URL } from "node:url";
import { probe } from "../packages/adapter-python/dist/results.js";
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { resolve, join } from "node:path";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import assert from "node:assert/strict";

const rules = JSON.parse(
  readFileSync(new URL("../benchmarks/controlled-replays.json", import.meta.url)),
)["jsonschema-8cff13d"];
const dir = mkdtempSync(join(tmpdir(), "pp-controls-"));
try {
  const controls = {},
    source = ["from jsonschema import validators"];
  function add(name, rule, body) {
    controls["test_replay.py::test_" + name] = rule;
    source.push("def test_" + name + "():", "    " + body);
  }
  for (const [i, { jsonschemaReplay: r }] of Object.values(rules).entries()) {
    const body =
      "assert [e.validator for e in validators." +
      r.validator +
      "(" +
      r.schema +
      ").iter_errors(" +
      r.instance +
      ")] == ['" +
      r.keyword +
      "']";
    add("known" + i, { jsonschemaReplay: r }, body);
    add("bad_control" + i, { jsonschemaReplay: { ...r, validInstance: r.instance } }, body);
    add("unrelated" + i, { jsonschemaReplay: r }, "sorted(['bar', 37])");
    add(
      "wrong_input" + i,
      { jsonschemaReplay: { ...r, instance: r.instance.replace("37", "38") } },
      body,
    );
    add("wrong_schema" + i, { jsonschemaReplay: { ...r, schema: "{}" } }, body);
    add(
      "wrong_validator" + i,
      {
        jsonschemaReplay: { ...r, validator: i === 0 ? "Draft202012Validator" : "Draft7Validator" },
      },
      body,
    );
    add("wrong_keyword" + i, { jsonschemaReplay: { ...r, keyword: "type" } }, body);
    add("no_validation" + i, { jsonschemaReplay: r }, "pass");
    add("wrong_source" + i, { jsonschemaReplay: r, source: "wrong.py:42" }, body);
  }
  writeFileSync(join(dir, "test_replay.py"), source.join("\n"));
  const results = [];
  for (const path of process.argv.slice(2)) {
    const p = spawnSync(
      process.env.PATCHPROOF_PYTHON || "python",
      ["-c", probe, "-q", "--tb=short", "test_replay.py"],
      {
        cwd: dir,
        encoding: "utf8",
        env: {
          ...process.env,
          PYTHONPATH: resolve(path),
          PYTHONHASHSEED: "0",
          PYTEST_DISABLE_PLUGIN_AUTOLOAD: "1",
          PATCHPROOF_CONTROLS: JSON.stringify(controls),
        },
      },
    );
    assert.equal(p.status, 1, p.stderr || String(p.error));
    const report = JSON.parse(p.stdout.split("PATCHPROOF_PYTEST ")[1]);
    assert.deepEqual(report.errors, []);
    assert.equal(report.calls.length, Object.keys(controls).length);
    results.push(report);
  }
  assert.equal(results.length, 2, "Supply directories containing jsonschema 4.19.1 and 4.19.2");
  const [base, head] = results;
  const ids = (r, side) => r.verified.filter((row) => row[1] === side).map((row) => row[0]);
  assert.deepEqual(
    ids(base, "base").filter((id) => ids(head, "head").includes(id)),
    Object.keys(controls).filter((id) => id.includes("known")),
  );
  for (const [i, rule] of Object.values(rules).entries()) {
    const call = base.calls.find(([id]) => id.endsWith("known" + i));
    assert.deepEqual(call.slice(1), ["exception", rule.type, rule.message]);
  }
  console.log("Four positive replays and 32 negative pairs passed.");
} finally {
  rmSync(dir, { recursive: true, force: true });
}
