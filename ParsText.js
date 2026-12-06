/* ENS Markdown Parser
   Загружает .md по ссылке или из текста, превращает в массив шагов.
   Экспортирует window.ENSParser = { parse, load, parseFile }.
*/
(function (global) {
  'use strict';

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
          // Убираем экранирование звёздочек, если осталось
          html = html.replace(/\\\*/g, '*');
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

      // Обработка ### ... (и разделитель ***, и обычные подзаголовки)
      const subHeadingMatch = trimmed.match(subHeadingRe);
      if (subHeadingMatch) {
        flushBuffer();
        const headingText = subHeadingMatch[1].trim();
        // Убираем экранирование звёздочек
        const cleanHeading = headingText.replace(/\\\*/g, '*');

        if (cleanHeading === '***') {
          // Это разделитель
          result.push({
            type: 'text',
            html: '***',
            section: currentChapter ? 'story' : 'epigraph',
            chapterNumeral: currentChapter ? currentChapter.numeral : null,
            subNum: currentSub ? currentSub.num : null,
            isDivider: true
          });
        } else {
          // Обычный подзаголовок (### 1878 год, ### 26 ноября и т.п.)
          result.push({
            type: 'text',
            html: '<strong>' + cleanHeading + '</strong>',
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

  // --- Загрузка .md по URL ---
  async function load(url) {
    const response = await fetch(url);
    if (!response.ok) throw new Error('HTTP ' + response.status);
    const text = await response.text();
    return parse(text);
  }

  // --- Парсинг из File (для ручной загрузки, если понадобится) ---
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
