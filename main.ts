import { ItemView, MarkdownView, Notice, Plugin, Scope, TFile, TFolder, ViewStateResult, WorkspaceLeaf, normalizePath } from 'obsidian';
import { createApp, App as VueApp } from 'vue';
import OutlineApp from './src/OutlineApp.vue';
import { setPlugin } from './src/pluginContext';
import { promptText } from './src/ui/prompt';
import { linkedIds, removeFlowLinks } from './src/outline/cleanup.ts';
import './src/styles.css';

const VIEW_TYPE_OUTLINE_FLOWCHART = 'outline-flowchart-view';
const FLOW_ICON = 'list-tree';
const MARKDOWN_ICON = 'file-text';
const SWITCH_TO_FLOW = 'Switch to outline flowchart';
const SWITCH_TO_MARKDOWN = 'Switch to markdown';
const NEW_NOTE = 'New outline flowchart';
const NEW_NOTE_NAME = 'Untitled flowchart';
// Marks the switch button this plugin puts in the header of a markdown tab.
const ACTION_CLASS = 'bf-switch-action';

export default class OutlineFlowchartPlugin extends Plugin {
	async onload() {
		setPlugin(this);

		this.registerView(VIEW_TYPE_OUTLINE_FLOWCHART, (leaf) => new OutlineFlowchartView(leaf, this));

		this.addRibbonIcon(FLOW_ICON, 'Switch between markdown and outline flowchart', () => {
			const leaf = this.app.workspace.getMostRecentLeaf();
			if (leaf) void this.switchView(leaf);
		});

		this.addCommand({
			id: 'switch-view',
			name: 'Switch between markdown and flowchart',
			checkCallback: (checking) => {
				const leaf = this.app.workspace.getMostRecentLeaf();
				if (!leaf || !switchable(leaf)) return false;
				if (!checking) void this.switchView(leaf);
				return true;
			}
		});

		this.addCommand({
			id: 'new-note',
			name: 'Create new note',
			callback: () => {
				const active = this.app.workspace.getActiveFile();
				void this.createNote(this.app.fileManager.getNewFileParent(active?.path ?? ''));
			}
		});

		this.addCommand({
			id: 'remove-flow-links',
			name: 'Remove links left by earlier versions',
			checkCallback: (checking) => {
				const view = this.app.workspace.getMostRecentLeaf()?.view;
				const path = view instanceof OutlineFlowchartView ? view.filePath : view instanceof MarkdownView ? view.file?.path : null;
				const file = path ? this.app.vault.getFileByPath(path) : null;
				if (!file || file.extension !== 'md') return false;
				if (!checking) void this.removeLinks(file);
				return true;
			}
		});

		this.registerEvent(this.app.workspace.on('file-menu', (menu, file) => {
			if (file instanceof TFolder) {
				menu.addItem((item) => item
					.setTitle(NEW_NOTE)
					.setIcon(FLOW_ICON)
					.onClick(() => this.createNote(file)));
				return;
			}
			if (!(file instanceof TFile) || file.extension !== 'md') return;
			menu.addItem((item) => item
				.setTitle('Open as outline flowchart')
				.setIcon(FLOW_ICON)
				.onClick(() => this.openFlow(file)));
		}));

		// Every markdown tab gets a button in its header that switches the tab
		// to the flowchart, the way the reading view button switches modes.
		this.registerEvent(this.app.workspace.on('layout-change', () => this.addSwitchActions()));
		this.app.workspace.onLayoutReady(() => this.addSwitchActions());

		// A view follows its note when the note is renamed or moved.
		this.registerEvent(this.app.vault.on('rename', (file, oldPath) => {
			for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_OUTLINE_FLOWCHART)) {
				const view = leaf.view;
				if (view instanceof OutlineFlowchartView && view.filePath === oldPath) void view.showFile(file.path);
			}
		}));
	}

	// Stops the canvas in every open view before this copy of the plugin
	// goes away, so no view keeps running code from a copy that was
	// disabled or replaced. The tabs stay open; the header buttons go.
	onunload() {
		for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_OUTLINE_FLOWCHART)) {
			if (leaf.view instanceof OutlineFlowchartView) leaf.view.unmountApp();
		}
		for (const leaf of this.app.workspace.getLeavesOfType('markdown')) {
			leaf.view.containerEl.querySelectorAll(`.${ACTION_CLASS}`).forEach((el) => el.remove());
		}
	}

	private addSwitchActions() {
		for (const leaf of this.app.workspace.getLeavesOfType('markdown')) {
			const view = leaf.view;
			if (!(view instanceof MarkdownView) || view.containerEl.querySelector(`.${ACTION_CLASS}`)) continue;
			view.addAction(FLOW_ICON, SWITCH_TO_FLOW, () => void this.switchView(leaf)).addClass(ACTION_CLASS);
		}
	}

	// Shows the note of `leaf` the other way in the same tab: a markdown
	// tab becomes a flowchart and a flowchart tab becomes markdown.
	async switchView(leaf: WorkspaceLeaf) {
		const view = leaf.view;
		if (view instanceof OutlineFlowchartView && view.filePath) {
			await leaf.setViewState({ type: 'markdown', active: true, state: { file: view.filePath, mode: 'source' } });
		} else if (view instanceof MarkdownView && view.file?.extension === 'md') {
			await leaf.setViewState({ type: VIEW_TYPE_OUTLINE_FLOWCHART, active: true, state: { file: view.file.path } });
		}
	}

	// Opens `file` as a flowchart the way a click in the file list opens a
	// note: in the current tab, or in the tab that already shows it that way.
	async openFlow(file: TFile) {
		const { workspace } = this.app;
		const existing = workspace.getLeavesOfType(VIEW_TYPE_OUTLINE_FLOWCHART)
			.find((leaf) => leaf.view instanceof OutlineFlowchartView && leaf.view.filePath === file.path);
		const leaf = existing ?? workspace.getLeaf(false);
		if (!existing) await leaf.setViewState({ type: VIEW_TYPE_OUTLINE_FLOWCHART, active: true, state: { file: file.path } });
		await workspace.revealLeaf(leaf);
	}

	// Takes the flow callout and block ids of earlier versions out of `file`,
	// but for the ids that this or another note links to.
	async removeLinks(file: TFile) {
		const { metadataCache, vault } = this.app;
		const used = new Set<string>();
		for (const [path, targets] of Object.entries(metadataCache.resolvedLinks)) {
			if (path === file.path || !(file.path in targets)) continue;
			const cache = metadataCache.getCache(path);
			for (const link of [...(cache?.links ?? []), ...(cache?.embeds ?? []), ...(cache?.frontmatterLinks ?? [])]) {
				for (const id of linkedIds(link.link)) used.add(id);
			}
		}
		let changed = false;
		await vault.process(file, (text) => {
			const clean = removeFlowLinks(text, used);
			changed = clean !== text;
			return clean;
		});
		new Notice(changed ? 'Links left by earlier versions removed.' : 'No links left by earlier versions in this note.');
	}

	// Asks for a name, writes a note in `folder` whose only line is a heading
	// with that name, and opens it as a flowchart.
	async createNote(folder: TFolder) {
		const prefix = folder.isRoot() ? '' : `${folder.path}/`;
		const pathOf = (name: string) => normalizePath(`${prefix}${name}.md`);
		const name = await promptText(this.app, {
			title: NEW_NOTE,
			value: freeName(NEW_NOTE_NAME, (n) => !!this.app.vault.getAbstractFileByPath(pathOf(n))),
			submitText: 'Create',
			validate: (text) => {
				if (!text) return 'Enter a name.';
				if (/[\\/:*?"<>|#^[\]]/.test(text)) return 'A name cannot contain \\ / : * ? " < > | # ^ [ ].';
				if (this.app.vault.getAbstractFileByPath(pathOf(text))) return 'A note with this name is already in this folder.';
				return null;
			}
		});
		if (name === null) return;
		const file = await this.app.vault.create(pathOf(name), `# ${name}\n`);
		await this.openFlow(file);
	}
}

const switchable = (leaf: WorkspaceLeaf) =>
	(leaf.view instanceof OutlineFlowchartView && !!leaf.view.filePath)
	|| (leaf.view instanceof MarkdownView && leaf.view.file?.extension === 'md');

// `base`, or `base 1`, `base 2`, ... whichever is not taken yet.
const freeName = (base: string, taken: (name: string) => boolean) => {
	if (!taken(base)) return base;
	let n = 1;
	while (taken(`${base} ${n}`)) n++;
	return `${base} ${n}`;
};

interface FlowViewState extends Record<string, unknown> {
	file?: string;
}

interface FlowCommands {
	undo: () => void;
	redo: () => void;
}

// Text fields keep their own undo, such as the filter's keywords.
const typingIn = (el: Element | null) =>
	!!el && (el.matches('input, textarea') || (el as HTMLElement).isContentEditable);

class OutlineFlowchartView extends ItemView {
	filePath: string | null = null;
	private vueApp: VueApp | null = null;
	private commands: FlowCommands | null = null;
	private plugin: OutlineFlowchartPlugin;

	constructor(leaf: WorkspaceLeaf, plugin: OutlineFlowchartPlugin) {
		super(leaf);
		this.plugin = plugin;
		this.addAction(MARKDOWN_ICON, SWITCH_TO_MARKDOWN, () => void this.plugin.switchView(this.leaf));
		// Undo and redo while this tab is the active one, as in an editor.
		this.scope = new Scope(this.app.scope);
		this.scope.register(['Mod'], 'z', () => this.run('undo'));
		this.scope.register(['Mod', 'Shift'], 'z', () => this.run('redo'));
		this.scope.register(['Mod'], 'y', () => this.run('redo'));
	}

	// Returns false when the key was used, so nothing else acts on it.
	private run(name: keyof FlowCommands) {
		if (!this.commands || typingIn(this.containerEl.doc.activeElement)) return true;
		this.commands[name]();
		return false;
	}

	getViewType() {
		return VIEW_TYPE_OUTLINE_FLOWCHART;
	}

	getDisplayText() {
		return this.filePath ? this.filePath.slice(this.filePath.lastIndexOf('/') + 1).replace(/\.md$/i, '') : 'Outline flowchart';
	}

	getIcon() {
		return FLOW_ICON;
	}

	getState(): Record<string, unknown> {
		return { ...super.getState(), file: this.filePath };
	}

	async setState(state: FlowViewState, result: ViewStateResult) {
		if (typeof state?.file === 'string' && state.file !== this.filePath) {
			this.filePath = state.file;
			this.mount();
		}
		await super.setState(state, result);
	}

	async showFile(path: string) {
		await this.leaf.setViewState({ type: VIEW_TYPE_OUTLINE_FLOWCHART, state: { file: path } });
	}

	async onOpen() {
		this.mount();
	}

	async onClose() {
		this.unmountApp();
	}

	private mount() {
		this.unmountApp();
		const container = this.containerEl.children[1] as HTMLElement;
		container.empty();
		container.addClass('bf-view');
		if (!this.filePath) {
			container.createDiv({ cls: 'bf-view__empty', text: 'Switch a note to this view with the flowchart button in its header, or make one with "Outline Flowchart: Create new note".' });
			return;
		}
		this.vueApp = createApp(OutlineApp, {
			filePath: this.filePath,
			bindCommands: (commands: FlowCommands) => { this.commands = commands; }
		});
		this.vueApp.mount(container);
	}

	unmountApp() {
		if (this.vueApp) {
			this.vueApp.unmount();
			this.vueApp = null;
		}
		this.commands = null;
	}
}
