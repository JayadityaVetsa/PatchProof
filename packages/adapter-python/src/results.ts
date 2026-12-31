import type {
  DiscoveredTest,
  NormalizedOutcome,
  RawProcessResult,
  PytestCaseSummary,
  WorktreeContext,
} from "@patchproof/adapter-api";

// Register a small in-memory pytest plugin. Text summaries cannot distinguish
// assertions in the test call from errors in fixtures or collection.
export const probe = [
  "import json, pytest, sys",
  String.raw`import ast, os
controls = json.loads(os.environ.pop('PATCHPROOF_CONTROLS', '') or '{}')
suite = len(sys.argv) > 1 and sys.argv[1] == '--patchproof-suite'
if suite:
    sys.argv.pop(1)
verified = []

def matches(frame, cls, schema, instance):
    local = frame.f_locals
    obj = local.get('self')
    return (frame.f_code is cls.iter_errors.__code__ and type(obj) is cls
            and repr(obj.schema) == repr(schema) and 'instance' in local
            and repr(local['instance']) == repr(instance)
            and local.get('_schema') is obj.schema)

def check_replay(item, call, rule, yields, origins):
    exc = call.excinfo
    frames = []
    if exc is not None:
        tb = exc.value.__traceback__
        while tb:
            frames.append(tb.tb_frame)
            last = tb
            tb = tb.tb_next
        if 'source' in rule:
            path = os.path.relpath(last.tb_frame.f_code.co_filename, item.config.invocation_params.dir)
            if path.replace(os.sep, '/') + ':' + str(last.tb_lineno) != rule['source']:
                return False
    r = rule.get('jsonschemaReplay')
    if not r:
        return True
    from jsonschema import validators, exceptions
    cls = getattr(validators, r['validator'])
    schema, instance, valid = [ast.literal_eval(r[k]) for k in ('schema','instance','validInstance')]
    cls.check_schema(schema)
    if list(cls(schema).iter_errors(valid)):
        return False
    def expected(err):
        return (isinstance(err, exceptions.ValidationError) and err.validator == r['keyword']
                and ('expectedMessage' not in r or err.message == r['expectedMessage']))
    def origin(frame):
        return (frame.f_globals.get('__name__') == 'jsonschema._utils'
                and frame.f_code.co_name == 'extras_msg')
    try:
        errors = list(cls(schema).iter_errors(instance))
    except TypeError as error:
        tb = error.__traceback__
        while tb.tb_next:
            tb = tb.tb_next
        return (exc is not None and exc.type is TypeError and str(error) == str(exc.value)
                and origin(tb.tb_frame) and origin(frames[-1])
                and any(f is frames[-1] for f in origins))
    return (exc is None and len(errors) == 1 and expected(errors[0])
            and len(yields) == 1 and expected(yields[0]))

def missing_exception(exc):
    # A pytest.fail() with the same text must never count as a failed assertion.
    if exc.type is not pytest.fail.Exception:
        return False
    tb = exc.value.__traceback__
    while tb:
        frame = tb.tb_frame
        if frame.f_globals.get('__name__') == '_pytest.raises' and frame.f_code.co_name == '__exit__':
            ctx = frame.f_locals.get('self')
            return (type(ctx) is getattr(pytest, 'RaisesExc', None)
                    and frame.f_code is type(ctx).__exit__.__code__
                    and frame.f_locals.get('exc_type', False) is None
                    and str(exc.value).startswith('DID NOT RAISE'))
        tb = tb.tb_next
    return False

class Controls:
    @pytest.hookimpl(hookwrapper=True)
    def pytest_runtest_call(self, item):
        self.yields = []
        self.origins = []
        r = controls.get(item.nodeid, {}).get('jsonschemaReplay')
        if not r or sys.getprofile() is not None:
            yield
            return
        try:
            from jsonschema import validators
            cls = getattr(validators, r['validator'])
            schema, instance = [ast.literal_eval(r[k]) for k in ('schema','instance')]
            def observe(frame, event, value):
                # unittest.assertRaises clears locals before pytest sees an unexpected error.
                # Bind the live validator input to this particular failing frame.
                if event == 'call' and frame.f_code.co_name == 'extras_msg':
                    parent = frame.f_back
                    while parent:
                        if matches(parent, cls, schema, instance):
                            self.origins.append(frame)
                            break
                        parent = parent.f_back
                if (event == 'return' and value is not None and frame.f_code is cls.iter_errors.__code__
                        and matches(frame, cls, schema, instance)):
                    self.yields.append(value)
        except Exception:
            yield
            return
        try:
            sys.setprofile(observe)
            yield
        finally:
            sys.setprofile(None)

    def pytest_runtest_makereport(self, item, call):
        rule = controls.get(item.nodeid)
        if rule and call.when == 'call':
            try:
                if check_replay(item, call, rule, self.yields, self.origins):
                    verified.append([item.nodeid, 'base' if call.excinfo else 'head'])
            except Exception:
                pass  # Missing evidence must never upgrade the result.
`,
  "calls = []",
  "errors = []",
  "class Evidence:",
  "    def pytest_runtest_makereport(self, item, call):",
  "        if call.when == 'call':",
  "            if call.excinfo is None: calls.append([item.nodeid, 'pass'])",
  "            elif call.excinfo.errisinstance(AssertionError) or missing_exception(call.excinfo): calls.append([item.nodeid, 'assertion'])",
  "            elif call.excinfo.errisinstance(Exception) and not call.excinfo.errisinstance((ImportError, OSError, MemoryError, RecursionError, SyntaxError)):",
  "                cls = call.excinfo.type",
  "                kind = ('' if cls.__module__ == 'builtins' else cls.__module__ + '.') + cls.__qualname__",
  "                try: message = str(call.excinfo.value)",
  "                except Exception: message = ''",
  "                if 0 < len(message) <= 512: calls.append([item.nodeid, 'exception', kind, message])",
  "                else: calls.append([item.nodeid, 'other'])",
  "            else: calls.append([item.nodeid, 'other'])",
  "    def pytest_runtest_logreport(self, report):",
  "        if report.when != 'call' and report.failed: errors.append(report.nodeid)",
  "        if report.when == 'call' and (not suite or report.nodeid in controls) and (report.skipped or hasattr(report, 'wasxfail')): errors.append(report.nodeid)",
  "        if suite and report.when == 'call' and report.skipped and report.nodeid not in controls:",
  "            if calls and calls[-1][0] == report.nodeid: calls.pop()",
  "        if suite and report.failed and report.nodeid not in controls: errors.append(report.nodeid)",
  "    def pytest_collectreport(self, report):",
  "        if report.failed: errors.append(report.nodeid)",
  "code = pytest.main(sys.argv[1:], plugins=[Evidence()] + ([Controls()] if controls else []))",
  "print('\\nPATCHPROOF_PYTEST ' + json.dumps({'calls': calls, 'errors': errors, 'verified': verified}))",
  "sys.exit(code)",
].join("\n");

