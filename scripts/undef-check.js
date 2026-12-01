/* Names used but never defined, in the TV app (app/js).  A function that went missing in a merge (alpha 248: Settings >
   Plex's sign-in and servers called functions lost in f15abd2a, and media-moviepage.js used tel() it never had) fails
   only when someone presses that button on a TV.  This reads every file with acorn, follows each function's and
   block's own names, and lists every name that isn't one of them, a top-level name of another file, a browser global
   (scripts/browser-globals.json, from Chromium) or one of the TV's own (KNOWN).  typeof X is a check, not a use.
     node scripts/undef-check.js            exit 1 and the list when anything is found */
'use strict';
const fs = require('fs'), path = require('path'), acorn = require('acorn');
const ROOT = path.join(__dirname, '..'), DIR = path.join(ROOT, 'app/js');
// The TV's own and the libraries loaded before the app's files (index.html).
const KNOWN = ['webOS', 'webOSSystem', 'PalmSystem', 'PalmServiceBridge', 'Hls', 'mpegts', 'dashjs', 'shaka', 'QRCode', 'jsQR', 'libass', 'SubtitlesOctopus', 'qrcode', 'module', 'require', 'exports', 'process', 'global'];
const files = fs.readdirSync(DIR).filter(f => f.endsWith('.js')).sort();
const asts = files.map(f => ({ f, ast: acorn.parse(fs.readFileSync(path.join(DIR, f), 'utf8'), { ecmaVersion: 2022, sourceType: 'script', locations: true, allowHashBang: true }) }));

// Every child node of n (any key holding a node or a list of them).
function kids(n) {
  const out = [];
  for (const k in n) {
    if (k === 'type' || k === 'loc' || k === 'start' || k === 'end') continue;
    const v = n[k];
    if (Array.isArray(v)) v.forEach(x => { if (x && typeof x.type === 'string') out.push([k, x]); });
    else if (v && typeof v.type === 'string') out.push([k, v]);
  }
  return out;
}
// The names a pattern (var x, {a, b: [c]}, ...rest, d = 1) declares.
function patternNames(p, out) {
  if (!p) return out;
  if (p.type === 'Identifier') out.push(p.name);
  else if (p.type === 'ObjectPattern') p.properties.forEach(x => patternNames(x.type === 'RestElement' ? x.argument : x.value, out));
  else if (p.type === 'ArrayPattern') p.elements.forEach(x => patternNames(x, out));
  else if (p.type === 'RestElement') patternNames(p.argument, out);
  else if (p.type === 'AssignmentPattern') patternNames(p.left, out);
  return out;
}
const FN = /^(FunctionDeclaration|FunctionExpression|ArrowFunctionExpression)$/;
/* First pass: a scope for the program, each function, block, for and catch, with the names each declares (var and
   function declarations go to the nearest function's). */
function declare(root) {
  const scopes = new Map();
  function scopeOf(node, parent, fn) { const s = { names: new Set(), parent, fn }; scopes.set(node, s); return s; }
  function nearestFn(s) { while (!s.fn) s = s.parent; return s; }
  function walk(n, s) {
    if (FN.test(n.type)) {
      if (n.type === 'FunctionDeclaration' && n.id) nearestFn(s).names.add(n.id.name);
      const fs_ = scopeOf(n, s, true);
      if (n.type === 'FunctionExpression' && n.id) fs_.names.add(n.id.name);
      n.params.forEach(p => patternNames(p, []).forEach(x => fs_.names.add(x)));
      if (n.body.type === 'BlockStatement') { scopes.set(n.body, fs_); n.body.body.forEach(c => walk(c, fs_)); } else walk(n.body, fs_);
      n.params.forEach(p => walk(p, fs_));
      return;
    }
    let here = s;
    if ((n.type === 'BlockStatement' || /^For(In|Of)?Statement$/.test(n.type) || n.type === 'SwitchStatement') && !scopes.has(n)) here = scopeOf(n, s, false);
    if (n.type === 'CatchClause') { here = scopeOf(n, s, false); patternNames(n.param, []).forEach(x => here.names.add(x)); }
    if (n.type === 'VariableDeclaration') {
      const into = n.kind === 'var' ? nearestFn(here) : here;
      n.declarations.forEach(d => patternNames(d.id, []).forEach(x => into.names.add(x)));
    }
    if (n.type === 'ClassDeclaration' && n.id) here.names.add(n.id.name);
    kids(n).forEach(([, c]) => walk(c, here));
  }
  const top = scopeOf(root, null, true);
  root.body.forEach(c => walk(c, top));
  return { scopes, top };
}
// Second pass: every name read or written, with the scope it's in.
function uses(root, scopes, cb) {
  function walk(n, s, parent, key) {
    if (scopes.has(n)) s = scopes.get(n);
    if (n.type === 'Identifier') {
      if (parent) {
        if ((parent.type === 'MemberExpression' && key === 'property' && !parent.computed) || (parent.type === 'Property' && key === 'key' && !parent.computed) ||
          (parent.type === 'MethodDefinition' && key === 'key' && !parent.computed) || (parent.type === 'PropertyDefinition' && key === 'key' && !parent.computed) ||
          /^(LabeledStatement|BreakStatement|ContinueStatement)$/.test(parent.type) || parent.type === 'MetaProperty' ||
          (parent.type === 'UnaryExpression' && parent.operator === 'typeof')) return;
      }
      cb(n, s);
      return;
    }
    if (n.type === 'Property' && n.shorthand) { walk(n.value, s, n, 'value'); return; }
    kids(n).forEach(([k, c]) => walk(c, s, n, k));
  }
  walk(root, scopes.get(root), null, '');
}

const globals = new Set(KNOWN.concat(JSON.parse(fs.readFileSync(path.join(__dirname, 'browser-globals.json'), 'utf8'))));
const parsed = asts.map(({ f, ast }) => ({ f, ast, d: declare(ast) }));
// Every file's top-level names are globals for the others (the app's files share the page), and window.X = ... too.
parsed.forEach(({ d, ast }) => {
  d.top.names.forEach(x => globals.add(x));
  (function find(n) { if (n.type === 'AssignmentExpression' && n.left.type === 'MemberExpression' && !n.left.computed && n.left.object.type === 'Identifier' && /^(window|self|globalThis)$/.test(n.left.object.name)) globals.add(n.left.property.name); kids(n).forEach(([, c]) => find(c)); })(ast);
});
const found = [];
parsed.forEach(({ f, ast, d }) => {
  uses(ast, d.scopes, (id, s) => {
    for (let x = s; x; x = x.parent) if (x.names.has(id.name)) return;
    if (globals.has(id.name) || id.name === 'arguments' || id.name === 'undefined') return;
    found.push('app/js/' + f + ':' + id.loc.start.line + '  ' + id.name);
  });
});
if (found.length) { console.log('Names used but never defined (a lost function or a typo):\n  ' + found.join('\n  ')); process.exit(1); }
