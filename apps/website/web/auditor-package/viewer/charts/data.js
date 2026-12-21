// SPDX-License-Identifier: Apache-2.0
// The chart module's data side: read the books of a package (docs/books-format.md) and compute every series the
// charts draw. Pure functions over plain objects; amounts are integer cents, so sums are exact.
(function (C) {
  'use strict';

  class ChartsError extends Error {
    constructor(file, line, message) {
      super(file + (line ? ':' + line : '') + ': ' + message);
      this.file = file; this.line = line;
    }
  }
  C.ChartsError = ChartsError;

  // ------------------------------------------------------------------ reading

  const decoder = new TextDecoder('utf-8');
  const AMOUNT = /^-?\d+\.\d{2}$/;
  const DATE = /^\d{4}-\d{2}-\d{2}$/;
  const QTY = /^-?\d+(\.\d{1,18})?$/;

  function cents(v, file, line) {
    if (!AMOUNT.test(v)) throw new ChartsError(file, line, 'malformed amount ' + JSON.stringify(v));
    const neg = v[0] === '-';
    const [a, b] = (neg ? v.slice(1) : v).split('.');
    const n = Number(a) * 100 + Number(b);
    return neg ? -n : n;
  }

  function date(v, file, line) {
    if (!DATE.test(v)) throw new ChartsError(file, line, 'malformed date ' + JSON.stringify(v));
    return v;
  }

  // A semicolon CSV with a fixed header; '#' lines are comments. Returns objects keyed by the header, with `line`.
  function csv(text, file, header) {
    const lines = text.replace(/^\uFEFF/, '').split('\n');
    const rows = [];
    let head = null;
    lines.forEach(function (raw, i) {
      const l = raw.replace(/\r$/, '');
      if (!l || l[0] === '#') return;
      const cells = l.split(';');
      if (!head) {
        if (header && l !== header) throw new ChartsError(file, i + 1, 'unexpected header ' + JSON.stringify(l));
        head = cells;
        return;
      }
      if (cells.length !== head.length) {
        throw new ChartsError(file, i + 1, cells.length + ' columns, the header has ' + head.length);
      }
      const row = { line: i + 1 };
      head.forEach(function (k, j) { row[k] = cells[j]; });
      rows.push(row);
    });
    return rows;
  }

  // The [assets] table of company.toml: `ETH = "1348"` lines. The rest of the file is not needed here.
  function assetsTable(text) {
    const out = {};
    let inAssets = false;
    text.split('\n').forEach(function (raw) {
      const l = raw.replace(/#.*$/, '').trim();
      if (!l) return;
      if (l[0] === '[') { inAssets = l === '[assets]'; return; }
      const m = inAssets && /^"?([A-Za-z0-9_.-]+)"?\s*=\s*"(\d{4})"$/.exec(l);
      if (m) out[m[1]] = m[2];
    });
    return out;
  }

  function vatPeriod(text) {
    const m = /^\s*vat_period\s*=\s*"(quarter|month)"/m.exec(text || '');
    return m ? m[1] : 'quarter';
  }

  // ------------------------------------------------------------------ the model

  // `files`: a Map or object path -> string (text) or Uint8Array. `results`: the check results (optional).
  C.fromFiles = function (files, opts) {
    opts = opts || {};
    const get = files instanceof Map ? function (p) { return files.get(p); } : function (p) { return files[p]; };
    const paths = files instanceof Map ? Array.from(files.keys()) : Object.keys(files);
    const text = function (p) {
      const v = get(p);
      if (v == null) return null;
      return typeof v === 'string' ? v : decoder.decode(v);
    };
    const need = function (p) {
      const t = text(p);
      if (t == null) throw new ChartsError(p, 0, 'missing from the package');
      return t;
    };

    const accounts = new Map(csv(need('books/accounts.csv'), 'books/accounts.csv', 'account;name')
      .map(function (r) { return [r.account, r.name]; }));
    const years = paths.map(function (p) { return (/^books\/journal-(\d{4})\.csv$/.exec(p) || [])[1]; })
      .filter(Boolean).map(Number).sort();
    if (!years.length) throw new ChartsError('books/', 0, 'no journal-YYYY.csv in the package');

    const postings = [];
    years.forEach(function (y) {
      const f = 'books/journal-' + y + '.csv';
      csv(need(f), f, 'entry;date;kind;voucher;account;amount;tax;text').forEach(function (r) {
        postings.push({
          entry: r.entry, date: date(r.date, f, r.line), kind: r.kind, voucher: r.voucher, account: r.account,
          amount: cents(r.amount, f, r.line), tax: r.tax, text: r.text, year: y, file: f, line: r.line,
        });
      });
    });

    const bank = [];
    years.forEach(function (y) {
      const f = 'books/bank-' + y + '.csv';
      const t = text(f);
      if (t == null) return;
      csv(t, f, 'date;entry;counterparty;iban;purpose;amount;balance').forEach(function (r) {
        bank.push({ date: date(r.date, f, r.line), entry: r.entry, counterparty: r.counterparty, purpose: r.purpose,
          amount: cents(r.amount, f, r.line) });
      });
    });

    const invF = 'books/invoices.csv';
    const invoices = text(invF) == null ? [] : csv(text(invF), invF,
      'voucher;date;direction;counterparty;country;vat_id;net;rate;vat;gross;reverse_charge;due;item')
      .map(function (r) {
        return { voucher: r.voucher, date: date(r.date, invF, r.line), direction: r.direction,
          counterparty: r.counterparty, net: cents(r.net, invF, r.line), gross: cents(r.gross, invF, r.line),
          item: r.item };
      });

    const filF = 'books/filings.csv';
    const filings = text(filF) == null ? [] : csv(text(filF), filF, 'kind;period;date;amount').map(function (r) {
      return { kind: r.kind, period: r.period, date: r.date, amount: r.amount === '' ? null : cents(r.amount, filF, r.line) };
    });

    const catF = 'books/categories.csv';
    const categories = text(catF) == null ? null : new Map(csv(text(catF), catF, 'account;category;kind;label')
      .map(function (r) { return [r.account, r.category]; }));

    const company = text('books/company.toml') || '';
    const assets = assetsTable(company);

    const wF = 'chain/wallets.csv', tF = 'chain/transfers.csv', pF = 'chain/prices.csv';
    const wallets = text(wF) == null ? [] : csv(text(wF), wF, 'address;label;role');
    const transfers = text(tF) == null ? [] : csv(text(tF), tF, 'chain;tx;date;from;to;asset;amount;entry')
      .map(function (r) {
        if (!QTY.test(r.amount)) throw new ChartsError(tF, r.line, 'malformed quantity ' + JSON.stringify(r.amount));
        return { tx: r.tx, date: date(r.date, tF, r.line), from: r.from, to: r.to, asset: r.asset,
          qty: Number(r.amount), entry: r.entry };
      });
    const prices = text(pF) == null ? [] : csv(text(pF), pF, 'date;asset;eur').map(function (r) {
      return { date: date(r.date, pF, r.line), asset: r.asset, eur: Number(r.eur) };
    });

    const vouchers = new Set(paths.filter(function (p) { return p.startsWith('vouchers/'); })
      .map(function (p) { return p.slice(9); }));

    let results = opts.results;
    if (!results && text('checks/results.json') != null) {
      try { results = JSON.parse(text('checks/results.json')).results; } catch (e) {
        throw new ChartsError('checks/results.json', 0, 'not valid JSON');
      }
    }

    return new Books({
      accounts: accounts, years: years, postings: postings, bank: bank, invoices: invoices, filings: filings,
      assets: assets, vatPeriod: vatPeriod(company), wallets: wallets, transfers: transfers, prices: prices,
      vouchers: vouchers, results: results || [], name: opts.name || '', categories: categories,
    });
  };

  // The result of the viewer's AP.openPackage: { manifest, results, files: Map(path -> { entry, data }) }.
  C.fromPackage = function (pkg) {
    const files = new Map();
    pkg.files.forEach(function (f, p) {
      if (/^(books|chain|checks)\//.test(p)) files.set(p, f.data);
      else if (p.startsWith('vouchers/')) files.set(p, '');
    });
    return C.fromFiles(files, { results: pkg.results, name: pkg.name });
  };

  // ------------------------------------------------------------------ classification (SKR03)

  const num = function (a) { return Number(a); };
  const inRange = function (a, lo, hi) { const n = num(a); return n >= lo && n <= hi; };

  // Profit-and-loss accounts are SKR03 2000 and above; the appropriation of the result is not part of it.
  C.isPnl = function (a) { return num(a) >= 2000 && !inRange(a, 2490, 2499) && !inRange(a, 2860, 2899); };
  C.isIncome = function (a) { return inRange(a, 8000, 8999) || inRange(a, 2700, 2749); };

  // Cost categories, in the stacking order of the chart: the five that carry a small company's year, the rest in
  // "Übrige Kosten". Every expense account falls into exactly one. A package with books/categories.csv names each
  // account's category itself (`pkg`, docs/books-format.md); without it the SKR03 ranges below decide. SKR03
  // 4300-4399 is not one group: 4320 is trade tax, 4360 and 4380 are insurance and dues.
  C.COST_CATEGORIES = [
    { id: 'staff', label: 'Personal und Geschäftsführung', pkg: ['director-pay', 'wages', 'payroll'],
      test: function (a) { return inRange(a, 4100, 4199); } },
    { id: 'subcontract', label: 'Fremdleistungen', pkg: ['subcontractors'],
      test: function (a) { return inRange(a, 3100, 3199); } },
    { id: 'rent', label: 'Miete und Raum', pkg: ['rent'],
      test: function (a) { return inRange(a, 4200, 4299); } },
    { id: 'advice', label: 'Beratung und Abschluss', pkg: ['advisers'],
      test: function (a) { return inRange(a, 4950, 4959); } },
    { id: 'tax', label: 'Steuern vom Einkommen und Ertrag', pkg: ['income-taxes'],
      test: function (a) { return inRange(a, 2200, 2289) || num(a) === 4320; } },
    { id: 'other', label: 'Übrige Kosten', pkg: [], test: function () { return true; } },
  ];
  // The category of an expense account by SKR03 range alone (books without categories.csv).
  C.costCategory = function (a) {
    for (const c of C.COST_CATEGORIES) if (c.test(a)) return c.id;
    return 'other';
  };

  C.INCOME_CATEGORIES = [
    { id: 'revenue', label: 'Umsatzerlöse', test: function (a) { return inRange(a, 8000, 8999); } },
    { id: 'otherIncome', label: 'Sonstige Erträge', test: function () { return true; } },
  ];

  const isCash = function (a) { return inRange(a, 1000, 1299); };

  // ------------------------------------------------------------------ helpers

  const MONTHS = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
  C.MONTHS = MONTHS;
  C.monthLabel = function (key, long) {
    const m = Number(key.slice(5, 7));
    return MONTHS[m - 1] + (long === false ? '' : ' ' + key.slice(0, 4));
  };
  C.monthEnd = function (key) {
    const y = Number(key.slice(0, 4)), m = Number(key.slice(5, 7));
    return key + '-' + String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, '0');
  };
  function uniq(a) { return Array.from(new Set(a)); }

  // ------------------------------------------------------------------ the books

  class Books {
    constructor(d) {
      Object.assign(this, d);
      this.months = [];
      this.years.forEach((y) => { for (let m = 1; m <= 12; m++) this.months.push(y + '-' + String(m).padStart(2, '0')); });
      this.byEntry = new Map();
      this.postings.forEach((p) => {
        if (!this.byEntry.has(p.entry)) this.byEntry.set(p.entry, []);
        this.byEntry.get(p.entry).push(p);
      });
    }

    accountName(a) { return this.accounts.get(a) || a; }

    // The chart's cost category of an expense account: the package's own category (books/categories.csv) when the
    // package has one for the account, else the SKR03 range.
    costCategory(a) {
      const own = this.categories && this.categories.get(a);
      if (own == null) return C.costCategory(a);
      const c = C.COST_CATEGORIES.find(function (k) { return k.pkg.indexOf(own) >= 0; });
      return c ? c.id : 'other';
    }

    // Postings that match a filter: { from, to (ISO dates, inclusive), accounts (predicate), kinds, entries }.
    select(f) {
      return this.postings.filter(function (p) {
        if (f.from && p.date < f.from) return false;
        if (f.to && p.date > f.to) return false;
        if (f.kinds && f.kinds.indexOf(p.kind) < 0) return false;
        if (f.accounts && !f.accounts(p.account)) return false;
        if (f.entries && !f.entries.has(p.entry)) return false;
        return true;
      });
    }

    entriesOf(postings) { return uniq(postings.map(function (p) { return p.entry; })); }

    // All postings of the given entries, in journal order: what a drill-down shows.
    postingsOf(entries) {
      const set = new Set(entries);
      return this.postings.filter(function (p) { return set.has(p.entry); });
    }

    // Income and cost per month, cost split by category. Closing entries (taxes, valuations) fall on 31 December.
    pnlMonthly() {
      const rows = new Map(this.months.map(function (k) {
        const r = { key: k, income: 0, revenue: 0, otherIncome: 0, cost: 0 };
        C.COST_CATEGORIES.forEach(function (c) { r[c.id] = 0; });
        return [k, r];
      }));
      this.postings.forEach((p) => {
        if (p.kind === 'opening' || !C.isPnl(p.account)) return;
        const r = rows.get(p.date.slice(0, 7));
        if (!r) return;
        if (C.isIncome(p.account)) {
          r.income -= p.amount;
          r[C.INCOME_CATEGORIES[0].test(p.account) ? 'revenue' : 'otherIncome'] -= p.amount;
        } else {
          r.cost += p.amount;
          r[this.costCategory(p.account)] += p.amount;
        }
      });
      const out = Array.from(rows.values());
      let cum = 0, year = null;
      out.forEach(function (r) {
        if (r.key.slice(0, 4) !== year) { year = r.key.slice(0, 4); cum = 0; }
        r.result = r.income - r.cost;
        cum += r.result;
        r.cumulative = cum;
      });
      return out;
    }

    // The year's result (Jahresüberschuss or -fehlbetrag, before appropriation), per year.
    resultByYear() {
      const out = {};
      this.years.forEach(function (y) { out[y] = 0; });
      this.postings.forEach(function (p) { if (p.kind !== 'opening' && C.isPnl(p.account)) out[p.year] -= p.amount; });
      return out;
    }

    // The balance of every cash and bank account (SKR03 1000-1299) after each day that moves it.
    cashSeries() {
      const accts = uniq(this.postings.filter(function (p) { return isCash(p.account); }).map(function (p) { return p.account; })).sort();
      const series = accts.map((a) => {
        const points = [];
        let bal = 0;
        this.postings.filter(function (p) { return p.account === a; }).forEach(function (p) {
          // An opening entry restates the previous closing balance; it replaces the running figure.
          if (p.kind === 'opening') bal = 0;
          bal += p.amount;
          const last = points[points.length - 1];
          if (last && last.date === p.date) { last.value = bal; last.entries.push(p.entry); }
          else points.push({ date: p.date, value: bal, entries: [p.entry] });
        });
        points.forEach(function (pt) { pt.entries = uniq(pt.entries); });
        return { id: a, label: this.accountName(a), points: points };
      });
      return series;
    }

    // The crypto side: per asset the quantity in the own wallets over time, its market value on each price date and
    // its book value on the account the company file maps it to.
    cryptoSeries() {
      const own = new Set(this.wallets.filter(function (w) { return w.role === 'own'; })
        .map(function (w) { return w.address.toLowerCase(); }));
      const assetIds = uniq(Object.keys(this.assets).concat(this.transfers.map(function (t) { return t.asset; })));
      return assetIds.map((asset) => {
        const moves = [];
        this.transfers.filter(function (t) { return t.asset === asset; }).forEach(function (t) {
          const inn = own.has(t.to.toLowerCase()), out = own.has(t.from.toLowerCase());
          if (inn === out) return;
          moves.push({ date: t.date, delta: inn ? t.qty : -t.qty, tx: t.tx, entry: t.entry });
        });
        moves.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
        const qty = [];
        let q = 0;
        moves.forEach(function (m) {
          q = Math.round((q + m.delta) * 1e12) / 1e12;
          const last = qty[qty.length - 1];
          if (last && last.date === m.date) { last.value = q; last.moves.push(m); }
          else qty.push({ date: m.date, value: q, moves: [m] });
        });
        const qtyAt = function (d) {
          let v = 0;
          for (const pt of qty) { if (pt.date <= d) v = pt.value; else break; }
          return v;
        };
        const acct = this.assets[asset];
        const book = [];
        if (acct) {
          let bal = 0;
          this.postings.filter(function (p) { return p.account === acct; }).forEach(function (p) {
            if (p.kind === 'opening') bal = 0;
            bal += p.amount;
            const last = book[book.length - 1];
            if (last && last.date === p.date) { last.value = bal; last.entries.push(p.entry); }
            else book.push({ date: p.date, value: bal, entries: [p.entry] });
          });
        }
        const bookAt = function (d) {
          let v = 0;
          for (const pt of book) { if (pt.date <= d) v = pt.value; else break; }
          return v;
        };
        const value = this.prices.filter(function (p) { return p.asset === asset; }).map(function (p) {
          const units = qtyAt(p.date);
          return { date: p.date, price: p.eur, qty: units, value: Math.round(units * p.eur * 100), book: bookAt(p.date) };
        });
        return { id: asset, label: asset, account: acct || null, accountName: acct ? this.accountName(acct) : null,
          qty: qty, value: value, book: book };
      }).filter(function (s) { return s.qty.length || s.book.length; });
    }

    // VAT per return period from the journal's tax codes, next to what was filed for the period.
    vatPeriods() {
      const byMonth = this.vatPeriod === 'month';
      const key = function (d) {
        const m = Number(d.slice(5, 7));
        return d.slice(0, 4) + (byMonth ? '-' + d.slice(5, 7) : '-Q' + Math.ceil(m / 3));
      };
      const periods = new Map();
      this.years.forEach(function (y) {
        const n = byMonth ? 12 : 4;
        for (let i = 1; i <= n; i++) {
          const k = y + (byMonth ? '-' + String(i).padStart(2, '0') : '-Q' + i);
          periods.set(k, { key: k, output: 0, input: 0, due: 0, filed: null, filedDate: null, entries: [] });
        }
      });
      this.postings.forEach(function (p) {
        if (!p.tax) return;
        const r = periods.get(key(p.date));
        if (!r) return;
        if (/USt/.test(p.tax)) r.output -= p.amount; else r.input += p.amount;
        r.entries.push(p.entry);
      });
      this.filings.forEach(function (f) {
        if (f.kind !== 'vat-return' || !periods.has(f.period)) return;
        const r = periods.get(f.period);
        r.filed = f.amount; r.filedDate = f.date;
      });
      return Array.from(periods.values()).map(function (r) {
        r.due = r.output - r.input;
        r.entries = uniq(r.entries);
        r.diff = r.filed == null ? null : r.filed - r.due;
        const y = r.key.slice(0, 4);
        if (byMonth) { r.from = r.key + '-01'; r.to = C.monthEnd(r.key); }
        else {
          const q = Number(r.key.slice(6));
          r.from = y + '-' + String(q * 3 - 2).padStart(2, '0') + '-01';
          r.to = C.monthEnd(y + '-' + String(q * 3).padStart(2, '0'));
        }
        r.label = byMonth ? C.monthLabel(r.key) : 'Q' + r.key.slice(6) + ' ' + y;
        return r;
      });
    }

    // Invoice volume (net) per counterparty and direction within a date range, largest first.
    counterparties(direction, from, to, top) {
      const groups = new Map();
      this.invoices.forEach(function (i) {
        if (i.direction !== direction) return;
        if (from && i.date < from) return;
        if (to && i.date > to) return;
        if (!groups.has(i.counterparty)) groups.set(i.counterparty, { id: i.counterparty, label: i.counterparty, net: 0, gross: 0, count: 0, vouchers: [] });
        const g = groups.get(i.counterparty);
        g.net += i.net; g.gross += i.gross; g.count += 1; g.vouchers.push(i.voucher);
      });
      const all = Array.from(groups.values()).sort(function (a, b) { return b.net - a.net || (a.label < b.label ? -1 : 1); });
      const n = top || 6;
      if (all.length <= n) return all;
      const rest = all.slice(n - 1);
      const other = { id: '__other', label: 'Übrige (' + rest.length + ')', net: 0, gross: 0, count: 0, vouchers: [], other: true };
      rest.forEach(function (g) { other.net += g.net; other.gross += g.gross; other.count += g.count; other.vouchers = other.vouchers.concat(g.vouchers); });
      return all.slice(0, n - 1).concat([other]);
    }

    entriesForVouchers(vouchers) {
      const set = new Set(vouchers);
      return this.entriesOf(this.postings.filter(function (p) { return set.has(p.voucher); }));
    }

    // Per month: entries that name a voucher present in the package, name one that is absent, or name none.
    voucherCoverage() {
      const rows = new Map(this.months.map(function (k) { return [k, { key: k, present: [], missing: [], none: [] }]; }));
      const seen = new Set();
      this.postings.forEach((p) => {
        if (seen.has(p.entry) || (p.kind !== 'booking' && p.kind !== 'closing')) return;
        seen.add(p.entry);
        const r = rows.get(p.date.slice(0, 7));
        if (!r) return;
        if (!p.voucher) r.none.push(p.entry);
        else if (this.vouchers.has(p.voucher.toLowerCase() + '.html') || this.vouchers.has(p.voucher.toLowerCase() + '.txt') || this.vouchers.has(p.voucher.toLowerCase())) r.present.push(p.entry);
        else r.missing.push(p.entry);
      });
      return Array.from(rows.values());
    }

    // Check results per rule and year: the worst verdict of each cell, with the results behind it.
    checkMatrix() {
      const cols = uniq(this.results.map(function (r) { return r.year; })).sort(function (a, b) {
        if (a === null) return 1;
        if (b === null) return -1;
        return a - b;
      });
      const rules = uniq(this.results.map(function (r) { return r.rule; })).sort();
      const rank = { FAIL: 3, PASS: 2, 'N-A': 1 };
      const cells = new Map();
      this.results.forEach(function (r) {
        const k = r.rule + '|' + r.year;
        if (!cells.has(k)) cells.set(k, { rule: r.rule, year: r.year, verdict: r.verdict, results: [] });
        const c = cells.get(k);
        c.results.push(r);
        if (rank[r.verdict] > rank[c.verdict]) c.verdict = r.verdict;
      });
      return { columns: cols, rules: rules, cell: function (rule, year) { return cells.get(rule + '|' + year) || null; } };
    }

    // Entry ids named in check results (statement or evidence), as far as the journal knows them.
    entriesInResults(results) {
      const out = [];
      results.forEach((r) => {
        const textAll = r.statement + ' ' + (r.evidence || []).map(function (e) { return e.text; }).join(' ');
        (textAll.match(/\b\d{4}-\d{4}\b/g) || []).forEach((id) => { if (this.byEntry.has(id)) out.push(id); });
      });
      return uniq(out);
    }

    // Per year and month the cumulative income, cost and result: the lines of year against year.
    yearOverYear() {
      const pnl = this.pnlMonthly();
      return this.years.map(function (y) {
        const rows = pnl.filter(function (r) { return r.key.startsWith(y + '-'); });
        let inc = 0, cost = 0;
        return { year: y, months: rows.map(function (r) {
          inc += r.income; cost += r.cost;
          return { key: r.key, month: Number(r.key.slice(5, 7)), income: inc, cost: cost, result: inc - cost,
            mIncome: r.income, mCost: r.cost, mResult: r.result };
        }) };
      });
    }

    // Key figures of one year, with the previous year's for comparison.
    keyFigures(year) {
      const res = this.resultByYear();
      const pnl = this.pnlMonthly().filter(function (r) { return r.key.startsWith(year + '-'); });
      const sum = function (k) { return pnl.reduce(function (s, r) { return s + r[k]; }, 0); };
      const cash = this.cashSeries();
      const end = year + '-12-31';
      const cashEnd = cash.reduce(function (s, ser) {
        let v = 0;
        ser.points.forEach(function (pt) { if (pt.date <= end) v = pt.value; });
        return s + v;
      }, 0);
      const cov = this.voucherCoverage().filter(function (r) { return r.key.startsWith(year + '-'); });
      const present = cov.reduce(function (s, r) { return s + r.present.length; }, 0);
      const total = cov.reduce(function (s, r) { return s + r.present.length + r.missing.length + r.none.length; }, 0);
      const yr = this.results.filter(function (r) { return r.year === year || r.year === null; });
      return {
        year: year, income: sum('income'), cost: sum('cost'), result: res[year], cash: cashEnd,
        coverage: total ? present / total : null, entries: total,
        fails: yr.filter(function (r) { return r.verdict === 'FAIL'; }).length,
        checks: yr.length,
      };
    }
  }
  C.Books = Books;
})(window.APCharts = window.APCharts || {});