type Call = [string, string, string?, string?];
function record(
  output: string,
): { calls: Call[]; errors: string[]; verified?: [string, string][] } | undefined {
  const rows = output.split(/\r?\n/).filter((line) => line.startsWith("PATCHPROOF_PYTEST "));
  if (rows.length > 1) throw new Error("More than one pytest report");
  if (rows.length) return JSON.parse(rows[0]!.slice("PATCHPROOF_PYTEST ".length));
}
export function pytestNames(output: string): string[] | undefined {
  return record(output)
    ?.calls.map(([id]) => id)
    .sort();
}
export function pytestExceptions(output: string) {
  return record(output)?.calls.filter(([, status]) => status === "exception") ?? [];
}
export function verifiedReplays(
  result: Pick<RawProcessResult, "stdout" | "stderr">,
  ids: string[],
  side: "base" | "head",
) {
  const rows = record(result.stdout + "\n" + result.stderr)?.verified;
  return (
    Array.isArray(rows) &&
    rows.length === ids.length &&
    ids.every((id) =>
      rows.some(
        (row) => Array.isArray(row) && row.length === 2 && row[0] === id && row[1] === side,
      ),
    )
  );
}
// Diagnostic only: never feed this summary back into the verdict classifier.
export function pytestCaseSummary(
  result: RawProcessResult,
  test: DiscoveredTest,
): PytestCaseSummary | undefined {
  if (
    test.granularity !== "case" ||
    result.interrupted ||
    result.timedOut ||
    result.signal ||
    result.truncated ||
    ![0, 1].includes(result.exitCode ?? -1)
  )
    return undefined;
  try {
    const report = record(result.stdout + "\n" + result.stderr);
    if (
      !report ||
      !Array.isArray(report.calls) ||
      !report.calls.length ||
      !Array.isArray(report.errors) ||
      report.errors.length
    )
      return undefined;
    const ids = new Set<string>();
    const outcomes: PytestCaseSummary["outcomes"][number][] = [];
    let failed = false;
    for (const call of report.calls) {
      if (!Array.isArray(call)) return undefined;
      const [id, status, type, message] = call;
      // Only a native parametrized function's call evidence is summarized.
      if (
        typeof id !== "string" ||
        !id.startsWith(test.id + "[") ||
        !id.endsWith("]") ||
        ids.has(id)
      )
        return undefined;
      if (status === "exception") {
        if (
          call.length !== 4 ||
          typeof type !== "string" ||
          !type ||
          typeof message !== "string" ||
          !message
        )
          return undefined;
      } else if (
        call.length !== 2 ||
        (status !== "pass" && status !== "assertion" && status !== "other")
      ) {
        return undefined;
      }
      ids.add(id);
      failed ||= status !== "pass";
      if (outcomes.length < 20) outcomes.push(status);
    }
    if (result.exitCode !== (failed ? 1 : 0)) return undefined;
    return { total: ids.size, outcomes };
  } catch {
    return undefined;
  }
}

