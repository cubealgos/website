// SPDX-License-Identifier: Apache-2.0
// The package's books as a model in memory: the journal of every year, the chart of accounts, invoices, bank lines,
// vouchers and chain transfers (docs/books-format.md), with the key figures the application shows. Read by column
// name, so a column added later does not break it; a package without readable books gets {ok: false, reason}.
// Amounts are integer cents. Nothing here touches the network or the DOM.
(function (AP) {
  'use strict';

  const dec = new TextDecoder('utf-8');

  // ------------------------------------------------------------------ number and date formats (German)

  const money = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const whole = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 0 });
  AP.eur = function (cents) { return money.format(cents / 100); };
  AP.eurShort = function (cents) {
    const v = cents / 100;
    if (Math.abs(v) >= 1e6) return money.format(v / 1e6).replace(/,\d\d$/, function (m) { return m.slice(0, 2); }) + ' Mio.';
    return whole.format(Math.round(v));
  };
  AP.num = function (n) { return whole.format(n); };
  AP.date = function (iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
    return m ? m[3] + '.' + m[2] + '.' + m[1] : (iso || '');
  };
  AP.monthName = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];

  // '1234.56' or '-0.50' to cents; NaN when malformed.
  function cents(s) {
    const m = /^(-?)(\d+)(?:\.(\d{1,2}))?$/.exec(String(s).trim());
    if (!m) return NaN;
    const c = parseInt(m[2], 10) * 100 + parseInt((m[3] || '0').padEnd(2, '0'), 10);
    return m[1] ? -c : c;
  }
  AP.cents = cents;

  // ------------------------------------------------------------------ CSV of the books

  // {header: [...], rows: [{col: value}], comments: [...]} or null when the file is absent.
  function table(pkg, path) {
    const f = pkg.files.get(path);
    if (!f) return null;
    const lines = dec.decode(f.data).replace(/^\uFEFF/, '').split(/\r?\n/);
    const comments = [];
    while (lines.length && lines[0].startsWith('#')) comments.push(lines.shift());
    const body = lines.filter(function (l) { return !l.startsWith('#'); }).join('\n');
    const head = lines[0] || '';
    const sep = head.split(';').length >= head.split(',').length ? ';' : ',';
    const rows = AP.parseCsv(body, sep).filter(function (r) { return r.length > 1 || r[0] !== ''; });
    if (!rows.length) return { header: [], rows: [], comments: comments };
    const header = rows[0].map(function (c) { return c.trim(); });
    return {
      header: header, comments: comments,
      rows: rows.slice(1).map(function (r, i) {
        const o = { _line: i + 2 + comments.length };
        header.forEach(function (k, j) { o[k] = r[j] === undefined ? '' : r[j]; });
        return o;
      }),
    };
  }
  AP.booksTable = table;

  const has = function (t, cols) { return t && cols.every(function (c) { return t.header.includes(c); }); };

  // The few TOML values the application reads: [section] key = "string" | number | true/false | ["a", "b"].
  function toml(pkg, path) {
    const f = pkg.files.get(path);
    const out = {};
    if (!f) return out;
    let sec = out;
    for (const raw of dec.decode(f.data).split(/\r?\n/)) {
      const line = raw.replace(/\s+#.*$/, '').trim();
      if (!line || line.startsWith('#')) continue;
      let m;
      if ((m = /^\[([\w.-]+)\]$/.exec(line))) { sec = out[m[1]] = out[m[1]] || {}; continue; }
      if ((m = /^([\w-]+)\s*=\s*(.+)$/.exec(line))) {
        const v = m[2].trim();
        let val = v;
        if (/^".*"$/.test(v)) val = v.slice(1, -1);
        else if (v === 'true' || v === 'false') val = v === 'true';
        else if (/^-?\d+(\.\d+)?$/.test(v)) val = Number(v);
        else if (/^\[.*\]$/.test(v)) val = (v.slice(1, -1).match(/"[^"]*"/g) || []).map(function (s) { return s.slice(1, -1); });
        sec[m[1]] = val;
      }
    }
    return out;
  }

  // ------------------------------------------------------------------ SKR03 classes

  // Profit-and-loss accounts are 2000-8999 (classes 2, 3, 4, 8 used here); 2490-2499 appropriate the result and
  // 2860-2869 carry it forward, so neither changes the result. Below 2000: balance sheet.
  const isPL = function (a) { const n = +a; return n >= 2000 && n < 9000 && !(n >= 2490 && n <= 2499) && !(n >= 2860 && n <= 2869); };
  const isRevenue = function (a) { const n = +a; return n >= 8000 && n < 9000; };
  const isEquity = function (a) { const n = +a; return n >= 800 && n < 900; };
  const isCash = function (a) { const n = +a; return n >= 1000 && n < 1300; };
  AP.accountClass = function (a) {
    const n = +a;
    if (n < 800) return 'Anlagevermögen';
    if (n < 900) return 'Eigenkapital';
    if (n < 1000) return 'Rückstellungen und Verbindlichkeiten';
    if (n < 1300) return 'Kasse und Bank';
    if (n < 1400) return 'Wertpapiere und Kryptowerte';
    if (n < 1600) return 'Forderungen und Vorsteuer';
    if (n < 2000) return 'Verbindlichkeiten und Steuern';
    if (n >= 2490 && n <= 2499) return 'Ergebnisverwendung';
    if (n < 3000) return 'Neutrale Erträge und Aufwendungen';
    if (n < 4000) return 'Wareneingang';
    if (n < 8000) return 'Betriebliche Aufwendungen';
    if (n < 9000) return 'Erlöse';
    return 'Vortrags- und statistische Konten';
  };
  AP.isPL = isPL;

  // ------------------------------------------------------------------ the model

  AP.loadBooks = function (pkg) {
    const years = (pkg.manifest.years || []).slice().sort();
    const journals = {};
    for (const y of years) {
      const t = table(pkg, 'books/journal-' + y + '.csv');
      if (!t) return { ok: false, reason: 'Das Paket enthält kein Journal für ' + y + ' (books/journal-' + y + '.csv).' };
      if (!has(t, ['entry', 'date', 'kind', 'voucher', 'account', 'amount'])) {
        return { ok: false, reason: 'books/journal-' + y + '.csv folgt nicht dem Bücherformat (Kopfzeile ' +
          t.header.join(';') + ').' };
      }
      journals[y] = t;
    }
    if (!years.length) return { ok: false, reason: 'Das Manifest nennt keine Geschäftsjahre.' };

    const accounts = new Map();
    const at = table(pkg, 'books/accounts.csv');
    if (has(at, ['account', 'name'])) at.rows.forEach(function (r) { accounts.set(r.account, r.name); });
    const company = toml(pkg, 'books/company.toml');

    // Vouchers: the package keeps them as vouchers/<id in lower case>.<ext>.
    const voucherFiles = new Map();
    for (const p of pkg.files.keys()) {
      const m = /^vouchers\/(?:\d{4}\/)?([^/]+)\.(txt|pdf|html|md|png|svg|json|csv)$/.exec(p);
      if (m) voucherFiles.set(m[1].toLowerCase(), p);
    }

    const postings = [];
    const entries = new Map();
    for (const y of years) {
      for (const r of journals[y].rows) {
        const amount = cents(r.amount);
        const p = {
          year: y, entry: r.entry, date: r.date, kind: r.kind, voucher: r.voucher || '', account: r.account,
          amount: isNaN(amount) ? 0 : amount, tax: r.tax || '', text: r.text || '', line: r._line,
          extra: r,
        };
        postings.push(p);
        let e = entries.get(p.entry);
        if (!e) {
          e = { id: p.entry, year: y, date: p.date, kind: p.kind, voucher: p.voucher, text: p.text, postings: [], sum: 0,
            debit: 0 };
          entries.set(p.entry, e);
        }
        e.postings.push(p);
        e.sum += p.amount;
        if (p.amount > 0) e.debit += p.amount;
        if (!accounts.has(p.account)) accounts.set(p.account, 'Konto ' + p.account);
      }
    }
    entries.forEach(function (e) {
      e.accounts = Array.from(new Set(e.postings.map(function (p) { return p.account; })));
      e.voucherPath = e.voucher ? voucherFiles.get(e.voucher.toLowerCase()) || null : null;
    });

    // Invoices, bank lines, chain transfers and wallets, each where present and in the format.
    const inv = table(pkg, 'books/invoices.csv');
    const invoices = new Map();
    if (has(inv, ['voucher', 'date', 'direction', 'counterparty', 'net', 'gross'])) {
      inv.rows.forEach(function (r) {
        invoices.set(r.voucher, { voucher: r.voucher, date: r.date, direction: r.direction, counterparty: r.counterparty,
          net: cents(r.net), vat: cents(r.vat || '0'), gross: cents(r.gross), rate: r.rate, item: r.item || '',
          reverseCharge: r.reverse_charge === 'yes', due: r.due || '', country: r.country || '' });
      });
    }
    const bank = [];
    for (const y of years) {
      const b = table(pkg, 'books/bank-' + y + '.csv');
      if (has(b, ['date', 'entry', 'amount'])) {
        b.rows.forEach(function (r) {
          bank.push({ year: y, date: r.date, entry: r.entry, counterparty: r.counterparty || '', iban: r.iban || '',
            purpose: r.purpose || '', amount: cents(r.amount), balance: cents(r.balance || '0') });
        });
      }
    }
    const wallets = new Map();
    const wt = table(pkg, 'chain/wallets.csv');
    if (has(wt, ['address', 'label', 'role'])) wt.rows.forEach(function (r) { wallets.set(r.address.toLowerCase(), r); });
    const transfers = [];
    for (const p of pkg.files.keys()) {
      if (!/^chain\/transfers(-\d{4})?\.csv$/.test(p)) continue;
      const t = table(pkg, p);
      if (has(t, ['tx', 'date', 'from', 'to', 'asset', 'amount'])) {
        t.rows.forEach(function (r) {
          transfers.push({ chain: r.chain || '', tx: r.tx, date: r.date, from: r.from, to: r.to, asset: r.asset,
            amount: r.amount, entry: r.entry || '', path: p });
        });
      }
    }

    const model = {
      ok: true, years: years, accounts: accounts, company: company, entries: entries, postings: postings,
      invoices: invoices, bank: bank, transfers: transfers, wallets: wallets, voucherFiles: voucherFiles,
      byYear: {},
    };
    for (const y of years) model.byYear[y] = figures(model, y);
    return model;
  };

  // The key figures of one year, from its journal alone.
  function figures(model, y) {
    const balances = new Map();
    const opening = new Map();
    const mine = model.postings.filter(function (p) { return p.year === y; });
    for (const p of mine) {
      balances.set(p.account, (balances.get(p.account) || 0) + p.amount);
      if (p.kind === 'opening') opening.set(p.account, (opening.get(p.account) || 0) + p.amount);
    }
    // An account of the result is an expense when its year balance is a debit, other income when a credit.
    const expense = function (a) { return isPL(a) && !isRevenue(a) && (balances.get(a) || 0) >= 0; };
    const monthly = [];
    for (let i = 0; i < 12; i++) monthly.push({ month: i + 1, revenue: 0, expenses: 0, income: 0, byAccount: new Map() });
    for (const p of mine) {
      if (!isPL(p.account)) continue;
      const m = monthly[Math.max(0, Math.min(11, parseInt(p.date.slice(5, 7), 10) - 1))];
      if (isRevenue(p.account)) m.revenue -= p.amount;
      else if (expense(p.account)) m.expenses += p.amount;
      else m.income -= p.amount;
      m.byAccount.set(p.account, (m.byAccount.get(p.account) || 0) + p.amount);
    }
    let revenue = 0, expenses = 0, otherIncome = 0, equity = 0, cash = 0, crypto = 0;
    const assetAccounts = new Set(Object.values(model.company.assets || {}).map(String));
    balances.forEach(function (b, a) {
      if (isRevenue(a)) revenue -= b;
      else if (expense(a)) expenses += b;
      else if (isPL(a)) otherIncome -= b;
      if (isEquity(a) || +a >= 2000) equity -= b;
      if (isCash(a)) cash += b;
      if (assetAccounts.has(a)) crypto += b;
    });
    const entries = Array.from(model.entries.values()).filter(function (e) { return e.year === y; });
    return {
      year: y, balances: balances, opening: opening, monthly: monthly, revenue: revenue, expenses: expenses,
      otherIncome: otherIncome, result: revenue + otherIncome - expenses, equity: equity, cash: cash, crypto: crypto,
      entries: entries.length, bookings: entries.filter(function (e) { return e.kind === 'booking'; }).length,
      unbalanced: entries.filter(function (e) { return e.sum !== 0; }).map(function (e) { return e.id; }),
    };
  }

  // The postings of one account in one year, in journal order, with the running balance after each.
  AP.ledger = function (model, account, year) {
    let run = 0;
    return model.postings.filter(function (p) { return p.account === account && (!year || p.year === year); })
      .map(function (p) { run += p.amount; return { p: p, balance: run }; });
  };

  // Every reference a finding's text makes into the books: entry ids, voucher ids, transaction hashes and accounts.
  AP.references = function (model, text) {
    const s = String(text);
    const out = { entries: [], vouchers: [], txs: [], files: [] };
    const add = function (list, v) { if (!list.includes(v)) list.push(v); };
    (s.match(/\b\d{4}-\d{4}\b/g) || []).forEach(function (id) { if (model && model.entries.has(id)) add(out.entries, id); });
    (s.match(/\b[A-Z]{2,3}-\d{4}-\d{2,3}\b/gi) || []).forEach(function (v) { add(out.vouchers, v.toUpperCase()); });
    (s.match(/0x[0-9a-fA-F]{60,64}\b/g) || []).forEach(function (t) { add(out.txs, t); });
    return out;
  };
})(window.AP = window.AP || {});
