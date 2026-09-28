import { ItemView, Plugin, TFile, ViewStateResult, WorkspaceLeaf } from 'obsidian';
import { createApp, App as VueApp } from 'vue';
import OutlineApp from './src/OutlineApp.vue';
import { setPlugin } from './src/pluginContext';
import './src/styles.css';

const VIEW_TYPE_OUTLINE_FLOWCHART = 'outline-flowchart-view';

export default class OutlineFlowchartPlugin extends Plugin {
	async onload() {
		setPlugin(this);

		this.registerView(VIEW_TYPE_OUTLINE_FLOWCHART, (leaf) => new OutlineFlowchartView(leaf));

		this.addRibbonIcon('network', 'Open note as outline flowchart', () => {
			const file = this.app.workspace.getActiveFile();
			if (file?.extension === 'md') void this.openFlow(file);
		});

		this.addCommand({
			id: 'open-view',
			name: 'Open current note as outline flowchart',
			checkCallback: (checking) => {
				const file = this.app.workspace.getActiveFile();
				if (file?.extension !== 'md') return false;
				if (!checking) void this.openFlow(file);
				return true;
			}
		});

		this.registerEvent(this.app.workspace.on('file-menu', (menu, file) => {
			if (!(file instanceof TFile) || file.extension !== 'md') return;
			menu.addItem((item) => item
				.setTitle('Open as outline flowchart')
				.setIcon('network')
				.onClick(() => this.openFlow(file)));
		}));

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
	// disabled or replaced. The tabs stay open.
	onunload() {
		for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_OUTLINE_FLOWCHART)) {
			if (leaf.view instanceof OutlineFlowchartView) leaf.view.unmountApp();
		}
	}

	// Opens `file` in an outline flowchart tab, reusing one that already shows it.
	// A note opened for the first time gets its sections linked in note
	// order, see linkNewNote in OutlineApp.vue.
	async openFlow(file: TFile) {
		const { workspace } = this.app;
		const existing = workspace.getLeavesOfType(VIEW_TYPE_OUTLINE_FLOWCHART)
			.find((leaf) => leaf.view instanceof OutlineFlowchartView && leaf.view.filePath === file.path);
		const leaf = existing ?? workspace.getLeaf('tab');
		if (!existing) await leaf.setViewState({ type: VIEW_TYPE_OUTLINE_FLOWCHART, active: true, state: { file: file.path } });
		await workspace.revealLeaf(leaf);
	}
}

interface FlowViewState extends Record<string, unknown> {
	file?: string;
}

class OutlineFlowchartView extends ItemView {
	filePath: string | null = null;
	private vueApp: VueApp | null = null;

	constructor(leaf: WorkspaceLeaf) {
		super(leaf);
	}

	getViewType() {
		return VIEW_TYPE_OUTLINE_FLOWCHART;
	}

	getDisplayText() {
		return this.filePath ? this.filePath.slice(this.filePath.lastIndexOf('/') + 1).replace(/\.md$/i, '') : 'Outline flowchart';
	}

	getIcon() {
		return 'network';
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
			container.createDiv({ cls: 'bf-view__empty', text: 'Open a note with "Open current note as outline flowchart".' });
			return;
		}
		this.vueApp = createApp(OutlineApp, { filePath: this.filePath });
		this.vueApp.mount(container);
	}

	unmountApp() {
		if (this.vueApp) {
			this.vueApp.unmount();
			this.vueApp = null;
		}
	}
}
