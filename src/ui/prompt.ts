import { App, Modal } from 'obsidian';

export type BlockKind = 'doc' | 'text';

export interface PromptOptions {
  title: string;
  value?: string;
  // Hides the name field, for a block whose name is already set.
  fixedName?: boolean;
  // Offer "Document" / "Text block" buttons; without it there is one OK.
  kinds?: boolean;
  defaultKind?: BlockKind;
  // Returns an error message, or null when the name is fine.
  validate?: (name: string) => string | null;
}

export interface PromptResult {
  name: string;
  kind: BlockKind;
}

class BlockPromptModal extends Modal {
  private result: PromptResult | null = null;

  constructor(app: App, private options: PromptOptions, private done: (r: PromptResult | null) => void) {
    super(app);
  }

  onOpen(): void {
    const { contentEl, options } = this;
    this.titleEl.setText(options.title);
    const input = contentEl.createEl('input', { type: 'text', cls: 'bf-prompt-input', value: options.value ?? '' });
    if (options.fixedName) input.hide();
    const error = contentEl.createDiv({ cls: 'bf-prompt-error' });
    const buttons = contentEl.createDiv({ cls: 'modal-button-container' });

    const submit = (kind: BlockKind) => {
      const name = input.value.trim();
      const problem = options.validate?.(name) ?? (name ? null : 'Enter a name.');
      if (problem) {
        error.setText(problem);
        return;
      }
      this.result = { name, kind };
      this.close();
    };

    const defaultKind = options.defaultKind ?? 'doc';
    if (options.kinds) {
      const order: BlockKind[] = defaultKind === 'doc' ? ['doc', 'text'] : ['text', 'doc'];
      for (const kind of order) {
        const button = buttons.createEl('button', { text: kind === 'doc' ? 'Document' : 'Text block' });
        if (kind === defaultKind) button.addClass('mod-cta');
        button.addEventListener('click', () => submit(kind));
      }
    } else {
      const button = buttons.createEl('button', { text: 'OK', cls: 'mod-cta' });
      button.addEventListener('click', () => submit(defaultKind));
    }

    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && !event.isComposing) {
        event.preventDefault();
        submit(defaultKind);
      }
    });
    window.setTimeout(() => {
      input.focus();
      input.select();
    }, 0);
  }

  onClose(): void {
    this.contentEl.empty();
    this.done(this.result);
  }
}

export function promptBlock(app: App, options: PromptOptions): Promise<PromptResult | null> {
  return new Promise((resolve) => new BlockPromptModal(app, options, resolve).open());
}
