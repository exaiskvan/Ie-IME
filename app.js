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
  // Shift keeps its original behavior: even = attach to next vowel,
  // odd = attach to previous vowel.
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

  // IMPORTANT: Keep the original keystroke sequence separately.
  // Never use the visually reordered output as the next input sequence;
  // doing so would cause an already-paired mark to jump to a later vowel.
  let inputSequence = editor.textContent || '';

  function compose(raw) {
    const chars = Array.from(raw);
    const codes = chars.map(ch => ch.codePointAt(0));
    const onsetFor = new Map();
    const codaFor = new Map();
    const consumed = new Set();

    // Even marks attach to the next available vowel in the ORIGINAL input order.
    // Odd marks attach to the previous available vowel in the ORIGINAL input order.
    for (let i = 0; i < chars.length; i++) {
      const code = codes[i];
      if (!isMark(code)) continue;

      let target = -1;
      if (isOnsetMark(code)) {
        for (let j = i + 1; j < chars.length; j++) {
          if (isTone(codes[j]) && !onsetFor.has(j)) {
            target = j;
            break;
          }
          if (!isTone(codes[j]) && !isMark(codes[j])) break;
        }
        if (target !== -1) onsetFor.set(target, i);
      } else {
        for (let j = i - 1; j >= 0; j--) {
          if (isTone(codes[j]) && !codaFor.has(j)) {
            target = j;
            break;
          }
          if (!isTone(codes[j]) && !isMark(codes[j])) break;
        }
        if (target !== -1) codaFor.set(target, i);
      }
      if (target !== -1) consumed.add(i);
    }

    let output = '';
    for (let i = 0; i < chars.length; i++) {
      if (consumed.has(i)) continue;
      output += chars[i];
      if (isTone(codes[i])) {
        if (onsetFor.has(i)) output += chars[onsetFor.get(i)];
        if (codaFor.has(i)) output += chars[codaFor.get(i)];
      }
    }
    return output;
  }

  function placeCaretAtEnd() {
    editor.focus();
    const selection = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(editor);
    range.collapse(false);
    selection.removeAllRanges();
    selection.addRange(range);
  }

  function render() {
    editor.textContent = compose(inputSequence);
    placeCaretAtEnd();
  }

  function insertCode(code) {
    // The intended workflow is sequential typing. If the user has moved the
    // caret or selected text, start a fresh logical sequence from the visible text.
    const selection = window.getSelection();
    const atEnd = selection && selection.rangeCount &&
      editor.contains(selection.anchorNode) &&
      selection.anchorOffset === (selection.anchorNode.nodeType === Node.TEXT_NODE
        ? selection.anchorNode.textContent.length
        : selection.anchorNode.childNodes.length);

    if (!atEnd && editor.textContent !== compose(inputSequence)) {
      inputSequence = editor.textContent;
    }

    inputSequence += charOf(code);
    render();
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
      return;
    }

    if (event.code === 'Backspace' && document.activeElement === editor) {
      event.preventDefault();
      const chars = Array.from(inputSequence);
      chars.pop();
      inputSequence = chars.join('');
      render();
    }
  });

  editor.addEventListener('paste', event => {
    event.preventDefault();
    const pasted = (event.clipboardData || window.clipboardData).getData('text');
    inputSequence += pasted;
    render();
  });

  // If the user edits the content directly with the mouse/context menu,
  // synchronize the logical sequence to the visible text.
  editor.addEventListener('input', () => {
    inputSequence = editor.textContent;
  });
})();
