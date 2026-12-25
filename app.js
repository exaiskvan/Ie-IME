(() => {
  'use strict';

  const editor = document.getElementById('output');
  if (!editor) return;

  // Q A W S E D -> E001 E002 E003 E004 E000 E005
  const toneKeys = {
    KeyQ: 0xE001,
    KeyA: 0xE002,
    KeyW: 0xE003,
    KeyS: 0xE004,
    KeyE: 0xE000,
    KeyD: 0xE005,
  };

  // I O P K L ; -> E100/E101 ... E10A/E10B
  // Shift selects the odd (final-position) code point.
  const markKeys = {
    KeyI: 0xE100,
    KeyO: 0xE102,
    KeyP: 0xE104,
    KeyK: 0xE106,
    KeyL: 0xE108,
    Semicolon: 0xE10A,
  };

  const isTone = code => code >= 0xE000 && code <= 0xE005;
  const isMark = code => code >= 0xE100 && code <= 0xE10B;
  const charOf = code => String.fromCharCode(code);

  function caretOffset() {
    const selection = window.getSelection();
    if (!selection || !selection.rangeCount) return editor.textContent.length;
    const range = selection.getRangeAt(0);
    if (!editor.contains(range.startContainer) && range.startContainer !== editor) {
      return editor.textContent.length;
    }
    const before = range.cloneRange();
    before.selectNodeContents(editor);
    before.setEnd(range.startContainer, range.startOffset);
    return before.toString().length;
  }

  function placeCaret(offset) {
    const selection = window.getSelection();
    const range = document.createRange();
    const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
    let node;
    let remaining = Math.max(0, offset);

    while ((node = walker.nextNode())) {
      if (remaining <= node.textContent.length) {
        range.setStart(node, remaining);
        range.collapse(true);
        selection.removeAllRanges();
        selection.addRange(range);
        return;
      }
      remaining -= node.textContent.length;
    }

    if (!editor.firstChild) editor.appendChild(document.createTextNode(''));
    range.selectNodeContents(editor);
    range.collapse(false);
    selection.removeAllRanges();
    selection.addRange(range);
  }

  // Keep each vowel before its attached marks, regardless of typing order.
  function normalize(raw, caretAfterInsert) {
    const tokens = Array.from(raw, (char, index) => ({
      char,
      code: char.charCodeAt(0),
      index,
    }));
    const result = [];
    let waitingMarks = [];
    let hasVowel = false;
    let newCaret = 0;

    const push = token => {
      result.push(token.char);
      if (token.index < caretAfterInsert) newCaret++;
    };

    for (const token of tokens) {
      if (isTone(token.code)) {
        hasVowel = true;
        push(token);
        waitingMarks.forEach(push);
        waitingMarks = [];
      } else if (isMark(token.code)) {
        if (hasVowel) push(token);
        else waitingMarks.push(token);
      } else {
        hasVowel = false;
        waitingMarks.forEach(push);
        waitingMarks = [];
        push(token);
      }
    }

    waitingMarks.forEach(push);
    return { text: result.join(''), caret: newCaret };
  }

  function insertCode(code) {
    editor.focus();
    const text = editor.textContent;
    const selection = window.getSelection();
    const start = caretOffset();
    let end = start;

    if (selection && selection.rangeCount) {
      const range = selection.getRangeAt(0);
      if (editor.contains(range.endContainer) || range.endContainer === editor) {
        const beforeEnd = range.cloneRange();
        beforeEnd.selectNodeContents(editor);
        beforeEnd.setEnd(range.endContainer, range.endOffset);
        end = beforeEnd.toString().length;
      }
    }

    const updated = text.slice(0, start) + charOf(code) + text.slice(end);
    const normalized = normalize(updated, start + 1);
    editor.textContent = normalized.text;
    placeCaret(normalized.caret);
  }

  document.addEventListener('keydown', event => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
    if (event.target !== editor && event.target !== document.body && event.target !== document.documentElement) return;

    if (Object.prototype.hasOwnProperty.call(toneKeys, event.code)) {
      event.preventDefault();
      insertCode(toneKeys[event.code]);
      return;
    }

    if (Object.prototype.hasOwnProperty.call(markKeys, event.code)) {
      event.preventDefault();
      insertCode(markKeys[event.code] + (event.shiftKey ? 1 : 0));
    }
  });

  editor.addEventListener('paste', event => {
    event.preventDefault();
    const pasted = (event.clipboardData || window.clipboardData).getData('text');
    document.execCommand('insertText', false, pasted);
  });
})();
