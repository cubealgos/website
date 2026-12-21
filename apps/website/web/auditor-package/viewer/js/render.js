// SPDX-License-Identifier: Apache-2.0
// Rendering of package content into DOM nodes. Package text only ever enters the page as text nodes or as
// sanitised HTML inside a sandboxed frame without scripts; images enter as blob: URLs of verified package bytes.
(function (AP) {
  'use strict';

  // ------------------------------------------------------------------ DOM helpers

  function h(tag, attrs) {
    const el = document.createElement(tag);
    for (const k in (attrs || {})) {
      const v = attrs[k];
      if (v === null || v === undefined || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (let i = 2; i < arguments.length; i++) append(el, arguments[i]);
    return el;
  }
  function append(el, c) {
    if (c === null || c === undefined || c === false) return;
    if (Array.isArray(c)) { c.forEach(function (x) { append(el, x); }); return; }
    el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
  }
  AP.h = h;

  const urls = [];
  AP.blobUrl = function (data, type) {
    const u = URL.createObjectURL(new Blob([data], { type: type }));
    urls.push(u);
    return u;
  };
  AP.revokeAll = function () { while (urls.length) URL.revokeObjectURL(urls.pop()); };

  const text = function (v) { return Array.isArray(v) ? v.join('') : (typeof v === 'string' ? v : ''); };
  AP.joinSource = text;

  AP.extOf = function (path) {
    const name = path.split('/').pop();
    return name.includes('.') ? name.slice(name.lastIndexOf('.')).toLowerCase() : '';
  };
  const IMAGE_TYPES = { '.png': 'image/png', '.svg': 'image/svg+xml' };

  AP.formatBytes = function (n) {
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(1).replace('.', ',') + ' KiB';
    return (n / 1024 / 1024).toFixed(1).replace('.', ',') + ' MiB';
  };

  // ------------------------------------------------------------------ long hashes

  // A transaction hash (0x...) or a SHA-256 runs past the edge of a phone. It is shown as its start and end; the title
  // holds the whole value, and a tap (or Enter) on the button shows it in full, broken across lines.
  const HASH = /0x[0-9a-fA-F]{20,}|\b[0-9a-fA-F]{40,}\b/g;
  AP.shortHash = function (v) { return v.slice(0, v.startsWith('0x') ? 8 : 6) + '…' + v.slice(-6); };
  AP.hashButton = function (v) {
    return h('button', { type: 'button', class: 'hash', title: v, 'aria-label': v, 'aria-expanded': 'false',
      'data-full': v, text: AP.shortHash(v) });
  };
  AP.toggleHash = function (btn) {
    const open = btn.getAttribute('aria-expanded') !== 'true';
    btn.setAttribute('aria-expanded', String(open));
    btn.textContent = open ? btn.dataset.full : AP.shortHash(btn.dataset.full);
  };
  // Text with every long hash in it shortened: as a button, or (inside a link, where no button may sit) as a span
  // with the whole value in its title.
  // Amounts in a check's own words read like the rest of the viewer: "47.215,00 EUR" becomes "47.215,00 €", and the
  // number never parts from its unit at a line break.
  AP.prose = function (s) { return String(s).replace(/(\d) EUR\b/g, '$1\u00a0€'); };
  AP.hashText = function (s, inLink) {
    const str = AP.prose(s);
    const frag = document.createDocumentFragment();
    let last = 0;
    let m;
    HASH.lastIndex = 0;
    while ((m = HASH.exec(str))) {
      if (m.index > last) frag.appendChild(document.createTextNode(str.slice(last, m.index)));
      frag.appendChild(inLink ? h('span', { class: 'hash-short', title: m[0], text: AP.shortHash(m[0]) })
        : AP.hashButton(m[0]));
      last = HASH.lastIndex;
    }
    if (last < str.length) frag.appendChild(document.createTextNode(str.slice(last)));
    return frag;
  };

  // ------------------------------------------------------------------ links and paths inside the package

  // Resolve a relative reference from a file inside the package; null for anything outside it.
  AP.resolvePath = function (fromPath, ref) {
    if (/^[a-z][a-z0-9+.-]*:/i.test(ref) || ref.startsWith('//') || ref.startsWith('#')) return null;
    let clean = ref.split('#')[0].split('?')[0];
    try { clean = decodeURIComponent(clean); } catch (e) { return null; }
    const parts = clean.startsWith('/') ? [] : fromPath.split('/').slice(0, -1);
    for (const seg of clean.split('/')) {
      if (seg === '' || seg === '.') continue;
      if (seg === '..') { if (!parts.length) return null; parts.pop(); } else parts.push(seg);
    }
    return parts.join('/');
  };

  AP.fileHref = function (ctx, path) {
    const section = ctx.pkg.manifest.sections.find(function (s) { return s.notebook === path; });
    return section ? '#/section/' + section.id : '#/file/' + path;
  };

  // ------------------------------------------------------------------ Python highlighting

  const KEYWORDS = new Set(('False None True and as assert async await break class continue def del elif else ' +
    'except finally for from global if import in is lambda nonlocal not or pass raise return try while with ' +
    'yield match case').split(' '));
  const BUILTINS = new Set(('print len range open sum min max sorted list dict set tuple str int float bool ' +
    'enumerate zip map filter isinstance repr round abs any all iter next type super object Path').split(' '));
  const PY = new RegExp([
    '(#[^\\n]*)',
    '((?:[rRbBuUfF]{1,2})?(?:\'\'\'[\\s\\S]*?\'\'\'|"""[\\s\\S]*?"""|\'(?:\\\\.|[^\'\\\\\\n])*\'|"(?:\\\\.|[^"\\\\\\n])*"))',
    '\\b(0[xXoObB][0-9a-fA-F_]+|\\d[\\d_]*(?:\\.\\d+)?(?:[eE][+-]?\\d+)?j?)\\b',
    '(@[A-Za-z_][\\w.]*)',
    '\\b([A-Za-z_]\\w*)\\b',
  ].join('|'), 'g');

  AP.highlight = function (src, lang) {
    const frag = document.createDocumentFragment();
    lang = (lang || '').toLowerCase();
    if (lang && lang !== 'python' && lang !== 'py' && lang !== 'ipython3' && lang !== 'ipython') {
      if (lang === 'sh' || lang === 'bash' || lang === 'shell') {
        src.split(/(#[^\n]*)/).forEach(function (part, i) {
          frag.appendChild(i % 2 ? h('span', { class: 'tok-comment', text: part }) : document.createTextNode(part));
        });
      } else frag.appendChild(document.createTextNode(src));
      return frag;
    }
    let last = 0;
    PY.lastIndex = 0;
    let m;
    while ((m = PY.exec(src))) {
      if (m.index > last) frag.appendChild(document.createTextNode(src.slice(last, m.index)));
      let cls = null;
      if (m[1]) cls = 'tok-comment';
      else if (m[2]) cls = 'tok-string';
      else if (m[3]) cls = 'tok-number';
      else if (m[4]) cls = 'tok-decorator';
      else if (KEYWORDS.has(m[5])) cls = 'tok-keyword';
      else if (BUILTINS.has(m[5])) cls = 'tok-builtin';
      frag.appendChild(cls ? h('span', { class: cls, text: m[0] }) : document.createTextNode(m[0]));
      last = PY.lastIndex;
    }
    if (last < src.length) frag.appendChild(document.createTextNode(src.slice(last)));
    return frag;
  };

  // ------------------------------------------------------------------ Markdown, without raw HTML

  function inline(src, ctx) {
    const frag = document.createDocumentFragment();
    let buf = '';
    const inLink = !!(ctx && ctx.inLink);
    const flush = function () { if (buf) { frag.appendChild(AP.hashText(buf, inLink)); buf = ''; } };
    let i = 0;
    while (i < src.length) {
      const c = src[i];
      const rest = src.slice(i);
      let m;
      if (c === '\\' && i + 1 < src.length && /[\\`*_{}\[\]()#+\-.!|<>~]/.test(src[i + 1])) {
        buf += src[i + 1]; i += 2; continue;
      }
      if (c === '`' && (m = /^(`+)([\s\S]*?[^`])\1(?!`)/.exec(rest))) {
        flush(); frag.appendChild(h('code', null, AP.hashText(m[2].trim(), inLink))); i += m[0].length; continue;
      }
      if (c === '!' && (m = /^!\[([^\]]*)\]\(\s*<?([^)\s>]*)>?(?:\s+"[^"]*")?\s*\)/.exec(rest))) {
        flush(); frag.appendChild(image(m[2], m[1], ctx)); i += m[0].length; continue;
      }
      if (c === '[' && (m = /^\[((?:[^\[\]]|\[[^\]]*\])*)\]\(\s*<?([^)\s>]*)>?(?:\s+"[^"]*")?\s*\)/.exec(rest))) {
        flush(); frag.appendChild(link(m[2], m[1], ctx)); i += m[0].length; continue;
      }
      if ((c === '*' || c === '_') && (m = /^(\*\*|__)(?=\S)([\s\S]*?\S)\1/.exec(rest))) {
        flush(); frag.appendChild(h('strong', null, inline(m[2], ctx))); i += m[0].length; continue;
      }
      if ((c === '*' || c === '_') && (m = /^(\*|_)(?=\S)([\s\S]*?\S)\1(?![\w*])/.exec(rest)) &&
          !(c === '_' && /\w/.test(src[i - 1] || ''))) {
        flush(); frag.appendChild(h('em', null, inline(m[2], ctx))); i += m[0].length; continue;
      }
      if (c === '~' && (m = /^~~(?=\S)([\s\S]*?\S)~~/.exec(rest))) {
        flush(); frag.appendChild(h('del', null, inline(m[1], ctx))); i += m[0].length; continue;
      }
      if (c === '<' && (m = /^<((?:https?|mailto):[^>\s]+)>/.exec(rest))) {
        flush(); frag.appendChild(link(m[1], m[1], ctx)); i += m[0].length; continue;
      }
      if (c === '\n') {
        if (/ {2,}$/.test(buf)) { buf = buf.replace(/ +$/, ''); flush(); frag.appendChild(h('br')); }
        else buf += ' ';
        i++; continue;
      }
      buf += c; i++;
    }
    flush();
    return frag;
  }

  function image(ref, alt, ctx) {
    const path = ctx && ctx.from ? AP.resolvePath(ctx.from, ref) : null;
    const file = path && ctx.pkg.files.get(path);
    const type = path && IMAGE_TYPES[AP.extOf(path)];
    if (file && type) {
      return h('a', { href: AP.fileHref(ctx, path), class: 'md-image' },
        h('img', { src: AP.blobUrl(file.data, type), alt: alt }));
    }
    return h('span', { class: 'blocked', title: ref },
      'Bild nicht geladen' + (alt ? ': ' + alt : ''), h('span', { class: 'blocked-ref', text: ref }));
  }

  function link(ref, label, ctx) {
    const path = ctx && ctx.from ? AP.resolvePath(ctx.from, ref) : null;
    const lctx = Object.assign({}, ctx, { inLink: true });
    if (path && ctx.pkg.files.has(path)) return h('a', { href: AP.fileHref(ctx, path) }, inline(label, lctx));
    if (ref.startsWith('#') || !ref) return h('span', null, inline(label, ctx));
    // Links out of the package are shown, never followed from here.
    return h('span', { class: 'ext-link', title: 'Externer Verweis, nicht geöffnet' }, inline(label, ctx),
      h('span', { class: 'ext-ref', text: ref }));
  }

  const RE = {
    fence: /^ {0,3}(`{3,}|~{3,})\s*([\w+-]*)/,
    heading: /^ {0,3}(#{1,6})(?:\s+(.*?))?\s*#*\s*$/,
    hr: /^ {0,3}([-*_])(\s*\1){2,}\s*$/,
    quote: /^ {0,3}> ?/,
    item: /^( {0,3})([-*+]|\d{1,9}[.)])(\s+|$)/,
    tableSep: /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/,
    indented: /^( {4}|\t)/,
  };
  const startsBlock = function (l) {
    return RE.fence.test(l) || RE.heading.test(l) || RE.hr.test(l) || RE.quote.test(l) || RE.item.test(l);
  };
  const cells = function (line) {
    return line.trim().replace(/^\|/, '').replace(/\|$/, '').split(/(?<!\\)\|/).map(function (c) {
      return c.trim().replace(/\\\|/g, '|');
    });
  };

  function blocks(lines, ctx) {
    const frag = document.createDocumentFragment();
    let i = 0;
    while (i < lines.length) {
      const line = lines[i];
      let m;
      if (!line.trim()) { i++; continue; }
      if ((m = RE.fence.exec(line))) {
        const fence = m[1];
        const body = [];
        i++;
        while (i < lines.length && !lines[i].trim().startsWith(fence)) body.push(lines[i++]);
        i++;
        frag.appendChild(h('pre', { class: 'code' }, h('code', null, AP.highlight(body.join('\n'), m[2] || 'text'))));
        continue;
      }
      if ((m = RE.heading.exec(line))) {
        frag.appendChild(h('h' + m[1].length, null, inline(m[2] || '', ctx)));
        i++; continue;
      }
      if (RE.hr.test(line)) { frag.appendChild(h('hr')); i++; continue; }
      if (RE.quote.test(line)) {
        const body = [];
        while (i < lines.length && lines[i].trim() && (RE.quote.test(lines[i]) || !startsBlock(lines[i]))) {
          body.push(lines[i++].replace(RE.quote, ''));
        }
        frag.appendChild(h('blockquote', null, blocks(body, ctx)));
        continue;
      }
      if ((m = RE.item.exec(line))) {
        const ordered = /\d/.test(m[2]);
        const list = h(ordered ? 'ol' : 'ul');
        if (ordered && parseInt(m[2], 10) !== 1) list.setAttribute('start', String(parseInt(m[2], 10)));
        while (i < lines.length && (m = RE.item.exec(lines[i])) && /\d/.test(m[2]) === ordered) {
          const indent = m[0].length;
          const body = [lines[i].slice(indent)];
          i++;
          while (i < lines.length) {
            const l = lines[i];
            if (!l.trim()) {
              if (i + 1 < lines.length && /^\s{2,}\S/.test(lines[i + 1])) { body.push(''); i++; continue; }
              break;
            }
            if (/^\s{2,}/.test(l)) { body.push(l.replace(new RegExp('^\\s{1,' + indent + '}'), '')); i++; continue; }
            if (startsBlock(l)) break;
            body.push(l); i++;
          }
          const li = h('li');
          const nested = body.some(function (b) { return startsBlock(b); }) || body.includes('');
          li.appendChild(nested ? blocks(body, ctx) : inline(body.join('\n'), ctx));
          list.appendChild(li);
        }
        frag.appendChild(list);
        continue;
      }
      if (line.includes('|') && i + 1 < lines.length && RE.tableSep.test(lines[i + 1]) &&
          lines[i + 1].includes('-')) {
        const head = cells(line);
        const aligns = cells(lines[i + 1]).map(function (c) {
          return /^:-+:$/.test(c) ? 'center' : /-:$/.test(c) ? 'right' : null;
        });
        const tbody = h('tbody');
        i += 2;
        while (i < lines.length && lines[i].trim() && lines[i].includes('|')) {
          const row = cells(lines[i++]);
          tbody.appendChild(h('tr', null, head.map(function (_, k) {
            return h('td', { class: aligns[k] ? 'align-' + aligns[k] : null }, inline(row[k] || '', ctx));
          })));
        }
        frag.appendChild(h('div', { class: 'table-wrap' }, h('table', { class: 'md-table' },
          h('thead', null, h('tr', null, head.map(function (c, k) {
            return h('th', { class: aligns[k] ? 'align-' + aligns[k] : null }, inline(c, ctx));
          }))), tbody)));
        continue;
      }
      if (RE.indented.test(line)) {
        const body = [];
        while (i < lines.length && (RE.indented.test(lines[i]) || !lines[i].trim())) {
          body.push(lines[i++].replace(RE.indented, ''));
        }
        while (body.length && !body[body.length - 1].trim()) body.pop();
        frag.appendChild(h('pre', { class: 'code' }, h('code', { text: body.join('\n') })));
        continue;
      }
      const para = [];
      while (i < lines.length && lines[i].trim() && !(para.length && startsBlock(lines[i]))) para.push(lines[i++]);
      frag.appendChild(h('p', null, inline(para.join('\n'), ctx)));
    }
    return frag;
  }

  // ctx: {pkg, from: the package path the text came from} so relative links and images resolve.
  AP.markdown = function (src, ctx) {
    return h('div', { class: 'md' }, blocks(String(src).replace(/\r\n?/g, '\n').split('\n'), ctx));
  };

  // ------------------------------------------------------------------ HTML, sanitised, in a sandboxed frame

  const DROP = 'script,noscript,iframe,frame,frameset,object,embed,applet,link,meta,base,portal,audio,video,' +
    'source,track,template,form,input,button,select,textarea';
  const URL_ATTRS = ['src', 'srcset', 'href', 'xlink:href', 'action', 'formaction', 'poster', 'background', 'data',
    'lowsrc', 'ping', 'cite', 'longdesc', 'usemap', 'manifest', 'codebase', 'dynsrc'];
  const FRAME_CSP = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; form-action 'none'";
  const FRAME_STYLE = 'html{color-scheme:light}body{margin:12px;font:14px/1.5 system-ui,sans-serif;color:#16181D;' +
    'background:#FBFBFC}table{border-collapse:collapse}th,td{border-bottom:1px solid #CDD0D6;padding:4px 10px;' +
    'text-align:left}th{font-weight:600}';
  const cssUrls = function (s) {
    return s.replace(/@import[^;]*;?/gi, '').replace(/url\s*\(([^)]*)\)/gi, function (all, inner) {
      return /^\s*['"]?data:image\//i.test(inner) ? all : 'none';
    }).replace(/image-set\s*\(/gi, '(').replace(/expression\s*\(/gi, '(');
  };

  // Parse into a template's inert content (no browsing context: nothing loads, no handler fires), strip every
  // script, handler and outside reference, and return the serialised result.
  AP.sanitizeHtml = function (html) {
    // Handler attributes are renamed before parsing too: an inert image may still fire its error event.
    let src = String(html);
    for (let prev = ''; prev !== src;) {
      prev = src;
      src = src.replace(/(<[^>]*?[\s/"'])on([a-z]+\s*=)/gi, '$1data-blocked-on$2');
    }
    const t = document.createElement('template');
    t.innerHTML = src;
    const root = t.content;
    root.querySelectorAll(DROP).forEach(function (el) { el.remove(); });
    root.querySelectorAll('*').forEach(function (el) {
      for (const attr of Array.from(el.attributes)) {
        const name = attr.name.toLowerCase();
        const value = attr.value.trim();
        if (name.startsWith('on') || name.startsWith('data-blocked-on') || name === 'srcdoc' || name === 'formaction' || name === 'http-equiv') {
          el.removeAttribute(attr.name);
        } else if (URL_ATTRS.includes(name) || name.endsWith(':href')) {
          const keep = name === 'src' && el.localName === 'img' && /^data:image\/(png|gif|jpeg|webp);/i.test(value);
          if (!keep) el.removeAttribute(attr.name);
        } else if (name === 'style') {
          el.setAttribute('style', cssUrls(attr.value));
        }
      }
    });
    let head = '';
    root.querySelectorAll('style').forEach(function (el) {
      el.textContent = cssUrls(el.textContent);
      head += el.outerHTML;
      el.remove();
    });
    const box = document.createElement('div');
    box.appendChild(root);
    return { head: head, body: box.innerHTML };
  };

  AP.htmlFrame = function (html, label) {
    const clean = AP.sanitizeHtml(html);
    const frame = h('iframe', {
      class: 'html-frame', title: label || 'HTML aus dem Paket', sandbox: 'allow-same-origin',
      referrerpolicy: 'no-referrer', loading: 'eager',
    });
    frame.srcdoc = '<!doctype html><html><head><meta charset="utf-8">' +
      '<meta http-equiv="Content-Security-Policy" content="' + FRAME_CSP + '">' +
      '<style>' + FRAME_STYLE + '</style>' + clean.head + '</head><body>' + clean.body + '</body></html>';
    frame.addEventListener('load', function () {
      try {
        const d = frame.contentDocument;
        const r = d.body.getBoundingClientRect();
        frame.style.height = Math.min(Math.max(Math.ceil(r.height) + 26, 40), 1200) + 'px';
      } catch (e) { /* the frame keeps its default height */ }
    });
    return frame;
  };

  // ------------------------------------------------------------------ notebooks

  const MIME_ORDER = ['image/png', 'image/svg+xml', 'text/html', 'text/markdown', 'application/json', 'text/plain'];
  const ansi = function (s) { return s.replace(/\u001b\[[0-9;]*[A-Za-z]/g, ''); };

  function base64Bytes(b64) {
    const bin = atob(String(b64).replace(/\s+/g, ''));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function mimeOutput(data, ctx) {
    const mime = MIME_ORDER.find(function (m) { return m in data; });
    if (!mime) return h('pre', { class: 'output-text muted', text: '(Ausgabe ohne darstellbaren Typ)' });
    const v = data[mime];
    try {
      if (mime === 'image/png') {
        return h('img', { class: 'output-image', alt: text(data['text/plain']) || 'Abbildung',
          src: AP.blobUrl(base64Bytes(text(v)), 'image/png') });
      }
      if (mime === 'image/svg+xml') {
        return h('img', { class: 'output-image', alt: text(data['text/plain']) || 'Abbildung',
          src: AP.blobUrl(new TextEncoder().encode(text(v)), 'image/svg+xml') });
      }
    } catch (e) {
      return h('pre', { class: 'output-text muted', text: '(Bild nicht lesbar)' });
    }
    if (mime === 'text/html') return AP.htmlFrame(text(v), 'HTML-Ausgabe');
    if (mime === 'text/markdown') return AP.markdown(text(v), ctx);
    if (mime === 'application/json') return h('pre', { class: 'output-text', text: JSON.stringify(v, null, 2) });
    return h('pre', { class: 'output-text', text: ansi(text(v)) });
  }

  function output(out, ctx) {
    switch (out.output_type) {
      case 'stream':
        return h('pre', { class: 'output-text' + (out.name === 'stderr' ? ' stderr' : ''), text: ansi(text(out.text)) });
      case 'execute_result':
      case 'display_data':
        return mimeOutput(out.data || {}, ctx);
      case 'error':
        return h('pre', { class: 'output-text stderr',
          text: ansi((out.traceback || []).join('\n')) || (out.ename + ': ' + out.evalue) });
      default:
        return null;
    }
  }

  AP.renderNotebook = function (nb, ctx) {
    const lang = (nb.metadata && nb.metadata.language_info && nb.metadata.language_info.name) || 'python';
    const wrap = h('div', { class: 'notebook' });
    for (const cell of (nb.cells || [])) {
      const src = text(cell.source);
      if (cell.cell_type === 'markdown') {
        wrap.appendChild(h('section', { class: 'cell cell-md' }, AP.markdown(src, ctx)));
      } else if (cell.cell_type === 'code') {
        const n = cell.execution_count == null ? ' ' : String(cell.execution_count);
        const outs = (cell.outputs || []).map(function (o) {
          const node = output(o, ctx);
          if (!node) return null;
          const prompt = o.output_type === 'execute_result' ? 'Out [' + n + ']' : '';
          return h('div', { class: 'output' }, h('div', { class: 'prompt', text: prompt }),
            h('div', { class: 'output-body' }, node));
        });
        wrap.appendChild(h('section', { class: 'cell cell-code' },
          h('div', { class: 'input' }, h('div', { class: 'prompt', text: 'In [' + n + ']' }),
            h('pre', { class: 'code' }, h('code', null, AP.highlight(src, lang)))),
          outs.some(Boolean) ? h('div', { class: 'outputs' }, outs) : null));
      } else if (src) {
        wrap.appendChild(h('section', { class: 'cell cell-raw' }, h('pre', { class: 'output-text', text: src })));
      }
    }
    return wrap;
  };

  // ------------------------------------------------------------------ other files

  AP.parseCsv = function (src, sep) {
    sep = sep || ',';
    const rows = [];
    let row = [], field = '', q = false;
    for (let i = 0; i < src.length; i++) {
      const c = src[i];
      if (q) {
        if (c === '"' && src[i + 1] === '"') { field += '"'; i++; } else if (c === '"') q = false; else field += c;
      } else if (c === '"' && field === '') q = true;
      else if (c === sep) { row.push(field); field = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && src[i + 1] === '\n') i++;
        row.push(field); rows.push(row); row = []; field = '';
      } else field += c;
    }
    if (field || row.length) { row.push(field); rows.push(row); }
    return rows;
  };

  // The books' own files separate by `;` and may open with `#` comment lines (docs/books-format.md); the documents
  // separate by `,`. The header line decides.
  function csvTable(src) {
    const lines = src.replace(/^\uFEFF/, '').split(/\r?\n/);
    const comments = [];
    while (lines.length && lines[0].startsWith('#')) comments.push(lines.shift());
    const head = lines[0] || '';
    const sep = (head.split(';').length > head.split(',').length) ? ';' : ',';
    const rows = AP.parseCsv(lines.join('\n'), sep).filter(function (r) { return r.length > 1 || r[0] !== ''; });
    const notes = comments.length ? h('pre', { class: 'file-text csv-comments', text: comments.join('\n') }) : null;
    if (!rows.length) return [notes, h('p', { class: 'muted', text: '(leer)' })];
    const LIMIT = 5000;
    const numeric = /^-?\d[\d.,]*$/;
    return h('div', { class: 'csv' }, notes, h('div', { class: 'table-wrap' }, h('table', { class: 'data-table' },
      h('thead', null, h('tr', null, rows[0].map(function (c) { return h('th', { text: c }); }))),
      h('tbody', null, rows.slice(1, LIMIT + 1).map(function (r) {
        return h('tr', null, r.map(function (c) { return h('td', { class: numeric.test(c) ? 'num' : null }, AP.hashText(c)); }));
      }))), rows.length > LIMIT + 1 ? h('p', { class: 'muted', text: (rows.length - 1 - LIMIT) + ' weitere Zeilen' }) : null));
  }

  // The content view of one package file, chosen by its extension.
  AP.renderFile = function (path, file, ctx) {
    const ext = AP.extOf(path);
    const fctx = { pkg: ctx.pkg, from: path };
    const str = function () { return new TextDecoder('utf-8').decode(file.data); };
    try {
      if (ext === '.ipynb') return AP.renderNotebook(JSON.parse(str()), fctx);
      if (IMAGE_TYPES[ext]) {
        return h('div', { class: 'figure' }, h('img', { src: AP.blobUrl(file.data, IMAGE_TYPES[ext]), alt: path }));
      }
      if (ext === '.html') return AP.htmlFrame(str(), path);
      if (ext === '.csv') return csvTable(str());
      if (ext === '.md') return AP.markdown(str(), fctx);
      if (ext === '.json') return h('pre', { class: 'file-text', text: JSON.stringify(JSON.parse(str()), null, 2) });
      if (ext === '.pdf') {
        return h('p', null, 'PDF-Dateien werden nicht eingebettet. ',
          h('a', { href: AP.blobUrl(file.data, 'application/pdf'), download: path.split('/').pop() },
            'Lokal speichern'), ' und mit einem PDF-Programm öffnen.');
      }
      return h('pre', { class: 'file-text', text: str() });
    } catch (e) {
      return h('pre', { class: 'file-text', text: str() });
    }
  };
})(window.AP = window.AP || {});
