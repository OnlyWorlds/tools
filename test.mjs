#!/usr/bin/env node
// The README's example row is check.mjs's fixture: it must pass, and each mutant below must fail
// alone, naming what it broke. So the documented shape and the check cannot drift apart.
//
//   node test.mjs

import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const readme = readFileSync(join(here, 'README.md'), 'utf8');
const block = readme.replace(/\r\n/g, '\n').match(/```jsonc\n([\s\S]*?)```/);
if (!block) { console.log('FAIL: no jsonc example in README.md'); process.exit(1); }
const example = JSON.parse(block[1].replace(/\s+\/\/[^\n]*/g, ''));
if (example.tools.length !== 1) { console.log('FAIL: the README example holds one row'); process.exit(1); }

const dir = mkdtempSync(join(tmpdir(), 'ow-tools-'));
const run = (doc) => {
  const f = join(dir, 'tools.json');
  writeFileSync(f, JSON.stringify(doc));
  try { return { code: 0, out: execFileSync('node', [join(here, 'check.mjs'), f], { encoding: 'utf8' }) }; }
  catch (e) { return { code: e.status, out: String(e.stdout) }; }
};
const row = () => structuredClone(example.tools[0]);
const doc = (...rows) => ({ format: 1, tools: rows });

// [name, document, a word the failure must say]
const MUTANTS = [
  ['unknown row key', (() => { const r = row(); r.stars = 5; return doc(r); })(), 'unknown key `stars`'],
  ['missing key', (() => { const r = row(); delete r.paid; return doc(r); })(), '`paid` missing'],
  ['unknown file key', { ...doc(row()), extra: 1 }, 'unknown key `extra`'],
  ['http url', (() => { const r = row(); r.url = 'http://x.example'; return doc(r); })(), '`url` must be an https URL'],
  ['bad id', (() => { const r = row(); r.id = 'My Tool'; return doc(r); })(), '`id` must be'],
  ['bad door', (() => { const r = row(); r.doors = ['api', 'ftp']; return doc(r); })(), '`doors`'],
  ['bad prefix', (() => { const r = row(); r.prefix = 'mytool_'; return doc(r); })(), '`prefix`'],
  ['duplicate id', (() => { const a = row(), b = row(); b.url = 'https://other.example'; b.client = 'other'; return doc(a, b); })(), '`id` mytool is also row 0'],
  ['duplicate client', (() => { const a = row(), b = row(); b.id = 'other'; b.url = 'https://other.example'; return doc(a, b); })(), '`client` mytool is also row 0'],
  ['no source, no note', (() => { const r = row(); r.source = null; return doc(r); })(), 'source_note'],
  ['listed with a failed line', (() => { const r = row(); r.checks.host.result = 'fail'; return doc(r); })(), 'checks.host fail'],
  ['listed with a line unanswered', (() => { const r = row(); delete r.checks.free_core; return doc(r); })(), 'checks.free_core unanswered'],
  ['an inside line read from outside', (() => { const r = row(); r.checks.keys_stay.how = 'read'; return doc(r); })(), 'cannot be read from outside'],
  ['a listed inside line claimed', (() => { const r = row(); r.checks.what_leaves.how = 'claimed'; return doc(r); })(), "a listed tool's code is read"],
  ['read in source with no public source', (() => { const r = row(); r.source = null; r.source_note = 'Private.'; return doc(r); })(), 'but `source` is null'],
  ['read in private source with a public source', (() => { const r = row(); r.checks.keys_stay.how = 'read in private source'; return doc(r); })(), 'but `source` is public'],
  ['a line read after its listing', (() => { const r = row(); r.checks.host.on = '2026-10-21'; r.listed_on = '2026-10-20'; return doc(r); })(), 'after its listing'],
  ['a future date', (() => { const r = row(); r.listed_on = '2999-01-01'; return doc(r); })(), 'not in the future'],
  ['listed with no first day', (() => { const r = row(); r.first_listed_on = null; return doc(r); })(), 'the day it joined the list'],
  ['a first day after the newest read', (() => { const r = row(); r.first_listed_on = '2026-10-21'; return doc(r); })(), 'is after `listed_on`'],
  ['built with a first day', (() => { const r = row(); r.rung = 'built'; r.listed_on = null; r.listed_by = null; return doc(r); })(), 'a built row carries no listed'],
  ['listed without the word', (() => { const r = row(); r.listed_by = null; return doc(r); })(), '`listed_by`'],
  ['built with a listing date', (() => { const r = row(); r.rung = 'built'; return doc(r); })(), 'a built row carries no listed'],
  ['delisted without why', (() => { const r = row(); r.rung = 'delisted'; r.delisted_on = r.listed_on; return doc(r); })(), '`delisted_why`'],
  ['unknown check line', (() => { const r = row(); r.checks.vibes = { result: 'pass', how: 'read', on: '2026-10-20' }; return doc(r); })(), 'unknown line `vibes`'],
  ['format 2', { format: 2, tools: [row()] }, '`format` must be 1'],
  ['open: unknown key', (() => { const r = row(); r.open.label = 'x'; return doc(r); })(), 'open: unknown key `label`'],
  ['open: needs missing', (() => { const r = row(); delete r.open.needs; return doc(r); })(), 'open: `needs` missing'],
  ['open: empty', (() => { const r = row(); r.open.world = null; r.open.element = null; return doc(r); })(), 'an empty open is `open: null`'],
  ['open: bad needs', (() => { const r = row(); r.open.needs = 'login'; return doc(r); })(), '`needs` must be'],
  ['open: world without {world}', (() => { const r = row(); r.open.world = 'https://mytool.example/#/w/'; return doc(r); })(), 'open.world: must hold {world}'],
  ['open: element without {id}', (() => { const r = row(); r.open.element = 'https://mytool.example/#/w/{world}'; return doc(r); })(), 'open.element: must hold {id}'],
  ['open: a slug placeholder', (() => { const r = row(); r.open.world = 'https://mytool.example/#/w/{slug}/{world}'; return doc(r); })(), 'unknown placeholder {slug}'],
  ['open: {id} in the world template', (() => { const r = row(); r.open.world = 'https://mytool.example/#/w/{world}/{id}'; return doc(r); })(), 'unknown placeholder {id}'],
  ['open: a stray brace', (() => { const r = row(); r.open.element = 'https://mytool.example/#/w/{world}/e/{id'; return doc(r); })(), 'a brace outside a placeholder'],
  ['open: http', (() => { const r = row(); r.open.world = 'http://mytool.example/#/w/{world}'; return doc(r); })(), 'must be an https URL template'],
  ['open: another host', (() => { const r = row(); r.open.element = 'https://elsewhere.example/#/w/{world}/e/{id}'; return doc(r); })(), "not the tool's own host"],
  ['open: no api door', (() => { const r = row(); r.doors = ['folder']; return doc(r); })(), 'needs `api` among its doors'],
  ['open: not an object', (() => { const r = row(); r.open = 'https://mytool.example/#/w/{world}'; return doc(r); })(), '`open` must be an object or null'],
  ['open: ow: is the standard\'s', (() => { const r = row(); r.open = { world: 'ow://{world}', element: null, needs: 'device' }; return doc(r); })(), "the standard's own address scheme"],
  ['open: javascript:', (() => { const r = row(); r.open = { world: 'javascript:alert("{world}")', element: null, needs: 'device' }; return doc(r); })(), 'opens no app'],
  ['open: an app link without the device', (() => { const r = row(); r.open = { world: 'mytool://open/{world}', element: null, needs: 'account' }; return doc(r); })(), "`needs` must be `device`"],
  ['open: element_skips missing', (() => { const r = row(); delete r.open.element_skips; return doc(r); })(), 'open: `element_skips` missing'],
  ['open: an unknown skip', (() => { const r = row(); r.open.element_skips = ['private']; return doc(r); })(), '`element_skips` must be a list of distinct'],
  ['open: a skip twice', (() => { const r = row(); r.open.element_skips = ['room', 'room']; return doc(r); })(), '`element_skips` must be a list of distinct'],
  ['open: skips not a list', (() => { const r = row(); r.open.element_skips = 'room'; return doc(r); })(), '`element_skips` must be a list of distinct'],
  ['open: element_types missing', (() => { const r = row(); delete r.open.element_types; return doc(r); })(), 'open: `element_types` missing'],
  ['open: an unknown type word', (() => { const r = row(); r.open.element_types = ['captain']; return doc(r); })(), '`element_types` must be null or a non-empty list'],
  ['open: a type word in capitals', (() => { const r = row(); r.open.element_types = ['Character']; return doc(r); })(), '`element_types` must be null or a non-empty list'],
  ['open: an empty type list', (() => { const r = row(); r.open.element_types = []; return doc(r); })(), '`element_types` must be null or a non-empty list'],
  ['open: a type twice', (() => { const r = row(); r.open.element_types = ['character', 'character']; return doc(r); })(), '`element_types` must be null or a non-empty list'],
  ['open: opens_public a string', (() => { const r = row(); r.open.opens_public = 'yes'; return doc(r); })(), '`opens_public` must be true or false'],
  ['open: opens_public null', (() => { const r = row(); r.open.opens_public = null; return doc(r); })(), '`opens_public` must be true or false'],
  ['open: opens_public beside needs null', (() => { const r = row(); r.open.needs = null; r.open.opens_public = true; return doc(r); })(), '`opens_public` is true only beside'],
  ['open: opens_public beside needs device', (() => { const r = row(); r.open.needs = 'device'; r.open.opens_public = true; return doc(r); })(), '`opens_public` is true only beside'],
  ['open: worlds empty', (() => { const r = row(); r.open.worlds = []; return doc(r); })(), '`worlds` must be null or a non-empty list'],
  ['open: worlds a string', (() => { const r = row(); r.open.worlds = '49501a68-179b-4a3c-8eaf-7f46f73d5fd2'; return doc(r); })(), '`worlds` must be null or a non-empty list'],
  ['open: worlds a slug', (() => { const r = row(); r.open.worlds = ['sikelia']; return doc(r); })(), '`worlds` must be null or a non-empty list'],
  ['open: worlds in upper case', (() => { const r = row(); r.open.worlds = ['49501A68-179B-4A3C-8EAF-7F46F73D5FD2']; return doc(r); })(), '`worlds` must be null or a non-empty list'],
  ['open: worlds twice', (() => { const r = row(); r.open.worlds = ['49501a68-179b-4a3c-8eaf-7f46f73d5fd2', '49501a68-179b-4a3c-8eaf-7f46f73d5fd2']; return doc(r); })(), '`worlds` must be null or a non-empty list'],
  ['open: types with no element door', (() => { const r = row(); r.open.element = null; r.open.element_types = ['character']; return doc(r); })(), 'names what an element door opens, and there is no element door'],
  ['open: skips with no element door', (() => { const r = row(); r.open.element = null; r.open.element_skips = ['room']; return doc(r); })(), 'there is no element door'],
  ['open: two app schemes', (() => { const r = row(); r.open = { world: 'mytool://open/{world}', element: 'other://open/{world}/{id}', needs: 'device' }; return doc(r); })(), 'the one app scheme'],
  // {from}: every form but the one (README § Open with) fails, naming the one form.
  ...[
    ['in the path', 'https://mytool.example/w/{world}/{from}', null],
    ['twice', 'https://mytool.example/w/{world}?from={from}&again={from}', null],
    ['part of a value', 'https://mytool.example/w/{world}?from=x{from}', null],
    ['a value with more after it', 'https://mytool.example/w/{world}?from={from}x', null],
    ['followed by a slash', 'https://mytool.example/w/{world}?from={from}/next', null],
    ['with no name', 'https://mytool.example/w/{world}?={from}', null],
    ['a name with a character outside the form', 'https://mytool.example/w/{world}?fr%om={from}', null],
    ['after a path separator', 'https://mytool.example/w/{world}/from={from}', null],
    ['as a parameter name', 'https://mytool.example/w/{world}?{from}=1', null],
    ['in the element template', null, 'https://mytool.example/#/w/{world}/e/{id}/{from}'],
  ].map(([name, world, element]) => [`open: {from} ${name}`, (() => { const r = row(); if (world) r.open.world = world; if (element) r.open.element = element; return doc(r); })(), "{from} stands only as a query parameter's whole value"]),
];