export function pythonOutcome(
  result: RawProcessResult,
  phase: "test" | "suite",
  test?: DiscoveredTest,
  context?: WorktreeContext,
): NormalizedOutcome {
  if (result.interrupted) return "interrupted";
  if (result.timedOut) return "timeout";
  const invalid = "infrastructure_failure";
  if (result.signal || result.truncated) return invalid;
  const text = result.stdout + "\n" + result.stderr;
  try {
    const report = record(text);
    const rules = phase === "suite" ? context?.configuration.expectedSuiteFailures : undefined;
    if (rules && !report) return invalid;
    if (report) {
      if (
        !Array.isArray(report.errors) ||
        report.errors.length ||
        !Array.isArray(report.calls) ||
        !report.calls.length
      )
        return invalid;
      const ids = new Set<string>();
      for (const call of report.calls) {
        const [id, status, type, message] = call;
        if (!Array.isArray(call) || typeof id !== "string" || ids.has(id)) return invalid;
        if (status === "exception") {
          if (
            (!rules &&
              (phase !== "test" ||
                test?.granularity !== "case" ||
                context?.configuration.targetedTest)) ||
            call.length !== 4 ||
            typeof type !== "string" ||
            !type ||
            typeof message !== "string" ||
            !message
          )
            return invalid;
        } else if (!["pass", "assertion"].includes(status) || call.length !== 2) return invalid;
        ids.add(id);
        if (
          test &&
          (test.granularity === "file"
            ? !id.startsWith(test.id + "::")
            : id !== test.id && !id.startsWith(test.id + "["))
        )
          return invalid;
      }
      if (rules && context) {
        const wanted = Object.keys(rules);
        if (
          !wanted.length ||
          !verifiedReplays(result, wanted, context.role) ||
          !wanted.every((id) => ids.has(id))
        )
          return invalid;
        const base = context.role === "base";
        if (result.exitCode !== (base ? 1 : 0)) return invalid;
        for (const [id, status, type, message] of report.calls) {
          const rule = Object.hasOwn(rules, id) ? rules[id] : undefined;
          if (base && rule) {
            if (status !== "exception" || type !== rule.type || message !== rule.message)
              return invalid;
          } else if (status !== "pass") return invalid;
        }
        return base ? "test_exception" : "pass";
      }
      const failed = report.calls.some(([, status]) => status === "assertion");
      if (report.calls.some(([, status]) => status === "exception")) {
        return !failed && result.exitCode === 1 ? "test_exception" : invalid;
      }
      return failed
        ? result.exitCode === 1
          ? "assertion_failure"
          : invalid
        : result.exitCode === 0
          ? "pass"
          : invalid;
    }
  } catch {
    return invalid;
  }
  const custom =
    phase === "test" ? context?.configuration.targetedTest : context?.configuration.suite;
  if (phase === "test" && context && !custom) return invalid;
  if (/no tests ran|\b[1-9]\d* errors?\b/i.test(text)) return invalid;
  if (
    /\b[1-9]\d* (?:skipped|xfailed)\b/i.test(text) &&
    (phase === "test" || !/\b[1-9]\d* (?:passed|failed)\b/.test(text))
  )
    return invalid;
  // A single assertion must not disguise unrelated errors elsewhere in a text suite.
  if (
    phase === "suite" &&
    result.exitCode === 1 &&
    /^E\s+(?!AssertionError:)[\w.]+(?:Error|Exception|FailedHealthCheck):/m.test(text)
  )
    return invalid;
  if (result.exitCode === 0) return "pass";
  return result.exitCode === 1 && /^(?:E\s+)?AssertionError(?::|$)|^E\s+assert\s/m.test(text)
    ? "assertion_failure"
    : invalid;
}
