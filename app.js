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
  // Without Shift: even code (onset), assigned to the NEXT vowel.
  // With Shift: odd code (coda), assigned to the PREVIOUS vowel.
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
  const isOnsetMark = code => isMark(code) && code % 2 === 0;
  const charOf = code => String.fromCharCode(code);

  function selectionOffsets() {
    const sel = window.getSelection();
    const end = editor.textContent.length;
    if (!sel || !sel.rangeCount) return { start: end, end };
    const r = sel.getRangeAt(0);
    if ((!editor.contains(r.startContainer) && r.startContainer !== editor) ||
        (!editor.contains(r.endContainer) && r.endContainer !== editor)) {
      return { start: end, end };
    }
    const offset = (node, pos) => {
      const before = document.createRange();
      before.selectNodeContents(editor);
      before.setEnd(node, pos);
      return before.toString().length;
    };
    return { start: offset(r.startContainer, r.startOffset), end: offset(r.endContainer, r.endOffset) };
  }

  function setCaret(offset) {
    const sel = window.getSelection();
    const range = document.createRange();
    const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
    let node;
    let left = Math.max(0, offset);
    while ((node = walker.nextNode())) {
      if (left <= node.textContent.length) {
        range.setStart(node, left);
        range.collapse(true);
        sel.removeAllRanges();
        sel.addRange(range);
        return;
      }
      left -= node.textContent.length;
    }
    if (!editor.firstChild) editor.appendChild(document.createTextNode(''));
    range.selectNodeContents(editor);
    range.collapse(false);
    sel.removeAllRanges();
    sel.addRange(range);
  }

  // Pair marks one-to-one with vowels. Each vowel has two independent slots:
  // one onset (even code, from the left) and one coda (odd code, from the right).
  // An onset mark skips vowels that already have an onset; a coda mark skips
  // vowels that already have a coda. Unpaired marks remain in their typed position.
  function normalize(raw, rawCaret) {
    const chars = Array.from(raw);
    const codes = chars.map(ch => ch.codePointAt(0));
    const onsetFor = new Map();
    const codaFor = new Map();
    const consumed = new Set();

    for (let i = 0; i < chars.length; i++) {
      const code = codes[i];
      if (!isMark(code)) continue;

      let target = -1;
      if (isOnsetMark(code)) {
        for (let j = i + 1; j < chars.length; j++) {
          if (isTone(codes[j]) && !onsetFor.has(j)) { target = j; break; }
          if (!isTone(codes[j]) && !isMark(codes[j])) break;
        }
        if (target !== -1) onsetFor.set(target, i);
      } else {
        for (let j = i - 1; j >= 0; j--) {
          if (isTone(codes[j]) && !codaFor.has(j)) { target = j; break; }
          if (!isTone(codes[j]) && !isMark(codes[j])) break;
        }
        if (target !== -1) codaFor.set(target, i);
      }
      if (target !== -1) consumed.add(i);
    }

    let out = '';
    let outCaret = 0;
    const append = (ch, sourceIndex) => {
      out += ch;
      if (sourceIndex < rawCaret) outCaret++;
    };

    for (let i = 0; i < chars.length; i++) {
      if (consumed.has(i)) continue;
      append(chars[i], i);
      if (isTone(codes[i])) {
        // Required glyph order: vowel, then onset mark, then coda mark.
        if (onsetFor.has(i)) {
          const mi = onsetFor.get(i);
          out += chars[mi];
          if (mi < rawCaret) outCaret++;
        }
        if (codaFor.has(i)) {
          const mi = codaFor.get(i);
          out += chars[mi];
          if (mi < rawCaret) outCaret++;
        }
      }
    }
    return { text: out, caret: Math.min(out.length, outCaret) };
  }

  function insertText(inserted) {
    editor.focus();
    const { start, end } = selectionOffsets();
    const raw = editor.textContent;
    const updated = raw.slice(0, start) + inserted + raw.slice(end);
    const result = normalize(updated, start + inserted.length);
    editor.textContent = result.text;
    setCaret(result.caret);
  }

  document.addEventListener('keydown', event => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
    if (event.target !== editor && event.target !== document.body && event.target !== document.documentElement) return;

    if (Object.prototype.hasOwnProperty.call(toneKeys, event.code)) {
      event.preventDefault();
      insertText(charOf(toneKeys[event.code]));
      return;
    }

    if (Object.prototype.hasOwnProperty.call(markKeys, event.code)) {
      event.preventDefault();
      // Preserve Shift behavior: Shift selects the odd/coda member of the pair.
      const code = markKeys[event.code] + (event.shiftKey ? 1 : 0);
      insertText(charOf(code));
    }
  });

  editor.addEventListener('paste', event => {
    event.preventDefault();
    const pasted = (event.clipboardData || window.clipboardData).getData('text');
    const { start, end } = selectionOffsets();
    const raw = editor.textContent;
    const updated = raw.slice(0, start) + pasted + raw.slice(end);
    const result = normalize(updated, start + pasted.length);
    editor.textContent = result.text;
    setCaret(result.caret);
  });
})();
