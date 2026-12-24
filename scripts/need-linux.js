/* Runs before the unit tests (pretest:unit in package.json).  The helper they test is made for Linux: they start
   shell scripts as programs, check file permissions and read /proc.  Windows has none of that, in Git Bash either,
   as Node there is still Windows' own.  So on Windows it stops with what to do. */
'use strict';
if (process.platform === 'win32') {
  console.error('The unit tests do not run on Windows.  Run them in WSL, with Node.js installed there:\n' +
    '  clone the repository inside WSL, then npm install and npm test');
  process.exit(1);
}
