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
  // Even = attach to the NEXT vowel; Shift/odd = attach to the PREVIOUS vowel.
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
  const isForwardMark = code => isMark(code) && code % 2 === 0;
  const charOf = code => String.fromCharCode(code);

  function getCaretOffset() {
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

  function getSelectionOffsets() {
    const selection = window.getSelection();
    if (!selection || !selection.rangeCount) {
      const end = editor.textContent.length;
      return { start: end, end };
    }
    const range = selection.getRangeAt(0);
    if ((!editor.contains(range.startContainer) && range.startContainer !== editor) ||
        (!editor.contains(range.endContainer) && range.endContainer !== editor)) {
      const end = editor.textContent.length;
      return { start: end, end };
    }
    const offsetOf = (node, offset) => {
      const before = document.createRange();
      before.selectNodeContents(editor);
      before.setEnd(node, offset);
      return before.toString().length;
    };
    return {
      start: offsetOf(range.startContainer, range.startOffset),
      end: offsetOf(range.endContainer, range.endOffset),
    };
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

  // Each mark is assigned to ONE vowel:
  // - even mark: nearest following vowel
  // - odd mark: nearest preceding vowel
  // Marks are emitted immediately after their own vowel, regardless of input order.
  function normalize(raw, caretAfterInsert) {
    const chars = Array.from(raw);
    const codes = chars.map(ch => ch.charCodeAt(0));
    const marksForVowel = new Map();
    const consumedMarks = new Set();

    for (let i = 0; i < chars.length; i++) {
      const code = codes[i];
      if (!isMark(code)) continue;

      let target = -1;
      if (isForwardMark(code)) {
        // Find the next vowel. Ordinary text acts as a boundary.
        for (let j = i + 1; j < chars.length; j++) {
          if (isTone(codes[j])) { target = j; break; }
          if (!isMark(codes[j])) break;
        }
      } else {
        // Find the previous vowel. Ordinary text acts as a boundary.
        for (let j = i - 1; j >= 0; j--) {
          if (isTone(codes[j])) { target = j; break; }
          if (!isMark(codes[j])) break;
        }
      }

      if (target !== -1) {
        if (!marksForVowel.has(target)) marksForVowel.set(target, []);
        marksForVowel.get(target).push(i);
        consumedMarks.add(i);
      }
    }

    let output = '';
    let caret = 0;
    let sourceIndex = 0;
    const append = (char, originalIndex) => {
      output += char;
      if (originalIndex < caretAfterInsert) caret++;
    };

    for (let i = 0; i < chars.length; i++) {
      if (consumedMarks.has(i)) continue;
      append(chars[i], i);
      if (isTone(codes[i]) && marksForVowel.has(i)) {
        for (const markIndex of marksForVowel.get(i)) {
          output += chars[markIndex];
          // If the caret was after the mark in the original input, keep it after the cluster.
          if (markIndex < caretAfterInsert) caret++;
        }
      }
      sourceIndex++;
    }

    // If a mark was typed before its vowel, its visual position moves after that vowel.
    // Keep the caret at least after the completed cluster when it was inside that cluster.
    return { text: output, caret: Math.min(output.length, caret) };
  }

  function insertCode(code) {
    editor.focus();
    const { start, end } = getSelectionOffsets();
    const text = editor.textContent;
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
    const { start, end } = getSelectionOffsets();
    const text = editor.textContent;
    const updated = text.slice(0, start) + pasted + text.slice(end);
    const normalized = normalize(updated, start + pasted.length);
    editor.textContent = normalized.text;
    placeCaret(normalized.caret);
  });
})();
