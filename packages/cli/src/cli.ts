#!/usr/bin/env node
import process from "node:process";
import { runCli } from "./program.js";

runCli(process.argv.slice(2)).then(
  (code) => {
    process.exitCode = code;
  },
  () => {
    process.stderr.write("PatchProof encountered an unexpected internal error.\n");
    process.exitCode = 5;
  },
);
