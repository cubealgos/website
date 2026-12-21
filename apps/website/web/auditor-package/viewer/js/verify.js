// SPDX-License-Identifier: Apache-2.0
// Every check a reader applies on open (section 6 of docs/package-format.md), as auditor_package.package.verify
// applies them. A package that breaks a rule is refused as a whole; nothing of it is shown.
(function (AP) {
  'use strict';

  const MANIFEST = 'manifest.json';
  const CHECKS = 'checks/results.json';
  const LIMITS = {
    package_bytes: 64 * 2 ** 20, entries: 4096, entry_bytes: 32 * 2 ** 20, total_bytes: 256 * 2 ** 20,
    manifest_bytes: 2 ** 20, ratio: 200, ratio_from_bytes: 2 ** 20,
  };
  const SECTIONS = [
    ['index', 'Index', false], ['procedure', 'Verfahrensdokumentation', false], ['books', 'Bücher', true],
    ['key-figures', 'Kennzahlen', false], ['data-export', 'Datenexport', false],
    ['data-dictionary', 'Datenwörterbuch', false], ['vouchers', 'Belege und Kontoauszüge', false],
    ['chain', 'Chain-Nachweis', false], ['rulings', 'Entscheidungen', false], ['corrections', 'Korrekturen', false],
    ['law-checks', 'Rechtsprüfung', false], ['reproduction', 'Reproduktion', false],
  ];
  const PATH = /^[a-z0-9][a-z0-9._-]*(\/[a-z0-9][a-z0-9._-]*)*$/;
  const PackageError = AP.PackageError;

  AP.LIMITS = LIMITS;
  AP.validPath = function (p) {
    return PATH.test(p) && p.length <= 160 && p.split('/').length <= 4;
  };

  AP.sectionList = function (years) {
    const out = [];
    const sorted = years.slice().sort(function (a, b) { return a - b; });
    for (const [sid, title, perYear] of SECTIONS) {
      for (const year of (perYear ? sorted : [null])) {
        out.push({ id: year ? sid + '-' + year : sid, title: year ? title + ' ' + year : title, year: year });
      }
    }
    out.forEach(function (e, n) { e.notebook = 'notebooks/' + String(n).padStart(2, '0') + '-' + e.id + '.ipynb'; });
    return out;
  };

  // ------------------------------------------------------------------ the JSON Schema subset of schema.py

  const KNOWN = new Set(['$schema', '$id', 'title', 'description', '$defs', 'type', 'const', 'enum', 'anyOf', '$ref',
    'properties', 'required', 'additionalProperties', 'items', 'minItems', 'maxItems', 'uniqueItems', 'minimum',
    'maximum', 'minLength', 'maxLength', 'pattern']);
  const isObj = function (v) { return v !== null && typeof v === 'object' && !Array.isArray(v); };
  const TYPES = {
    object: isObj,
    array: Array.isArray,
    string: function (v) { return typeof v === 'string'; },
    integer: function (v) { return typeof v === 'number' && Number.isInteger(v); },
    number: function (v) { return typeof v === 'number'; },
    boolean: function (v) { return typeof v === 'boolean'; },
    null: function (v) { return v === null; },
  };
  const PY_NAMES = { boolean: 'bool', string: 'str', object: 'dict', undefined: 'NoneType' };
  const pyType = function (v) {
    if (v === null) return 'NoneType';
    if (Array.isArray(v)) return 'list';
    if (typeof v === 'number') return Number.isInteger(v) ? 'int' : 'float';
    return PY_NAMES[typeof v] || typeof v;
  };
  const same = function (a, b) { return JSON.stringify(a) === JSON.stringify(b); };

  function check(v, s, root, at, out) {
    for (const k of Object.keys(s)) if (!KNOWN.has(k)) throw new Error('schema at ' + at + ' uses ' + k);
    if ('$ref' in s) check(v, root.$defs[s.$ref.slice('#/$defs/'.length)], root, at, out);
    if ('type' in s) {
      const types = Array.isArray(s.type) ? s.type : [s.type];
      if (!types.some(function (t) { return TYPES[t](v); })) {
        out.push(at + ': expected ' + types.join(' or ') + ', got ' + pyType(v));
        return;
      }
    }
    if ('const' in s && !same(v, s.const)) out.push(at + ': must be ' + JSON.stringify(s.const));
    if ('enum' in s && !s.enum.some(function (e) { return same(v, e); })) {
      out.push(at + ': ' + JSON.stringify(v) + ' is not one of ' + JSON.stringify(s.enum));
    }
    if ('anyOf' in s && s.anyOf.every(function (sub) { const o = []; check(v, sub, root, at, o); return o.length; })) {
      out.push(at + ': matches none of the allowed forms');
    }
    if (typeof v === 'string') {
      const len = Array.from(v).length;
      if ('minLength' in s && len < s.minLength) out.push(at + ': shorter than ' + s.minLength);
      if ('maxLength' in s && len > s.maxLength) out.push(at + ': longer than ' + s.maxLength);
      if ('pattern' in s && !new RegExp(s.pattern, 'u').test(v)) out.push(at + ': does not match ' + s.pattern);
    }
    if (typeof v === 'number') {
      if ('minimum' in s && v < s.minimum) out.push(at + ': below ' + s.minimum);
      if ('maximum' in s && v > s.maximum) out.push(at + ': above ' + s.maximum);
    }
    if (Array.isArray(v)) {
      if ('minItems' in s && v.length < s.minItems) out.push(at + ': fewer than ' + s.minItems + ' items');
      if ('maxItems' in s && v.length > s.maxItems) out.push(at + ': more than ' + s.maxItems + ' items');
      if (s.uniqueItems && new Set(v.map(function (x) { return JSON.stringify(x); })).size !== v.length) {
        out.push(at + ': items are not unique');
      }
      if ('items' in s) v.forEach(function (item, i) { check(item, s.items, root, at + '[' + i + ']', out); });
    }
    if (isObj(v)) {
      for (const key of (s.required || [])) if (!(key in v)) out.push(at + ": missing '" + key + "'");
      const props = s.properties || {};
      for (const key of Object.keys(v)) {
        if (Object.prototype.hasOwnProperty.call(props, key)) check(v[key], props[key], root, at + '.' + key, out);
        else if (s.additionalProperties === false) out.push(at + ": unexpected key '" + key + "'");
      }
    }
  }
  AP.schemaErrors = function (instance, schema) {
    const out = [];
    check(instance, schema, schema, '$', out);
    return out;
  };

  // ------------------------------------------------------------------ the checks on open

  function parseJson(bytes, name) {
    try {
      return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    } catch (err) {
      throw new PackageError('Manifest', name + ': not UTF-8 JSON (' + err.message + ')');
    }
  }

  function structure(entries) {
    if (!entries.length || entries[0].name !== MANIFEST) {
      throw new PackageError('Structure', 'the first entry is not ' + MANIFEST);
    }
    if (entries.length > LIMITS.entries) {
      throw new PackageError('Limits', entries.length + ' entries, above the limit of ' + LIMITS.entries);
    }
    const seen = new Set();
    let total = 0;
    for (const e of entries) {
      const name = e.name;
      if (e.isDir) throw new PackageError('Structure', name + ': directory entries are not allowed');
      if (e.flags & 0x1) throw new PackageError('Structure', name + ': encrypted');
      if (e.method !== 0 && e.method !== 8) {
        throw new PackageError('Structure', name + ': compression method ' + e.method + ' is not allowed');
      }
      if (name !== MANIFEST && !AP.validPath(name)) {
        throw new PackageError('Structure', "'" + name + "': breaks the path rules");
      }
      if (seen.has(name)) throw new PackageError('Structure', name + ': occurs twice');
      seen.add(name);
      const limit = name === MANIFEST ? LIMITS.manifest_bytes : LIMITS.entry_bytes;
      if (e.size > limit) throw new PackageError('Limits', name + ': ' + e.size + ' bytes, above the limit of ' + limit);
      if (e.size > LIMITS.ratio_from_bytes && e.size > LIMITS.ratio * Math.max(e.compressedSize, 1)) {
        throw new PackageError('Limits', name + ': compression ratio above ' + LIMITS.ratio);
      }
      total += e.size;
    }
    if (total > LIMITS.total_bytes) {
      throw new PackageError('Limits', total + ' bytes uncompressed, above the limit of ' + LIMITS.total_bytes);
    }
  }

  function manifestRules(m) {
    if (isObj(m) && m.format_version !== 2) {
      throw new PackageError('Manifest', MANIFEST + ': format_version ' + JSON.stringify(m.format_version) +
        ' is not known');
    }
    const problems = AP.schemaErrors(m, AP.SCHEMAS['manifest.schema.json']);
    if (problems.length) throw new PackageError('Manifest', MANIFEST + ': ' + problems[0], problems);
    const sorted = m.years.slice().sort(function (a, b) { return a - b; });
    if (!m.years.includes(m.year) || !same(m.years, sorted)) {
      throw new PackageError('Manifest', MANIFEST + ': years must be ascending and contain year');
    }
    const want = AP.sectionList(m.years);
    const ok = want.length === m.sections.length && want.every(function (w, i) {
      const s = m.sections[i];
      return s.id === w.id && s.title === w.title && s.notebook === w.notebook && s.year === w.year;
    });
    if (!ok) {
      throw new PackageError('Manifest', MANIFEST + ': sections are not the fixed section list for years ' +
        JSON.stringify(m.years));
    }
    const paths = m.files.map(function (f) { return f.path; });
    const sortedPaths = paths.slice().sort(function (a, b) { return a < b ? -1 : a > b ? 1 : 0; });
    if (!same(paths, sortedPaths) || new Set(paths).size !== paths.length) {
      throw new PackageError('Manifest', MANIFEST + ': files are not sorted by path or repeat a path');
    }
  }

  // Open a package: returns {manifest, results, files: Map(path -> {entry, data})} or throws PackageError.
  // progress(done, total) is called while the hashes are computed.
  AP.openPackage = async function (blob, progress) {
    if (blob.size > LIMITS.package_bytes) {
      throw new PackageError('Limits', 'package is ' + blob.size + ' bytes, above the limit of ' + LIMITS.package_bytes);
    }
    const buf = await blob.arrayBuffer();
    const entries = AP.readZipDirectory(buf);
    structure(entries);
    const manifest = parseJson(await AP.readZipEntry(buf, entries[0]), MANIFEST);
    manifestRules(manifest);

    const listed = new Map(manifest.files.map(function (f) { return [f.path, f]; }));
    const present = new Set(entries.slice(1).map(function (e) { return e.name; }));
    const extra = Array.from(present).filter(function (p) { return !listed.has(p); });
    const missing = Array.from(listed.keys()).filter(function (p) { return !present.has(p); });
    if (extra.length || missing.length) {
      throw new PackageError('Hashes', 'entries and manifest differ: not listed ' + JSON.stringify(extra.slice(0, 3)) +
        ', missing ' + JSON.stringify(missing.slice(0, 3)));
    }
    if (!listed.has(CHECKS)) throw new PackageError('Hashes', CHECKS + ' is missing');

    // Every hash is computed before anything is shown; every mismatch is collected and reported.
    const byName = new Map(entries.map(function (e) { return [e.name, e]; }));
    const files = new Map();
    const mismatches = [];
    let done = 0;
    for (const [path, entry] of listed) {
      const data = await AP.readZipEntry(buf, byName.get(path));
      if (data.length !== entry.size) {
        mismatches.push(path + ': size ' + data.length + ' differs from the manifest\'s ' + entry.size);
      } else if (await AP.sha256hex(data) !== entry.sha256) {
        mismatches.push(path + ': SHA-256 differs from the manifest');
      }
      files.set(path, { entry: entry, data: data });
      if (progress) progress(++done, listed.size);
    }
    if (mismatches.length) throw new PackageError('Hashes', mismatches[0], mismatches);

    const results = parseJson(files.get(CHECKS).data, CHECKS);
    const problems = AP.schemaErrors(results, AP.SCHEMAS['check-results.schema.json']);
    if (problems.length) throw new PackageError('Manifest', CHECKS + ': ' + problems[0], problems);
    const verdicts = results.results.map(function (r) { return r.verdict; });
    const count = function (v) { return verdicts.filter(function (x) { return x === v; }).length; };
    const counts = { pass: count('PASS'), fail: count('FAIL'), na: count('N-A') };
    if (['pass', 'fail', 'na'].some(function (k) { return manifest.checks[k] !== counts[k]; })) {
      throw new PackageError('Manifest', MANIFEST + ': check counts differ from ' + CHECKS);
    }
    return { manifest: manifest, results: results.results, files: files };
  };
})(window.AP = window.AP || {});
