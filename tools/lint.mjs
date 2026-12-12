// Use the parser included with the pinned Playwright test runner.
import {readFile, readdir} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {dirname, join} from 'node:path';

const require = createRequire(import.meta.url);
const playwright = dirname(require.resolve('playwright/package.json'));
const {babelParse, traverse} = require(join(playwright, 'lib/transform/babelBundle.js'));
let errors = 0, checked = 0;

for (const directory of ['extension', 'tools', 'tests']) {
  for (const name of await readdir(directory)) {
    if (!/\.m?js$/.test(name)) continue;
    const file = join(directory, name);
    const source = await readFile(file, 'utf8');
    const ast = babelParse(source, file, true);
    checked++;
    function report(node, message) {
      console.error(`${file}:${node.loc.start.line} ${message}`);
      errors++;
    }
    traverse(ast, {
      Scopable(path) {
        if (path.scope.path !== path) return;
        for (const [key, binding] of Object.entries(path.scope.bindings)) {
          if (binding.referenced || binding.kind === 'param' || key.startsWith('_')) continue;
          // Logical assignments read the previous value before deciding to write.
          if (binding.constantViolations.some(write =>
            write.isAssignmentExpression() && write.node.operator !== '=')) continue;
          const pattern = binding.path.node.id;
          if (pattern?.type === 'ObjectPattern' && pattern.properties.at(-1)?.type === 'RestElement') continue;
          if (binding.path.isCatchClause()) continue;
          report(binding.identifier, 'Unused binding ' + key);
        }
      },
      BlockStatement(path) {
        let ended = false;
        for (const statement of path.node.body) {
          if (statement.type === 'FunctionDeclaration' || statement.type === 'EmptyStatement') continue;
          if (ended) report(statement, 'Unreachable statement');
          ended = ['ReturnStatement', 'ThrowStatement', 'ContinueStatement', 'BreakStatement'].includes(statement.type);
        }
      }
    });
  }
}
console.log(`Checked ${checked} JavaScript files, ${errors} findings.`);
if (errors) process.exitCode = 1;
