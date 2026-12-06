/* ENS Markdown Parser
   Загружает .md по ссылке или из текста, превращает в массив шагов.
   Экспортирует window.ENSParser = { parse, load, parseFile }.
*/
(function (global) {
  'use strict';

  // --- Обёртка мыслей (только части, не авторский текст) ---
  function wrapThoughts(html) {
    // Обрабатываем содержимое кавычек: разбиваем по длинному тире "—"
    // Правило: если частей 1 — вся мысль;
    //          если 2 — первая мысль, вторая автор (для «мысль — автор»);
    //          если 3 — первая и третья мысли, средняя автор.
    //          если больше 3 — первая и последняя мысли, средние автор.
    // (Если по вашей схеме автор всегда в середине — это правило подходит.)

    function processQuoted(inner) {
      const parts = inner.split(/\s*—\s*/);
      if (parts.length === 1) {
        return '<span class="thought">' + parts[0] + '</span>';
      }
      // Обёртываем первую и последнюю части, средние оставляем как есть
      const wrapped = parts.map(function (part, idx) {
        if (idx === 0 || idx === parts.length - 1) {
          return '<span class="thought">' + part + '</span>';
        }
        return part;
      });
      return wrapped.join(' — ');
    }

    // «...»
    html = html.replace(/«([^»]+)»/g, function (m, inner) {
      return '«' + processQuoted(inner) + '»';
    });

    // "..."
    html = html.replace(/"([^"]+)"/g, function (m, inner) {
      return '"' + processQuoted(inner) + '"';
    });

    return html;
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

  global.ENSParser = { parse, load, parseFile };
})(window);
