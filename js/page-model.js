// Shared by the Supabase admin (to list a page's editable text) and by the public
// pages (to apply published edits), so both always agree on what each field is.
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ScaleWisePageModel = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var SELECTOR = 'h1,h2,h3,h4,h5,h6,p,li,td,th,dt,dd,summary,blockquote,figcaption,a.btn';
  var EXCLUDED = 'form,script,style,noscript,[data-home-field]';
  var INLINE = ['a', 'b', 'br', 'code', 'em', 'i', 'mark', 'small', 'span', 'strong', 'sub', 'sup', 'u'];
  var MAX_LENGTH = 5000;
  var TAG = '<(?:[^>"\']|"[^"]*"|\'[^\']*\')*>';
  var TAG_SPLIT = new RegExp('(' + TAG + ')');
  var TAG_PARTS = /^<(\/?)([a-zA-Z][a-zA-Z0-9]*)([\s\S]*?)\/?>$/;
  var LABELS = {
    h1: 'Page title', h2: 'Heading', h3: 'Heading', h4: 'Heading', h5: 'Heading', h6: 'Heading',
    p: 'Text', li: 'List item', td: 'Table cell', th: 'Table heading', dt: 'Term', dd: 'Description',
    summary: 'Title', blockquote: 'Quote', figcaption: 'Caption', a: 'Button',
  };

  function hash(text) {
    var value = 5381;
    for (var i = 0; i < text.length; i++) value = ((value << 5) + value + text.charCodeAt(i)) | 0;
    return (value >>> 0).toString(36);
  }

  function decode(text) {
    return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, function (all, code) {
      var lower = code.toLowerCase();
      if (lower.charAt(0) === '#') {
        var number = lower.charAt(1) === 'x' ? parseInt(lower.slice(2), 16) : parseInt(lower.slice(1), 10);
        return number > 0 && number <= 0x10ffff ? String.fromCodePoint(number) : all;
      }
      return { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0' }[lower] || all;
    });
  }

  function escapeText(text) {
    return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function escapeAttribute(text) {
    return escapeText(text).replace(/"/g, '&quot;');
  }

  function safeUrl(url) {
    var plain = url.replace(/[\u0000-\u0020\u007f]+/g, '');
    if (!plain || plain.length !== url.length) return false;
    var scheme = /^([a-z][a-z0-9+.-]*):/i.exec(plain);
    return !scheme || ['http', 'https', 'mailto', 'tel'].indexOf(scheme[1].toLowerCase()) !== -1;
  }

  function tagNames(html) {
    var names = [];
    html.split(TAG_SPLIT).forEach(function (part) {
      var match = part.charAt(0) === '<' ? TAG_PARTS.exec(part) : null;
      if (match) names.push(match[2].toLowerCase());
    });
    return names;
  }

  function attribute(attributes, name) {
    var match = new RegExp('(?:^|\\s)' + name + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\')', 'i').exec(attributes);
    return match ? decode(match[1] !== undefined ? match[1] : match[2]) : null;
  }

  // Keeps simple inline formatting and drops everything else (scripts, images, handlers).
  function sanitize(html) {
    return String(html).replace(/<!--[\s\S]*?-->/g, '').split(TAG_SPLIT).map(function (part) {
      if (part.charAt(0) !== '<') return part;
      var match = TAG_PARTS.exec(part);
      if (!match) return '';
      var name = match[2].toLowerCase();
      if (INLINE.indexOf(name) === -1) return '';
      if (match[1]) return name === 'br' ? '' : '</' + name + '>';
      if (name === 'br') return '<br>';
      var result = '<' + name;
      var className = attribute(match[3], 'class');
      if (className && /^[\w\- ]+$/.test(className)) result += ' class="' + className + '"';
      if (name === 'a') {
        var href = attribute(match[3], 'href');
        if (href !== null && safeUrl(href)) result += ' href="' + escapeAttribute(href) + '"';
        var title = attribute(match[3], 'title');
        if (title) result += ' title="' + escapeAttribute(title) + '"';
      }
      return result + '>';
    }).join('');
  }

  // **bold** and [text](link) become plain text a person can edit without HTML.
  function fromMarkdown(text) {
    return escapeText(String(text))
      .replace(/\[([^\[\]]*)\]\(([^()\s]+)\)/g, function (all, label, url) {
        var raw = url.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
        return safeUrl(raw) ? '<a href="' + escapeAttribute(raw) + '">' + label + '</a>' : label;
      })
      .replace(/\*\*([^*]+?)\*\*/g, '<strong>$1</strong>')
      .replace(/\r?\n/g, '<br>');
  }

  // Returns null when the markup cannot be represented exactly, so the caller falls back to raw HTML.
  function toMarkdown(html) {
    var out = '';
    var canonical = '';
    var links = [];
    var bold = 0;
    var parts = html.split(TAG_SPLIT);
    for (var i = 0; i < parts.length; i++) {
      var part = parts[i];
      if (!part) continue;
      if (part.charAt(0) !== '<') {
        var text = decode(part);
        if (/\*\*|[\[\]]/.test(text)) return null;
        out += text.replace(/[ \t\r\n]+/g, ' ');
        canonical += escapeText(text);
        continue;
      }
      var match = TAG_PARTS.exec(part);
      if (!match) return null;
      var closing = match[1] === '/';
      var name = match[2].toLowerCase();
      var attributes = match[3];
      if (name === 'br') { out += '\n'; canonical += '<br>'; continue; }
      if (name === 'strong' || name === 'b') {
        if (!closing && attributes.trim()) return null;
        if (closing) { if (!bold) return null; bold--; } else bold++;
        out += '**';
        canonical += closing ? '</strong>' : '<strong>';
        continue;
      }
      if (name !== 'a') return null;
      if (closing) {
        if (!links.length) return null;
        var url = links.pop();
        out += '](' + url + ')';
        canonical += '</a>';
      } else {
        var href = /^\s+href\s*=\s*"([^"]*)"\s*$/.exec(attributes);
        if (!href || links.length) return null;
        var target = decode(href[1]);
        if (!safeUrl(target) || /[()\[\]\s]/.test(target)) return null;
        links.push(target);
        out += '[';
        canonical += '<a href="' + escapeAttribute(target) + '">';
      }
    }
    if (bold || links.length) return null;
    out = out.replace(/ *\n */g, '\n').replace(/^ +| +$/g, '');
    return sameHtml(fromMarkdown(out), canonical) ? out : null;
  }

  function sameHtml(a, b) {
    function normalize(html) { return html.replace(/\s+/g, ' ').replace(/ ?<br> ?/g, '<br>').trim(); }
    return normalize(a) === normalize(b);
  }

  function describe(html) {
    var markdown = toMarkdown(html);
    return markdown === null
      ? { mode: 'html', value: sanitize(html).replace(/[ \t\r\n]+/g, ' ').trim() }
      : { mode: 'md', value: markdown };
  }

  function render(mode, value) {
    return mode === 'html' ? sanitize(value) : fromMarkdown(value);
  }

  function editable(element) {
    if (element.closest(EXCLUDED) || element.querySelector(SELECTOR)) return false;
    var html = element.innerHTML;
    if (!html.trim() || !element.textContent.trim()) return false;
    return tagNames(html).every(function (name) { return INLINE.indexOf(name) !== -1; });
  }

  function collect(container) {
    var counts = {};
    var entries = [];
    var group = -1;
    var groupLabel = '';
    Array.prototype.forEach.call(container.querySelectorAll(SELECTOR), function (element) {
      if (!editable(element)) return;
      var tag = element.tagName.toLowerCase();
      var startsGroup = tag === 'h1' || tag === 'h2';
      if (startsGroup || group === -1) {
        group++;
        groupLabel = startsGroup ? element.textContent.replace(/\s+/g, ' ').trim().slice(0, 60) : 'Top of page';
      }
      var key = group + ':' + (LABELS[tag] || 'Text');
      counts[key] = (counts[key] || 0) + 1;
      var description = describe(element.innerHTML);
      entries.push({
        index: entries.length,
        element: element,
        hash: hash(element.innerHTML.trim()),
        group: String(group),
        groupLabel: groupLabel,
        label: (LABELS[tag] || 'Text') + ' ' + counts[key],
        mode: description.mode,
        value: description.value,
      });
    });
    return entries;
  }

  function validEdit(edit) {
    return Boolean(edit) && Number.isInteger(edit.i) && edit.i >= 0 && typeof edit.h === 'string' &&
      (edit.m === 'md' || edit.m === 'html') && typeof edit.v === 'string' && edit.v.length <= MAX_LENGTH;
  }

  function parseContent(text) {
    var content;
    try { content = typeof text === 'string' ? JSON.parse(text) : text; } catch (error) { return null; }
    if (!content || content.version !== 1 || !Array.isArray(content.edits)) return null;
    return { edits: content.edits.filter(validEdit) };
  }

  // An edit belongs to the element at its saved position, or else to the same original text elsewhere.
  function matchEdits(entries, edits) {
    var used = {};
    var matched = {};
    edits.forEach(function (edit) {
      var target = entries[edit.i];
      if (!target || target.hash !== edit.h || used[target.index]) {
        target = entries.filter(function (entry) { return entry.hash === edit.h && !used[entry.index]; })[0];
      }
      if (!target) return;
      used[target.index] = true;
      matched[target.index] = edit;
    });
    return matched;
  }

  function buildContent(entries, values) {
    var edits = [];
    entries.forEach(function (entry) {
      var value = values[entry.index];
      if (typeof value === 'string' && value !== entry.value) {
        edits.push({ i: entry.index, h: entry.hash, m: entry.mode, v: value });
      }
    });
    return JSON.stringify({ version: 1, edits: edits });
  }

  function apply(container, content) {
    var parsed = parseContent(content);
    if (!parsed || !parsed.edits.length) return 0;
    var entries = collect(container);
    var matched = matchEdits(entries, parsed.edits);
    var count = 0;
    entries.forEach(function (entry) {
      var edit = matched[entry.index];
      if (!edit) return;
      entry.element.innerHTML = render(edit.m, edit.v);
      count++;
    });
    return count;
  }

  return {
    collect: collect, matchEdits: matchEdits, parseContent: parseContent, buildContent: buildContent,
    apply: apply, render: render, sanitize: sanitize, toMarkdown: toMarkdown, fromMarkdown: fromMarkdown,
    MAX_LENGTH: MAX_LENGTH,
  };
});
