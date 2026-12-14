import { App, Editor, EditorPosition, MarkdownView, TFile, WorkspaceLeaf } from 'obsidian';

// Opens notes from the flow view in one side split, reused across clicks
// the way Tasks Flowchart does, so opening several blocks does not pile up
// panes. If the user closes that pane, the next click makes a new one.
export class SidePane {
  private app: App;
  private leaf: WorkspaceLeaf | null = null;

  constructor(app: App) {
    this.app = app;
  }

  // Opens `path` in source mode and puts the cursor where `place(editor)`
  // says.
  async open(path: string, place: (editor: Editor) => EditorPosition): Promise<void> {
    const file = this.app.vault.getAbstractFileByPath(path);
    if (!(file instanceof TFile)) return;
    const { workspace } = this.app;
    if (!this.leaf || !workspace.getLeavesOfType('markdown').includes(this.leaf)) {
      this.leaf = workspace.getLeaf('split', 'vertical');
    }
    const leaf = this.leaf;
    await leaf.openFile(file, { state: { mode: 'source' } });
    const view = leaf.view;
    if (!(view instanceof MarkdownView)) return;
    const { editor } = view;

    const pos = place(editor);
    workspace.setActiveLeaf(leaf, { focus: true });
    editor.setCursor(pos);
    editor.scrollIntoView({ from: pos, to: pos }, true);
    editor.focus();
    // The click that opened the pane can take focus back to the canvas a
    // moment later; focus the editor again unless the user moved on.
    window.setTimeout(() => {
      if (workspace.getActiveViewOfType(MarkdownView) === view && !editor.hasFocus()) editor.focus();
    }, REFOCUS_DELAY_MS);
  }
}

const REFOCUS_DELAY_MS = 150;