// {from} in the one form: each passes, in either template, never required.
const FROM_FORMS = [
  ['?from={from} at the end', 'https://mytool.example/w/{world}?from={from}', null],
  ['?from={from} then &', 'https://mytool.example/w/{world}?from={from}&a=1', null],
  ['&from={from} at the end', 'https://mytool.example/w/{world}?a=1&from={from}', null],
  ['&from={from} then &', 'https://mytool.example/w/{world}?a=1&from={from}&b=2', null],
  ['?from={from} then #', 'https://mytool.example/w/{world}?from={from}#top', null],
  ["in a fragment's own query", 'https://mytool.example/#/w/{world}?from={from}', null],
  ['a name of every kind of character the form takes', 'https://mytool.example/w/{world}?Ow.from_by-2={from}', null],
  ['in the element template', null, 'https://mytool.example/#/w/{world}/e/{id}?from={from}'],
  ['in both templates', 'https://mytool.example/#/w/{world}?from={from}', 'https://mytool.example/#/w/{world}/e/{id}?from={from}'],
];

const problems = [];
const clean = run(example);
if (clean.code !== 0) problems.push(`the README example fails:\n${clean.out}`);
const empty = run(doc());
if (empty.code !== 0 || !empty.out.includes('An empty list')) problems.push('an empty list does not pass as empty');
const older = run(doc(Object.assign(row(), { prefix: 'atlas_' })));
if (older.code !== 0) problems.push(`Atlas's older prefix atlas_ fails:\n${older.out}`);
const closed = run(doc(Object.assign(row(), { open: null })));
if (closed.code !== 0) problems.push(`a row with open: null fails:\n${closed.out}`);
const worldOnly = run(doc(Object.assign(row(), { open: { world: 'https://mytool.example/#/w/{world}', element: null, needs: null, element_skips: [], element_types: null } })));
if (worldOnly.code !== 0) problems.push(`a world-only open fails:\n${worldOnly.out}`);
const skipping = run(doc(Object.assign(row(), { open: { ...row().open, element_skips: ['room', 'hidden', 'proposed', 'map_space', 'reading_aid'] } })));
if (skipping.code !== 0) problems.push(`an element door that skips every kind fails:\n${skipping.out}`);
const app = run(doc(Object.assign(row(), { open: { world: 'mytool://open/{world}', element: 'mytool://open/{world}/{type}/{id}', needs: 'device', element_skips: [], element_types: null } })));
const oneKind = run(doc(Object.assign(row(), { open: { ...row().open, element_types: ['character'] } })));
if (oneKind.code !== 0) problems.push(`an element door for Characters only fails:\n${oneKind.out}`);
const opensPublic = run(doc(Object.assign(row(), { open: { ...row().open, opens_public: true } })));
if (opensPublic.code !== 0) problems.push(`an account row that opens a public world fails:\n${opensPublic.out}`);
const noOpensPublic = run(doc((() => { const r = row(); delete r.open.opens_public; return r; })()));
if (noOpensPublic.code !== 0) problems.push(`a row without opens_public fails:\n${noOpensPublic.out}`);
const twoWorlds = run(doc(Object.assign(row(), { open: { ...row().open, worlds: ['49501a68-179b-4a3c-8eaf-7f46f73d5fd2', '0695db52-5433-7332-8000-db7fe10da375'] } })));
if (twoWorlds.code !== 0) problems.push(`a row that opens two named worlds fails:\n${twoWorlds.out}`);
const noWorlds = run(doc((() => { const r = row(); delete r.open.worlds; return r; })()));
if (noWorlds.code !== 0) problems.push(`a row without worlds fails:\n${noWorlds.out}`);
if (app.code !== 0) problems.push(`an app's own scheme with needs: device fails:\n${app.out}`);
for (const [name, world, element] of FROM_FORMS) {
  const r = row();
  if (world) r.open.world = world;
  if (element) r.open.element = element;
  const got = run(doc(r));
  if (got.code !== 0) problems.push(`{from} ${name} fails:\n${got.out}`);
}
for (const [name, d, word] of MUTANTS) {
  const got = run(d);
  if (got.code !== 1) problems.push(`${name}: exit ${got.code}, expected 1`);
  else if (!got.out.includes(word)) problems.push(`${name}: failed, but did not say "${word}":\n${got.out}`);
}
rmSync(dir, { recursive: true, force: true });
if (problems.length) { for (const p of problems) console.log(`  ${p}`); console.log(`FAIL: ${problems.length} of ${MUTANTS.length + FROM_FORMS.length + 12}`); process.exit(1); }
console.log(`PASS: the README example passes, an empty list passes as empty, an app's own scheme passes, a door that skips every kind passes, ${FROM_FORMS.length} forms of {from} pass, and ${MUTANTS.length} mutants each fail naming their cause.`);
