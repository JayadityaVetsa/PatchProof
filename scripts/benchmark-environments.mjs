// These commands are reviewed source, never accepted from a community manifest.
const compliance = `import pytest, sys
def invoke(fn, args):
    def case():
        fn(*args)
    return case

class Compliance:
    @pytest.hookimpl(tryfirst=True)
    def pytest_pycollect_makeitem(self, collector, name, obj):
        if name == 'test_compliance' and obj.__module__ == 'tests.test_compliance':
            items = [pytest.Function.from_parent(collector, name='test_compliance[%d]' % i,
                     callobj=invoke(fn, args)) for i, (fn, *args) in enumerate(obj())]
            if not items:
                raise RuntimeError('No compliance cases found')
            self.count = len(items)
            return items

plugin = Compliance()
result = pytest.main(['-q'], plugins=[plugin])
print('Generated compliance tests:', getattr(plugin, 'count', 0))
sys.exit(result if getattr(plugin, 'count', 0) else 2)`;

export function executionFor(item) {
  const options = {
    setup: item.setup,
    targetedTest: item.targetedTest,
    suite: item.suite,
    timeoutSeconds: item.timeoutSeconds,
    suiteTimeoutSeconds: item.timeoutSeconds,
  };
  switch (item.id) {
    case "filelock-5249496":
    case "cattrs-354a141":
      options.suiteTimeoutSeconds = 720;
      break;
    case "jmespath-py-4a521f8":
      options.suite = ["python", "-c", compliance];
      break;
    case "referencing-1357a73":
    case "babel-fcead2c": {
      const extra = item.id.startsWith("babel-")
        ? "subprocess.check_call([sys.executable,'scripts/download_import_cldr.py'])"
        : `suite = 'c49444cf8d68735e8ca4dca4f6b0bfe0848a9ce9'
if subprocess.check_output(['git','rev-parse','HEAD:suite'],text=True).strip()!=suite:
    raise RuntimeError('Unexpected referencing suite revision')
subprocess.check_call(['git','clone','--no-checkout','https://github.com/python-jsonschema/referencing-suite.git','suite'])
subprocess.check_call(['git','-C','suite','checkout','--detach',suite])`;
      options.setup = [
        "python",
        "-c",
        "import subprocess,sys\nsubprocess.check_call([sys.executable,*sys.argv[1:]])\n" + extra,
        ...item.setup.slice(1),
      ];
      options.timeoutSeconds = 480;
      break;
    }
  }
  return options;
}
