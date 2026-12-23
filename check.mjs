#!/usr/bin/env node
// Checks tools.json against its shape (README § The file). No dependencies.
// Exit 0 on a clean file, 1 on any problem, each named with the row and the key.
//
//   node check.mjs [path/to/tools.json]
//
// What it does not check: whether a row's answers are true. That is the reading (README § The
// checklist) and a daily check of every row's URL, which writes nothing here.

import { readFileSync } from 'node:fs';

const path = process.argv[2] ?? new URL('./tools.json', import.meta.url);
const problems = [];
const say = (where, msg) => problems.push(`${where}: ${msg}`);

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const ID = /^[a-z0-9-]{1,32}$/;
const RUNGS = ['built', 'listed', 'delisted'];
const DOORS = ['api', 'folder', 'owworld', 'mcp'];
const HOW = ['read', 'read in source', 'read in private source', 'claimed'];
// What a listed row's inside lines may say: read in the code, public or private, never claimed (README line 1).
const INSIDE_LISTED = ['read in source', 'read in private source'];
const RESULTS = ['pass', 'fail'];
// The checklist's seven lines a row answers (line 8, the crawl rule, is ours, not the tool's).
const LINES = ['what_it_says', 'keys_stay', 'names_itself', 'speaks_the_wire', 'what_leaves', 'host', 'free_core'];
// Lines that can only be claimed or read in source, never read from outside (README).
const INSIDE = ['keys_stay', 'what_leaves'];
const ROW = {
  id: 'id', name: 'text', sentence: 'text', url: 'https', source: 'https|null', source_note: 'text|null',
  maker: 'text', doors: 'doors', open: 'open|null', client: 'id|null', prefix: 'prefix|null', free_core: 'text', paid: 'text|null',
  rung: 'rung', listed_on: 'date|null', first_listed_on: 'date|null', listed_by: 'text|null', delisted_on: 'date|null', delisted_why: 'text|null',
  submission: 'https|null', checks: 'checks',
};
const today = new Date().toISOString().slice(0, 10);

function kind(where, key, v, spec) {
  const okNull = spec.endsWith('|null');
  const k = spec.replace('|null', '');
  if (v === null) { if (!okNull) say(where, `\`${key}\` is null, and may not be`); return; }
  const str = typeof v === 'string' && v.trim() !== '' && v === v.trim();
  const bad = (what) => say(where, `\`${key}\` must be ${what}, got ${JSON.stringify(v)}`);
  if (k === 'text') { if (!str) bad('a non-empty string with no outer spaces'); }
  else if (k === 'id') { if (typeof v !== 'string' || !ID.test(v)) bad('[a-z0-9-], 1 to 32'); }
  else if (k === 'https') { if (!str || !/^https:\/\/[^\s]+$/.test(v)) bad('an https URL'); }
  else if (k === 'date') { if (typeof v !== 'string' || !DATE.test(v) || v > today) bad('a date, YYYY-MM-DD, not in the future'); }
  // `atlas_` is the one older prefix keel keeps as written (before `x_<tool>_` existed); no new tool takes it.
  else if (k === 'prefix') { if (typeof v !== 'string' || !(v === 'atlas_' || /^x_[a-z0-9]+(?:-[a-z0-9]+)*_$/.test(v))) bad('x_<tool>_'); }
  else if (k === 'rung') { if (!RUNGS.includes(v)) bad(RUNGS.join(' | ')); }
  else if (k === 'doors') {
    if (!Array.isArray(v) || v.length === 0 || v.some(d => !DOORS.includes(d)) || new Set(v).size !== v.length) bad(`a non-empty list of distinct ${DOORS.join(', ')}`);
  } else if (k === 'checks') checks(where, v);
  else if (k === 'open') open(where, v);
}

// README § Open with. A template is filled with sample ids and must still be an https URL.
const NEEDS = ['account', 'device'];
const OPEN_KEYS = ['world', 'element', 'needs', 'element_skips', 'element_types', 'opens_public', 'worlds'];
// A world's id as keel serves it: a UUID in lower case.
const WORLD_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
// The standard's 22 element types, as type words (the `{type}` an address carries); the SDK's ELEMENT_TYPES is the same list.
const TYPES = ['ability', 'character', 'collective', 'construct', 'creature', 'event', 'family', 'institution', 'language', 'law',
  'location', 'map', 'marker', 'narrative', 'object', 'phenomenon', 'pin', 'relation', 'species', 'title', 'trait', 'zone'];
