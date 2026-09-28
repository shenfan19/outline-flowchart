import { MarkdownView } from 'obsidian';

// Opens notes from the flow view in one side split, reused across clicks
// the way Tasks Flowchart does, so opening several blocks does not pile up
// panes. If the user closes that pane, the next click makes a new one.
export class SidePane {
  constructor(app) {
    this.app = app;
    this.leaf = null;
  }

  // Opens `path` in source mode and puts the cursor where `place(editor)`
  // says ({line, ch}). With `expect` ({line, prefix}), waits for a line that
  // was just written to show up in an already open editor before placing
  // the cursor.
  async open(path, place, expect = null) {
    const file = this.app.vault.getAbstractFileByPath(path);
    if (!file) return;
    const { workspace } = this.app;
    if (!this.leaf || !workspace.getLeafById(this.leaf.id)) {
      this.leaf = workspace.getLeaf('split', 'vertical');
    }
    await this.leaf.openFile(file, { state: { mode: 'source' } });
    const editor = this.leaf.view?.editor;
    if (!editor || !place) return;

    if (expect) {
      for (let attempt = 0; attempt < SYNC_ATTEMPTS; attempt++) {
        if (expect.line < editor.lineCount() && editor.getLine(expect.line).startsWith(expect.prefix)) break;
        await new Promise((resolve) => activeWindow.setTimeout(resolve, SYNC_INTERVAL_MS));
      }
    }

    const pos = place(editor);
    workspace.setActiveLeaf(this.leaf, { focus: true });
    editor.setCursor(pos);
    editor.scrollIntoView({ from: pos, to: pos }, true);
    editor.focus();
    // The click that opened the pane can take focus back to the canvas a
    // moment later; focus the editor again unless the user moved on.
    activeWindow.setTimeout(() => {
      if (workspace.getActiveViewOfType(MarkdownView) === this.leaf?.view && !editor.hasFocus()) editor.focus();
    }, REFOCUS_DELAY_MS);
  }
}

const SYNC_ATTEMPTS = 40;
const SYNC_INTERVAL_MS = 50;
const REFOCUS_DELAY_MS = 150;

export const endOfDocument = (editor) => {
  const line = editor.lastLine();
  return { line, ch: editor.getLine(line).length };
};

// End of the last written line of the "## " section whose heading is on
// `headingLine`, or the line right below the heading when it is empty.
export const endOfSection = (headingLine) => (editor) => {
  let last = headingLine;
  for (let i = headingLine + 1; i < editor.lineCount(); i++) {
    const text = editor.getLine(i);
    if (/^#{1,2}\s/.test(text) || /^\s*(`{3,}|~{3,})\s*blockflow/i.test(text)) break;
    if (text.trim()) last = i;
  }
  if (last === headingLine) {
    if (headingLine + 1 >= editor.lineCount()) editor.replaceRange('\n', { line: headingLine, ch: editor.getLine(headingLine).length });
    return { line: headingLine + 1, ch: editor.getLine(headingLine + 1).length };
  }
  return { line: last, ch: editor.getLine(last).length };
};
