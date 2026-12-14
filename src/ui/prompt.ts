import { App, Modal } from 'obsidian';

export interface PromptOptions {
  title: string;
  value?: string;
  submitText?: string;
  // Returns an error message, or null when the text is fine.
  validate?: (text: string) => string | null;
}

// A one-line text prompt: Enter or the button submits, Escape cancels.
class TextPromptModal extends Modal {
  private result: string | null = null;
  private options: PromptOptions;
  private done: (r: string | null) => void;

  constructor(app: App, options: PromptOptions, done: (r: string | null) => void) {
    super(app);
    this.options = options;
    this.done = done;
  }

  onOpen(): void {
    const { contentEl, options } = this;
    this.titleEl.setText(options.title);
    const input = contentEl.createEl('input', { type: 'text', cls: 'bf-prompt-input', value: options.value ?? '' });
    const error = contentEl.createDiv({ cls: 'bf-prompt-error' });
    const buttons = contentEl.createDiv({ cls: 'modal-button-container' });

    const submit = () => {
      const text = input.value.trim();
      const problem = options.validate?.(text) ?? (text ? null : 'Enter a title.');
      if (problem) {
        error.setText(problem);
        return;
      }
      this.result = text;
      this.close();
    };

    const button = buttons.createEl('button', { text: options.submitText ?? 'OK', cls: 'mod-cta' });
    button.addEventListener('click', submit);
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && !event.isComposing) {
        event.preventDefault();
        submit();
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

export function promptText(app: App, options: PromptOptions): Promise<string | null> {
  return new Promise((resolve) => new TextPromptModal(app, options, resolve).open());
}
