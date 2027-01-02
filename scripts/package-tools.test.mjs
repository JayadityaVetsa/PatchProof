import assert from "node:assert/strict";
import test from "node:test";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { runBundledNodeScript, temporaryDirectory } from "./package-tools.mjs";

test("bundled script failures retain the error and stack within the output limit", async () => {
  await temporaryDirectory("PatchProof long startup error ", async (directory) => {
    const script = join(directory, "fail.mjs");
    const line = "x".repeat(1000);
    await writeFile(
      script,
      `for (let i = 0; i < 100; i++) console.error(${JSON.stringify(line)});\nthrow new Error("startup fixture failed");\n`,
      "utf8",
    );

    await assert.rejects(runBundledNodeScript(script), (error) => {
      assert.match(error.message, /Bundled Action script failed \(exit 1\)/);
      assert.match(error.message, /startup fixture failed/);
      assert.match(error.message, /at file:/);
      const details = error.message.slice(error.message.indexOf(":\n") + 2);
      assert.ok(details.length <= 8192);
      assert.match(details, /\[truncated \d+ chars\]/);
      return true;
    });
  });
});
