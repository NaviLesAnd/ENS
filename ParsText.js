/* ENS Markdown Parser (оптимизированная версия)
   Загружает .md по ссылке или из текста, превращает в массив шагов.
   Экспортирует window.ENSParser = { parse, load, parseFile, fixUnclosedTags }.
*/
(function (global) {
  'use strict';

  // --- Обёртка мыслей и диалогов ---
  function wrapThoughts(html) {
    html = html.replace(/«([^»]+)»/g, '«<span class="thought">$1</span>»');
    html = html.replace(/"([^"]+)"/g, '"<span class="thought">$1</span>"');
    html = html.replace(/(^|\n)\s*—\s*([^\n]+)/g, function (m, prefix, text) {
      return prefix + '<span class="dialogue">— ' + text + '</span>';
    });
    return html;
  }

  // --- Утилита: закрыть незакрытые теги (используется нарезкой в HTML) ---
  function fixUnclosedTags(html) {
    const stack = [];
    const re = /<\/?([a-zA-Z0-9]+)[^>]*>/g;
    let m;
    while ((m = re.exec(html)) !== null) {
      const full = m[0];
      const name = m[1].toLowerCase();
      if (full.startsWith('</')) {
        if (stack.length && stack[stack.length - 1] === name) stack.pop();
      } else if (!full.endsWith('/>')) {
        stack.push(name);
      }
    }
    let out = html;
    for (let i = stack.length - 1; i >= 0; i--) {
      out += '</' + stack[i] + '>';
    }
    return out;
  }

  // --- Парсинг Markdown-строки в массив шагов ---
  function parse(md) {
    const lines = md.split('\n');
    const result = [];
    let currentChapter = null;
    let currentSub = null;

    const chapterRe = /^#\s+([IVXLCDM]+)\s*$/;
    const epigraphRe = /^#\s+ЭПИГРАФ\s*$/i;
    const subRe = /^##\s+(\d+)\s*$/;
    const subHeadingRe = /^###\s+(.+)$/;

    let buffer = [];

    function flushBuffer() {
      const text = buffer.join('\n').trim();
      if (text) {
        const paragraphs = text.split(/\n\s*\n/).map(p => p.trim()).filter(p => p);
        paragraphs.forEach(p => {
          let html = p
            .replace(/^######\s+(.+)$/gm, '<strong>$1</strong>')
            .replace(/^#####\s+(.+)$/gm, '<strong>$1</strong>')
            .replace(/^####\s+(.+)$/gm, '<strong>$1</strong>')
            .replace(/^\*\*(.+)\*\*$/gm, '<strong>$1</strong>');
          html = html.replace(/^#+\s*/gm, '');
          html = html.replace(/\\\*/g, '*');
          html = wrapThoughts(html);
          result.push({
            type: 'text',
            html: html,
            section: currentChapter ? 'story' : 'epigraph',
            chapterNumeral: currentChapter ? currentChapter.numeral : null,
            subNum: currentSub ? currentSub.num : null
          });
        });
      }
      buffer = [];
    }

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const trimmed = line.trim();

      if (epigraphRe.test(trimmed)) {
        flushBuffer();
        currentChapter = null;
        currentSub = null;
        result.push({
          type: 'title',
          chapterNumeral: null,
          subNum: null,
          label: 'Эпиграф',
          word: 'Эпиграф',
          numeral: '',
          sub: null,
          section: 'epigraph'
        });
        continue;
      }

      const chapterMatch = trimmed.match(chapterRe);
      if (chapterMatch) {
        flushBuffer();
        currentChapter = { numeral: chapterMatch[1] };
        currentSub = null;
        result.push({
          type: 'title',
          chapterNumeral: currentChapter.numeral,
          subNum: null,
          label: 'Глава ' + currentChapter.numeral,
          word: 'Глава',
          numeral: currentChapter.numeral,
          sub: null,
          section: 'story'
        });
        continue;
      }

      const subMatch = trimmed.match(subRe);
      if (subMatch && currentChapter) {
        flushBuffer();
        currentSub = { num: subMatch[1] };
        result.push({
          type: 'title',
          chapterNumeral: currentChapter.numeral,
          subNum: currentSub.num,
          label: 'Глава ' + currentChapter.numeral + ' — ' + currentSub.num,
          word: currentSub.num,
          numeral: '',
          sub: null,
          section: 'story'
        });
        continue;
      }

      const subHeadingMatch = trimmed.match(subHeadingRe);
      if (subHeadingMatch) {
        flushBuffer();
        const headingText = subHeadingMatch[1].trim();
        const cleanHeading = headingText.replace(/\\\*/g, '*');

        if (cleanHeading === '***') {
          result.push({
            type: 'text',
            html: '***',
            section: currentChapter ? 'story' : 'epigraph',
            chapterNumeral: currentChapter ? currentChapter.numeral : null,
            subNum: currentSub ? currentSub.num : null,
            isDivider: true
          });
        } else {
          result.push({
            type: 'text',
            html: '<strong>' + wrapThoughts(cleanHeading) + '</strong>',
            section: currentChapter ? 'story' : 'epigraph',
            chapterNumeral: currentChapter ? currentChapter.numeral : null,
            subNum: currentSub ? currentSub.num : null
          });
        }
        continue;
      }

      buffer.push(line);
    }

    flushBuffer();
    return result;
  }

  async function load(url) {
    const response = await fetch(url);
    if (!response.ok) throw new Error('HTTP ' + response.status);
    const text = await response.text();
    return parse(text);
  }

  function parseFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = function (ev) {
        try {
          resolve(parse(ev.target.result));
        } catch (err) {
          reject(err);
        }
      };
      reader.onerror = reject;
      reader.readAsText(file);
    });
  }

  global.ENSParser = { parse, load, parseFile, fixUnclosedTags };
})(window);