// What an element door may leave out, in the graph reader's own words (the lens profile's graph section).
const SKIPS = ['room', 'hidden', 'proposed', 'map_space', 'reading_aid'];
const SAMPLE = { world: '01a0e97d-0000-7000-8000-000000000000', type: 'character', id: '01a0e97d-0000-7000-8000-000000000001', from: 'onlyworlds' };
// `{from}`'s one form: a query parameter's whole value, `?NAME={from}` or `&NAME={from}`, then `&`, `#` or the end.
const FROM_PARAM = /[?&][A-Za-z0-9_.-]+=\{from\}(?=[&#]|$)/;
const FROM_FORM = "{from} stands only as a query parameter's whole value, once: ?NAME={from} or &NAME={from} (NAME of A-Z a-z 0-9 _ . -), then &, # or the end";
function open(where, v) {
  if (typeof v !== 'object' || Array.isArray(v)) { say(where, '`open` must be an object or null'); return; }
  for (const k of Object.keys(v)) if (!OPEN_KEYS.includes(k)) say(where, `open: unknown key \`${k}\``);
  for (const k of ['world', 'element', 'needs']) if (!(k in v)) say(where, `open: \`${k}\` missing (null when it does not apply)`);
  if (!('element_skips' in v)) say(where, 'open: `element_skips` missing ([] when the element door opens every element, or there is none)');
  if (!('element_types' in v)) say(where, 'open: `element_types` missing (null when the element door opens every type, or there is none)');
  if (v.world == null && v.element == null) say(where, 'open: neither `world` nor `element`: an empty open is `open: null`');
  if (v.needs !== null && v.needs !== undefined && !NEEDS.includes(v.needs)) say(where, `open: \`needs\` must be ${NEEDS.join(' | ')} | null`);
  // Optional: absent reads as false. True says a public world opens with no account, which only means something
  // beside needs: account (a null row opens one already; a device row never reaches a public page).
  if ('opens_public' in v) {
    if (typeof v.opens_public !== 'boolean') say(where, `open: \`opens_public\` must be true or false, got ${JSON.stringify(v.opens_public)}`);
    else if (v.opens_public && v.needs !== 'account') say(where, `open: \`opens_public\` is true only beside \`needs: "account"\`, got needs ${JSON.stringify(v.needs ?? null)}`);
  }
  const skips = v.element_skips;
  if (skips !== undefined) {
    if (!Array.isArray(skips) || skips.some((s) => !SKIPS.includes(s)) || new Set(skips).size !== skips.length) {
      say(where, `open: \`element_skips\` must be a list of distinct ${SKIPS.join(', ')}, got ${JSON.stringify(skips)}`);
    } else if (v.element == null && skips.length) say(where, 'open: `element_skips` names what an element door leaves out, and there is no element door: []');
  }
  const types = v.element_types;
  if (types !== undefined && types !== null) {
    if (!Array.isArray(types) || types.length === 0 || types.some((t) => !TYPES.includes(t)) || new Set(types).size !== types.length) {
      say(where, `open: \`element_types\` must be null or a non-empty list of distinct type words (${TYPES.join(', ')}), got ${JSON.stringify(types)}`);
    } else if (v.element == null) say(where, 'open: `element_types` names what an element door opens, and there is no element door: null');
  }
  // Optional: absent or null reads as any world. A list names the only worlds a menu offers the row on.
  const worlds = v.worlds;
  if (worlds !== undefined && worlds !== null) {
    if (!Array.isArray(worlds) || worlds.length === 0 || worlds.some((w) => typeof w !== 'string' || !WORLD_ID.test(w)) || new Set(worlds).size !== worlds.length) {
      say(where, `open: \`worlds\` must be null or a non-empty list of distinct world ids (a UUID in lower case), got ${JSON.stringify(worlds)}`);
    }
  }
  template(where, 'world', v.world, ['world'], ['world', 'from']);
  template(where, 'element', v.element, ['id'], ['world', 'type', 'id', 'from']);
}
function template(where, key, v, must, may) {
  if (v == null) return;
  const w = `${where} open.${key}`;
  // https on the tool's own host, or a link in the tool's own app scheme (never ow:, the standard's own
  // address scheme, which the device hands to whichever app claimed it).
  const scheme = typeof v === 'string' ? (v.match(/^([a-z][a-z0-9+.-]*):/) || [])[1] : undefined;
  if (typeof v !== 'string' || v !== v.trim() || scheme === undefined || scheme === 'http') {
    say(w, "must be an https URL template, or a link in the tool's own app scheme"); return;
  }
  if (scheme === 'ow') { say(w, "uses ow:, the standard's own address scheme, not a tool's: give the app a scheme of its own"); return; }
  if (['javascript', 'data', 'vbscript', 'file', 'blob', 'about', 'ftp', 'mailto', 'tel'].includes(scheme)) {
    say(w, `uses ${scheme}:, which opens no app: an app's own scheme or https`); return;
  }
  const names = [...v.matchAll(/\{([^{}]*)\}/g)].map(m => m[1]);
  for (const n of names) if (!may.includes(n)) say(w, `unknown placeholder {${n}}: it may hold ${may.map(x => `{${x}}`).join(', ')}`);
  for (const n of must) if (!names.includes(n)) say(w, `must hold {${n}}`);
  if (/[{}]/.test(v.replace(/\{[^{}]*\}/g, ''))) say(w, 'a brace outside a placeholder');
  const froms = names.filter((n) => n === 'from').length;
  if (froms > 1 || (froms === 1 && !FROM_PARAM.test(v))) say(w, FROM_FORM);
  const filled = v.replace(/\{(world|type|id|from)\}/g, (_, n) => SAMPLE[n]);
  let u;
  try { u = new URL(filled); } catch { say(w, 'is not a URL once filled'); return; }
  if (/\s/.test(filled)) say(w, 'holds a space');
  if (scheme === 'https') template.origins.push([w, u.origin]);
  else template.apps.push([w, scheme]);
}
template.origins = [];
template.apps = [];

function checks(where, v) {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) { say(where, '`checks` must be an object'); return; }
  for (const line of Object.keys(v)) if (!LINES.includes(line)) say(where, `checks: unknown line \`${line}\``);
  for (const line of LINES) {
    const c = v[line];
    if (c === undefined) continue;
    const w = `${where} checks.${line}`;
    if (typeof c !== 'object' || c === null || Array.isArray(c)) { say(w, 'must be an object'); continue; }
    for (const k of Object.keys(c)) if (!['result', 'how', 'on', 'note'].includes(k)) say(w, `unknown key \`${k}\``);
    if (!RESULTS.includes(c.result)) say(w, `\`result\` must be ${RESULTS.join(' | ')}`);
    if (!HOW.includes(c.how)) say(w, `\`how\` must be ${HOW.join(' | ')}`);
    else if (c.how === 'read' && INSIDE.includes(line)) say(w, 'cannot be read from outside: `read in source`, `read in private source` or `claimed`');
    if (typeof c.on !== 'string' || !DATE.test(c.on) || c.on > today) say(w, '`on` must be a date, not in the future');
    if (c.note !== undefined && (typeof c.note !== 'string' || c.note.trim() === '')) say(w, '`note`, when present, is text');
  }
}

let doc;
try { doc = JSON.parse(readFileSync(path, 'utf8')); }
catch (e) { console.log(`FAIL: tools.json unreadable: ${e.message}`); process.exit(1); }

if (typeof doc !== 'object' || doc === null || Array.isArray(doc)) say('file', 'must be an object');
else {
  for (const k of Object.keys(doc)) if (!['format', 'tools'].includes(k)) say('file', `unknown key \`${k}\``);
  if (doc.format !== 1) say('file', '`format` must be 1');
  if (!Array.isArray(doc.tools)) say('file', '`tools` must be a list');
}
const rows = Array.isArray(doc?.tools) ? doc.tools : [];
const seen = new Map();
rows.forEach((r, i) => {
  const where = `row ${i}${typeof r?.id === 'string' ? ` (${r.id})` : ''}`;
  if (typeof r !== 'object' || r === null || Array.isArray(r)) { say(where, 'must be an object'); return; }
  for (const k of Object.keys(r)) if (!(k in ROW)) say(where, `unknown key \`${k}\``);
  for (const [k, spec] of Object.entries(ROW)) {
    if (!(k in r)) say(where, `\`${k}\` missing (null when it does not apply)`);
    else kind(where, k, r[k], spec);
  }
  // An open link lands on the tool's own host, and a world comes by its id from an account.
  let home = null;
  try { home = new URL(r.url).origin; } catch { /* the url check above names it */ }
  for (const [w, origin] of template.origins.splice(0)) if (home && origin !== home) say(w, `is on ${origin}, not the tool's own host ${home}`);
  // A link into an app works only where the app is installed: the row needs the device, so a public
  // page never offers it; both templates use the one scheme.
  const apps = template.apps.splice(0);
  for (const [w] of apps) if (r.open?.needs !== 'device') say(w, "opens an app: its row's `needs` must be `device`");
  if (new Set(apps.map(([, s]) => s)).size > 1) say(where, 'open: both templates use the one app scheme');
  if (r.open != null && Array.isArray(r.doors) && !r.doors.includes('api')) say(where, 'open: a world opened by its id needs `api` among its doors');
  for (const k of ['id', 'url', 'client']) {
    if (r[k] == null) continue;
    const key = `${k}:${String(r[k]).toLowerCase()}`;
    if (seen.has(key)) say(where, `\`${k}\` ${r[k]} is also row ${seen.get(key)}'s`);
    else seen.set(key, i);
  }
  if (r.source === null && r.source_note == null) say(where, 'no `source`: `source_note` says why (line 1)');
  const listedFields = r.listed_on != null || r.first_listed_on != null || r.listed_by != null;
  if (r.rung === 'built' && (listedFields || r.delisted_on != null || r.delisted_why != null)) say(where, 'a built row carries no listed or delisted fields');
  if (r.rung === 'listed' || r.rung === 'delisted') {
    if (r.listed_on == null || r.listed_by == null) say(where, `a ${r.rung} row says \`listed_on\` and \`listed_by\` (the maintainer's word)`);
    if (r.first_listed_on == null) say(where, `a ${r.rung} row says \`first_listed_on\`, the day it joined the list`);
    else if (r.listed_on && r.first_listed_on > r.listed_on) say(where, `\`first_listed_on\` ${r.first_listed_on} is after \`listed_on\` ${r.listed_on}, the newest read`);
    if (r.submission == null) say(where, `a ${r.rung} row links its \`submission\``);
  }
  if (r.rung === 'listed') {
    if (r.delisted_on != null || r.delisted_why != null) say(where, 'a listed row carries no delisted fields');
    for (const line of LINES) {
      const c = r.checks?.[line];
      if (!c) say(where, `listed with checks.${line} unanswered`);
      else if (c.result !== 'pass') say(where, `listed with checks.${line} ${c.result}`);
      else if (r.listed_on && c.on > r.listed_on) say(where, `checks.${line} read ${c.on}, after its listing ${r.listed_on}`);
    }
    // Line 1: a listed tool's code is read by the maintainers, public or private, so its inside lines are read in it.
    for (const line of INSIDE) {
      const how = r.checks?.[line]?.how;
      if (how === undefined) continue;
      if (!INSIDE_LISTED.includes(how)) say(where, `listed with checks.${line} ${how}: a listed tool's code is read (\`read in source\` or \`read in private source\`)`);
      else if (how === 'read in source' && r.source === null) say(where, `checks.${line} read in source, but \`source\` is null: \`read in private source\``);
      else if (how === 'read in private source' && r.source !== null) say(where, `checks.${line} read in private source, but \`source\` is public: \`read in source\``);
    }
  }
  if (r.rung === 'delisted' && (r.delisted_on == null || r.delisted_why == null)) say(where, 'a delisted row says `delisted_on` and `delisted_why`');
  if (r.delisted_on && r.listed_on && r.delisted_on < r.listed_on) say(where, '`delisted_on` before `listed_on`');
});

if (problems.length) {
  for (const p of problems) console.log(`  ${p}`);
  console.log(`FAIL: ${problems.length} problem(s) in ${rows.length} row(s).`);
  process.exit(1);
}
const by = Object.fromEntries(RUNGS.map(x => [x, rows.filter(r => r.rung === x).length]));
console.log(`PASS: ${rows.length} row(s): ${by.listed} listed, ${by.built} built, ${by.delisted} delisted.${rows.length === 0 ? ' An empty list: nothing to rate yet.' : ''}`);
