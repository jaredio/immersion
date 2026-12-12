import {spawnSync} from 'node:child_process';

export function runPython(args, options = {}) {
  const candidates = process.platform === 'win32'
    ? [['py', '-3'], ['python'], ['python3']]
    : [['python3'], ['python']];
  for (const [command, ...prefix] of candidates) {
    const check = spawnSync(command, [...prefix, '-c', 'import sys; sys.exit(sys.version_info < (3, 9))']);
    if (check.status !== 0) continue;
    const result = spawnSync(command, [...prefix, ...args], {encoding: 'utf8', ...options});
    if (result.error) throw result.error;
    if (result.status !== 0) throw Error(result.stderr || 'Python command failed');
    return result.stdout;
  }
  throw Error('Install Python 3.9 or newer and make it available on PATH.');
}
