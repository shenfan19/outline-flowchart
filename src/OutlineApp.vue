<template>
  <div class="bf-root" :style="rootStyle">
    <RailDock :state="dock" @overview="overview" @change="saveSettings">
      <RailCard :title="noteName" :collapsible="false">
        <div class="bf-stats">{{ sectionCount }} headings · {{ links.length }} links · {{ totalWords }} words</div>
        <div class="bf-buttons">
          <button class="mod-cta" title="Fit everything in the view" @click="overview">Overview</button>
          <button :disabled="!undoStack.length" title="Undo the last change to the note (Ctrl+Z, Cmd+Z on a Mac)" @click="undo">Undo</button>
          <button :disabled="!redoStack.length" title="Redo the change just undone (Ctrl+Shift+Z or Ctrl+Y)" @click="redo">Redo</button>
          <button title="Put the sections of the note in reading order" @click="reorderNote">Reorder</button>
        </div>
      </RailCard>
      <ViewCard :view="view" :levels="levelCount" @change="onSettingsChange" @fold="foldTo" />
      <FilterCard :filter="filter" :tags="noteTags" :active="filterActive" :match-count="filtered.matched.size" @change="onFilterChange" />
      <StyleCard :settings="style" @change="onSettingsChange" />
    </RailDock>

    <div v-if="error" class="bf-message bf-message--error">{{ error }}</div>
    <div v-else-if="loaded && sectionCount === 0" class="bf-message">
      This note has no headings yet. Each heading becomes a box here, and headings under it branch off beside it. Drag from the dot on a box to another box to say which comes first.
    </div>
    <div v-else-if="filterActive && filtered.matched.size === 0" class="bf-message">
      No section matches the filter.
    </div>

    <VueFlow
      :nodes="nodes"
      :edges="edges"
      :node-types="NODE_TYPES"
      :zoom-on-double-click="false"
      :delete-key-code="['Backspace', 'Delete']"
      :min-zoom="0.1"
      class="bf-canvas"
      @nodes-initialized="onNodesInitialized"
      @node-drag="onNodeDrag"
      @node-drag-stop="onNodeDragStop"
      @selection-drag="onSelectionDrag"
      @selection-drag-stop="onSelectionDragStop"
      @node-click="onNodeClick"
      @pane-click="selectedId = null"
      @node-double-click="onNodeDoubleClick"
      @node-context-menu="onNodeContextMenu"
      @connect="onConnect"
      @connect-start="onConnectStart"
      @connect-end="onConnectEnd"
      @edges-change="onEdgesChange"
      @edge-context-menu="onEdgeContextMenu"
    >
      <Background />
    </VueFlow>
  </div>
</template>

<script setup>
import { computed, markRaw, nextTick, onMounted, onUnmounted, reactive, ref, shallowRef } from 'vue';
import { VueFlow, MarkerType, useVueFlow } from '@vue-flow/core';
import { Background } from '@vue-flow/background';
import '@vue-flow/core/dist/style.css';
import '@vue-flow/core/dist/theme-default.css';
import { Menu, Notice, TFile } from 'obsidian';
import SectionNode from './components/SectionNode.vue';
import RailDock from './components/RailDock.vue';
import RailCard from './components/RailCard.vue';
import ViewCard from './components/ViewCard.vue';
import StyleCard from './components/StyleCard.vue';
import FilterCard from './components/FilterCard.vue';
import { getApp, getPlugin } from './pluginContext';
import {
  parseOutline, renameHeading, insertSection, headingProblem
} from './outline/outline.js';
import {
  readLinks, sectionLinks, readingOrder, addLink, removeLink, refreshLinkTitles, reorderByFlow,
  linkInNoteOrder, moveInFlow, promoteTarget, demoteTarget
} from './outline/links.js';
import { layoutOutline, dropTarget, HANDLES } from './outline/layout.js';
import { sectionTexts } from './outline/sectionText.js';
import { applyFilter, emptyFilter, isActive } from './outline/filter.js';
import { loadView, loadStyle, boxHeight } from './view/settings.js';
import { SidePane } from './ui/openInPane.js';
import { promptText } from './ui/prompt';

const props = defineProps({
  filePath: {
    type: String,
    required: true
  },
  // Called once with {undo, redo}, for the keys the view handles.
  bindCommands: {
    type: Function,
    default: null
  }
});

const app = getApp();
const plugin = getPlugin();
const pane = new SidePane(app);
const { fitView } = useVueFlow();

// Registered once, not through a <template #node-section> slot: a slot is a
// new function on every render, which Vue Flow takes for a new component
// type and so remounts every node.
const NODE_TYPES = { section: markRaw(SectionNode) };

const content = ref('');
const loaded = ref(false);
const error = ref(null);
// Bumped to make Vue Flow put every box back where the layout says, e.g.
// after a drag that changed nothing.
const layoutVersion = ref(0);
const undoStack = shallowRef([]);
const redoStack = shallowRef([]);

// ---- Settings -------------------------------------------------------------

// View, style and the dock are shared by every note; folded sections are
// kept per note. A filter is for the moment and is not saved.
const view = reactive(loadView());
const style = reactive(loadStyle());
const dock = reactive({ open: true, x: 12, y: 12 });
const collapsed = ref(new Set());
const filter = reactive(emptyFilter());

let saveTimer = null;
const SAVE_DELAY_MS = 400;

const saveSettings = () => {
  if (saveTimer) activeWindow.clearTimeout(saveTimer);
  saveTimer = activeWindow.setTimeout(async () => {
    saveTimer = null;
    const data = (await plugin?.loadData()) ?? {};
    const folded = { ...(data.collapsed ?? {}) };
    if (collapsed.value.size) folded[props.filePath] = [...collapsed.value];
    else delete folded[props.filePath];
    await plugin?.saveData({ ...data, view: { ...view }, style: { ...style }, dock: { ...dock }, collapsed: folded });
  }, SAVE_DELAY_MS);
};

const refit = async () => {
  await nextTick();
  activeWindow.setTimeout(() => fitView({ padding: 0.15 }), 30);
};

const onSettingsChange = (relayout) => {
  saveSettings();
  if (relayout) void refit();
};

const onFilterChange = () => {
  if (filter.hide) void refit();
};

// Theme colors, read from the CSS variables so that SVG markers, which do
// not take var(), get them too. Read again when the theme changes.
const themeVersion = ref(0);
const themeColor = (name, fallback) => {
  void themeVersion.value;
  const value = activeDocument.body ? getComputedStyle(activeDocument.body).getPropertyValue(name).trim() : '';
  return value || fallback;
};

const rootStyle = computed(() => ({
  '--bf-font': style.fontFamily || 'inherit',
  '--bf-font-size': `${style.fontSize}px`,
  '--bf-preview-size': `${style.previewSize}px`,
  '--bf-text': style.textColor || 'var(--text-normal, #222)',
  '--bf-bg': style.backgroundColor || 'var(--background-primary, #fff)',
  '--bf-border': style.borderColor || 'var(--background-modifier-border, #d0d4da)'
}));

// ---- The note ---------------------------------------------------------------

const noteName = computed(() => props.filePath.slice(props.filePath.lastIndexOf('/') + 1).replace(/\.md$/i, ''));
const read = computed(() => readLinks(content.value));
const outline = computed(() => read.value.outline);
const sectionCount = computed(() => outline.value.sections.length);
const links = computed(() => sectionLinks(read.value));
const reading = computed(() => readingOrder(read.value));
const texts = computed(() => sectionTexts(outline.value));
const totalWords = computed(() => [...texts.value.values()].reduce((n, t) => n + t.words, 0));
const baseLevel = computed(() => (outline.value.roots.length ? Math.min(...outline.value.roots.map((r) => r.level)) : 1));
const levelCount = computed(() => outline.value.sections.reduce((n, s) => Math.max(n, s.level - baseLevel.value + 1), 0));

const noteTags = computed(() => {
  const tags = new Set();
  for (const t of texts.value.values()) for (const tag of t.tags) tags.add(tag);
  return [...tags].sort((a, b) => a.localeCompare(b));
});

const filterActive = computed(() => isActive(filter));
const filtered = computed(() => applyFilter(outline.value.sections, texts.value, filter));

const layoutOptions = computed(() => ({
  flow: view.flow,
  branch: view.branch,
  align: view.align,
  boxWidth: style.boxWidth,
  boxHeight: boxHeight(view, style)
}));

const items = computed(() => layoutOutline(outline.value.roots, {
  ...layoutOptions.value,
  order: reading.value.order,
  collapsed: collapsed.value,
  visible: filtered.value.visible
}));

const itemById = computed(() => new Map(items.value.map((i) => [i.id, i])));

// The box a section is drawn in: its own, or the nearest one above it when
// it is folded away or filtered out.
const shownAs = (id) => {
  let s = outline.value.sections.find((x) => x.id === id);
  while (s && !itemById.value.has(s.id)) s = s.parent;
  return s ? s.id : null;
};

// Place of each section in reading order among its siblings, from 1.
const rankOf = computed(() => {
  const ranks = new Map();
  for (const ids of reading.value.order.values()) ids.forEach((id, i) => ranks.set(id, i + 1));
  return ranks;
});

// One hue per heading level, so the levels are told apart at a glance.
const HUES = [215, 150, 35, 280, 0, 95];

const toggleCollapse = (id) => {
  const next = new Set(collapsed.value);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  collapsed.value = next;
  saveSettings();
};

// Folds every section from level `n` on, counted from the top level as 1;
// 'all' unfolds everything.
const foldTo = (n) => {
  collapsed.value = n === 'all'
    ? new Set()
    : new Set(outline.value.sections.filter((s) => s.children.length && s.level - baseLevel.value + 1 >= n).map((s) => s.id));
  saveSettings();
  void refit();
};

const nodes = computed(() => {
  void layoutVersion.value;
  const { matched } = filtered.value;
  const marking = filterActive.value;
  return items.value.map((item) => {
    const info = texts.value.get(item.id);
    let state = null;
    if (marking) state = matched.has(item.id) ? 'match' : (filter.hide ? null : 'dim');
    return {
      id: item.id,
      type: 'section',
      position: { x: item.x, y: item.y },
      style: { width: `${item.width}px`, height: `${item.height}px` },
      data: {
        text: item.section.text,
        level: item.section.level,
        hue: view.levelColors ? HUES[item.column % HUES.length] : null,
        rank: view.showNumbers ? rankOf.value.get(item.id) : null,
        words: view.showWords ? (info?.words ?? 0) : null,
        previewLines: view.previewLines,
        preview: info?.text ?? '',
        hasChildren: item.section.children.length > 0,
        collapsed: item.collapsed,
        hiddenCount: item.hiddenCount,
        state,
        onToggle: () => toggleCollapse(item.id)
      },
      // Taking a heading out of the note is not something a key press on the
      // canvas should do.
      deletable: false
    };
  });
});

// ---- Edges ------------------------------------------------------------------

// A link leaves the side of its box that faces the other box.
const pickHandles = (a, b) => {
  const dx = (b.x + b.width / 2) - (a.x + a.width / 2);
  const dy = (b.y + b.height / 2) - (a.y + a.height / 2);
  if (Math.abs(dx) > Math.abs(dy)) return HANDLES[dx >= 0 ? 'right' : 'left'];
  return HANDLES[dy >= 0 ? 'down' : 'up'];
};

const LOOP_COLOR = '#d32f2f';
const IMPLIED_PREFIX = 'implied:';
const TREE_PREFIX = 'tree:';
const PROXY_PREFIX = 'proxy:';
const PREVIEW_PREFIX = 'preview:';

const selectedId = ref(null);

// Neighbours in reading order that no link of their own orders: the order
// they have comes from the note. Shown as dashed arrows so the canvas reads
// as a flow from the start; nothing is written to the note for them.
const impliedLinks = computed(() => {
  if (!view.showImplied) return [];
  const linked = new Set(links.value.map((l) => `${l.source}->${l.target}`));
  const out = [];
  for (const ids of reading.value.order.values()) {
    const shown = ids.filter((id) => itemById.value.has(id));
    for (let i = 0; i + 1 < shown.length; i++) {
      if (!linked.has(`${shown[i]}->${shown[i + 1]}`)) out.push({ source: shown[i], target: shown[i + 1] });
    }
  }
  return out;
});

// Two kinds of line, each with its own width and color from Style:
// branches, plain lines from a section to its subsections, show the
// structure; links, straight arrows, set the reading order.
//
// Vue Flow sizes an arrowhead in
// units of the line width, so dividing by it keeps the arrow at arrowSize
// pixels on screen.
const marker = (color, width) => ({ type: MarkerType.ArrowClosed, width: style.arrowSize / width, height: style.arrowSize / width, color });

const edges = computed(() => {
  const at = itemById.value;
  const width = style.linkWidth;
  const linkColor = style.linkColor || themeColor('--text-normal', '#333333');
  const branchColor = style.branchColor || themeColor('--text-muted', '#777777');
  const faint = themeColor('--text-faint', '#9aa0a6');
  const accent = themeColor('--interactive-accent', '#5b6ee1');
  const sides = (a, b) => (a && b ? pickHandles(a, b) : HANDLES.down);

  // Branches: a plain line from each section to each subsection, leaving
  // on the side the subsections branch off to. Not a link, and never
  // selectable.
  const tree = items.value.filter((i) => i.parentId && at.has(i.parentId)).map((i) => ({
    id: `${TREE_PREFIX}${i.parentId}->${i.id}`,
    source: i.parentId,
    target: i.id,
    sourceHandle: HANDLES[view.branch].source,
    targetHandle: HANDLES[view.branch].target,
    type: style.branchShape,
    deletable: false,
    selectable: false,
    focusable: false,
    class: 'bf-tree',
    style: { stroke: branchColor, strokeWidth: style.branchWidth }
  }));

  const implied = impliedLinks.value.map((link) => {
    const handles = sides(at.get(link.source), at.get(link.target));
    return {
      id: `${IMPLIED_PREFIX}${link.source}->${link.target}`,
      source: link.source,
      target: link.target,
      sourceHandle: handles.source,
      targetHandle: handles.target,
      type: 'straight',
      zIndex: 1000,
      deletable: false,
      class: 'bf-implied',
      style: { stroke: faint, strokeWidth: width, strokeDasharray: '5 4' },
      markerEnd: marker(faint, width)
    };
  });

  // A link with an end folded away or filtered out is drawn to the box
  // that end is shown in, once per pair of boxes, and cannot be deleted
  // from there.
  const real = [];
  const proxies = new Map();
  for (const link of links.value) {
    const loop = reading.value.loopLinks.has(`${link.source}->${link.target}`);
    const source = shownAs(link.source);
    const target = shownAs(link.target);
    if (!source || !target || source === target) continue;
    const proxy = source !== link.source || target !== link.target;
    const hl = selectedId.value && (link.source === selectedId.value || link.target === selectedId.value);
    // A link the box being dragged would take away, faded and broken.
    const cut = dragPreview.value?.removed.has(`${link.source}->${link.target}`);
    const color = loop ? LOOP_COLOR : (hl ? accent : linkColor);
    const w = hl ? width + 1 : width;
    const handles = sides(at.get(source), at.get(target));
    const edge = {
      id: proxy ? `${PROXY_PREFIX}${source}->${target}` : `${link.source}->${link.target}`,
      source,
      target,
      sourceHandle: handles.source,
      targetHandle: handles.target,
      type: 'straight',
      zIndex: 1000,
      style: {
        stroke: color,
        strokeWidth: w,
        ...(proxy && { strokeDasharray: '2 3' }),
        ...(cut && { strokeDasharray: '3 6', opacity: 0.35 })
      },
      markerEnd: marker(color, w),
      ...(proxy && { deletable: false, class: 'bf-proxy' })
    };
    if (proxy) proxies.set(edge.id, edge);
    else real.push(edge);
  }
  // The links the drop would add, in the accent color, dashed.
  const added = (dragPreview.value?.added ?? []).flatMap((link) => {
    const source = shownAs(link.source);
    const target = shownAs(link.target);
    if (!source || !target || source === target) return [];
    const handles = sides(at.get(source), at.get(target));
    return [{
      id: `${PREVIEW_PREFIX}${link.source}->${link.target}`,
      source,
      target,
      sourceHandle: handles.source,
      targetHandle: handles.target,
      type: 'straight',
      zIndex: 1001,
      deletable: false,
      selectable: false,
      focusable: false,
      class: 'bf-preview',
      style: { stroke: accent, strokeWidth: width + 1, strokeDasharray: '6 4' },
      markerEnd: marker(accent, width + 1)
    }];
  });
  return [...tree, ...implied, ...real, ...proxies.values(), ...added];
});

const file = () => {
  const f = app.vault.getAbstractFileByPath(props.filePath);
  return f instanceof TFile ? f : null;
};

// ---- Reading --------------------------------------------------------------

// The first time the boxes are on the canvas and measured, everything is
// fitted in the view.
let fitted = false;
const onNodesInitialized = () => {
  if (fitted) return;
  fitted = true;
  fitView({ padding: 0.15 });
};

const load = async () => {
  const f = file();
  if (!f) {
    error.value = `Note not found: ${props.filePath}`;
    return;
  }
  const text = await app.vault.cachedRead(f);
  error.value = null;
  if (text !== content.value) content.value = text;
  loaded.value = true;
};

// Edits made anywhere else, e.g. in the note itself, show up after the
// typing stops.
const RELOAD_DELAY_MS = 300;
let reloadTimer = null;
let modifyRef = null;
let cssRef = null;

const scheduleReload = () => {
  if (reloadTimer) activeWindow.clearTimeout(reloadTimer);
  reloadTimer = activeWindow.setTimeout(() => {
    reloadTimer = null;
    void load();
  }, RELOAD_DELAY_MS);
};

// A note opened for the first time, with no flow callout yet, gets its
// sections linked in the order of the note, so it opens as a flow. A note
// that has a callout, even an empty one, is left as it is: its links are
// the user's own.
const linkNewNote = async () => {
  if (read.value.callout || sectionCount.value < 2) return;
  let added = 0;
  await edit((text) => {
    if (readLinks(text).callout) return text;
    const result = linkInNoteOrder(text);
    added = result.added;
    return result.content;
  });
  if (added) new Notice(`Linked ${added} sections in the order of the note. Undo removes the links.`);
};

onMounted(async () => {
  const data = (await plugin?.loadData()) ?? {};
  Object.assign(view, loadView(data.view));
  Object.assign(style, loadStyle(data.style, data.view));
  if (data.dock) {
    if (typeof data.dock.open === 'boolean') dock.open = data.dock.open;
    if (Number.isFinite(data.dock.x)) dock.x = data.dock.x;
    if (Number.isFinite(data.dock.y)) dock.y = data.dock.y;
  }
  const folded = data.collapsed?.[props.filePath];
  if (Array.isArray(folded)) collapsed.value = new Set(folded);
  props.bindCommands?.({ undo, redo });
  await load();
  await linkNewNote();
  modifyRef = app.vault.on('modify', (f) => {
    if (f.path === props.filePath) scheduleReload();
  });
  cssRef = app.workspace.on('css-change', () => themeVersion.value++);
});

onUnmounted(() => {
  if (modifyRef) app.vault.offref(modifyRef);
  if (cssRef) app.workspace.offref(cssRef);
  if (reloadTimer) activeWindow.clearTimeout(reloadTimer);
});

const overview = () => fitView({ padding: 0.15 });

// ---- Editing --------------------------------------------------------------

// Every change goes through the note's current text, found again by
// heading id, so a move never works on line numbers that went stale while
// the note was being edited elsewhere. The new text is shown at once rather
// than after the vault reports the change.
const edit = async (transform) => {
  const f = file();
  if (!f) return;
  let before = null;
  let after = null;
  await app.vault.process(f, (text) => {
    before = text;
    after = transform(text);
    // Keeps the titles in the flow callout as the headings read now.
    if (after !== before) after = refreshLinkTitles(after);
    return after;
  });
  if (after !== null && after !== before) {
    undoStack.value = [...undoStack.value.slice(-(UNDO_LIMIT - 1)), { before, after }];
    redoStack.value = [];
    content.value = after;
  }
  layoutVersion.value++;
};

const UNDO_LIMIT = 30;

const sectionIn = (text, id) => (id === null ? null : parseOutline(text).sections.find((s) => s.id === id) ?? null);

// Moves sections under `parentId`, right after `afterId` in reading order,
// and rewires their links to match; see moveInFlow. A move that cannot be
// done says why and changes nothing.
const moveInNote = (ids, parentId, afterId) =>
  edit((text) => {
    const r = moveInFlow(text, ids, parentId, afterId);
    if (r.problem) new Notice(r.problem);
    return r.content;
  });

const renameById = async (id) => {
  const section = sectionIn(content.value, id);
  if (!section) return;
  const text = await promptText(app, { title: 'Rename heading', value: section.text, submitText: 'Rename', validate: headingProblem });
  if (!text || text === section.text) return;
  await edit((note) => {
    const s = sectionIn(note, id);
    return s ? renameHeading(note, s.line, text) : note;
  });
};

// A new empty section under `parentId` (null for a chapter) at `index`,
// unfolding the parent so it shows.
const addSection = async (parentId, index, title) => {
  const text = await promptText(app, { title, submitText: 'Add', validate: headingProblem });
  if (!text) return;
  if (parentId && collapsed.value.has(parentId)) toggleCollapse(parentId);
  await edit((note) => {
    const parent = sectionIn(note, parentId);
    if (parentId !== null && !parent) return note;
    const out = insertSection(note, parent ? parent.line : null, index, text);
    if (out === note) new Notice('Markdown has no heading level below 6.');
    return out;
  });
};

// ---- Links ------------------------------------------------------------------

// Dragging from the dot on a box to another box: the first comes before the
// second. Written to the flow callout at once.
const linkSections = (source, target) =>
  edit((text) => {
    const a = sectionIn(text, source);
    const b = sectionIn(text, target);
    return a && b ? addLink(text, a.line, b.line) : text;
  });

// Vue Flow only reports a connection when the drag ends on or near a dot of
// the other box. A drag that ends anywhere on another box links to that box
// too, so one need not aim for a dot.
let pendingLink = null;

const onConnectStart = ({ nodeId }) => {
  pendingLink = { source: nodeId, connected: false };
};

const onConnect = ({ source, target }) => {
  if (pendingLink) pendingLink.connected = true;
  void linkSections(source, target);
};

const pointOf = (event) => {
  const p = event?.changedTouches?.[0] ?? event;
  return p && p.clientX !== undefined ? { x: p.clientX, y: p.clientY } : null;
};

const onConnectEnd = (event) => {
  const drag = pendingLink;
  pendingLink = null;
  if (!drag || drag.connected) return;
  const point = pointOf(event);
  if (!point) return;
  // The box under the pointer; the connection line itself is not
  // hit-tested.
  const hit = activeDocument.elementsFromPoint(point.x, point.y)
    .map((el) => el.closest?.('.bf-canvas .vue-flow__node'))
    .find((el) => el && el.dataset.id !== drag.source);
  if (hit) void linkSections(drag.source, hit.dataset.id);
};

const unlink = (sourceId, targetId) =>
  edit((text) => {
    const r = readLinks(text);
    const a = r.sections.find((s) => s.id === sourceId);
    const b = r.sections.find((s) => s.id === targetId);
    return a?.blockId && b?.blockId ? removeLink(text, a.blockId, b.blockId) : text;
  });

const isDrawnOnly = (id) => [IMPLIED_PREFIX, TREE_PREFIX, PROXY_PREFIX, PREVIEW_PREFIX].some((p) => id.startsWith(p));

// A selected link removed with Delete or Backspace.
const onEdgesChange = (changes) => {
  for (const change of changes) {
    if (change.type !== 'remove' || isDrawnOnly(change.id)) continue;
    const edge = edges.value.find((e) => e.id === change.id);
    if (edge) void unlink(edge.source, edge.target);
  }
};

const onEdgeContextMenu = ({ event, edge }) => {
  event.preventDefault();
  if (edge.id.startsWith(TREE_PREFIX)) return;
  const menu = new Menu();
  if (edge.id.startsWith(IMPLIED_PREFIX)) {
    menu.addItem((item) => item.setTitle('Make this a link').setIcon('link').onClick(() => linkSections(edge.source, edge.target)));
    menu.showAtMouseEvent(event);
    return;
  }
  menu.addItem((item) => item.setTitle('Open the earlier heading').setIcon('arrow-left').onClick(() => openSection(edge.source)));
  menu.addItem((item) => item.setTitle('Open the later heading').setIcon('arrow-right').onClick(() => openSection(edge.target)));
  if (!edge.id.startsWith(PROXY_PREFIX)) {
    menu.addSeparator();
    menu.addItem((item) => item.setTitle('Delete link').setIcon('trash').onClick(() => unlink(edge.source, edge.target)));
  }
  menu.showAtMouseEvent(event);
};

// Puts every group of sibling sections in the note in reading order.
const reorderNote = async () => {
  const before = content.value;
  await edit((text) => reorderByFlow(text));
  if (content.value === before) new Notice('The note is already in reading order.');
};

// Undo puts the note back as it was before the last change, and redo puts
// that change back; either is skipped when the note was edited since, so
// neither can overwrite newer text.
const replay = async (from, to, step, kind) => {
  const f = file();
  if (!step || !f) return;
  const [expected, next] = kind === 'undo' ? [step.after, step.before] : [step.before, step.after];
  let done = false;
  await app.vault.process(f, (text) => {
    if (text !== expected) return text;
    done = true;
    return next;
  });
  from.value = from.value.slice(0, -1);
  if (done) {
    content.value = next;
    to.value = [...to.value, step];
  } else {
    new Notice(`The note was edited since, so the change was not ${kind === 'undo' ? 'undone' : 'redone'}.`);
  }
  layoutVersion.value++;
};

const undo = () => replay(undoStack, redoStack, undoStack.value[undoStack.value.length - 1], 'undo');
const redo = () => replay(redoStack, undoStack, redoStack.value[redoStack.value.length - 1], 'redo');

// ---- Dragging -------------------------------------------------------------

// Center of a node being dragged, in canvas coordinates; every box is
// top-level, so its position is already absolute.
const centerOf = (node) => ({
  x: node.computedPosition.x + (node.dimensions?.width ?? 0) / 2,
  y: node.computedPosition.y + (node.dimensions?.height ?? 0) / 2
});

// The section a drop would go under is outlined while dragging. Done on the
// element directly, so the node list is not rebuilt on every mouse move.
let markedEl = null;
const markDropFrame = (id) => {
  const el = id === null ? null : activeDocument.querySelector(`.bf-canvas .vue-flow__node[data-id="${CSS.escape(id)}"]`);
  if (el === markedEl) return;
  markedEl?.classList.remove('bf-drop');
  el?.classList.add('bf-drop');
  markedEl = el;
};

// Where the boxes being dragged would land, and the links that move would
// take away and add, drawn on the canvas until they are dropped. Worked
// out again only when the place changes.
const dragPreview = shallowRef(null);

const dragIds = (node, nodes) => (nodes?.length ? nodes.map((n) => n.id) : [node.id]);

const dropFor = (node, nodes) => {
  const ids = dragIds(node, nodes);
  const { x, y } = centerOf(node);
  const target = dropTarget(items.value, ids, x, y, { ...layoutOptions.value, order: reading.value.order });
  return { ids, ...target, key: `${ids.join('\n')}|${target.parentId}|${target.afterId}` };
};

const onNodeDrag = ({ node, nodes }) => {
  const drop = dropFor(node, nodes);
  markDropFrame(drop.parentId);
  if (dragPreview.value?.key === drop.key) return;
  const { content: after, problem } = moveInFlow(content.value, drop.ids, drop.parentId, drop.afterId);
  const keyOf = (l) => `${l.source}->${l.target}`;
  const now = new Set(links.value.map(keyOf));
  const next = problem ? [] : sectionLinks(readLinks(after));
  const kept = new Set(next.map(keyOf));
  dragPreview.value = {
    key: drop.key,
    removed: problem ? new Set() : new Set([...now].filter((k) => !kept.has(k))),
    added: next.filter((l) => !now.has(keyOf(l)))
  };
};

const onNodeDragStop = ({ node, nodes }) => {
  markDropFrame(null);
  dragPreview.value = null;
  const drop = dropFor(node, nodes);
  void moveInNote(drop.ids, drop.parentId, drop.afterId);
};

// Boxes selected together and dragged by their selection frame: the first
// of them in reading order stands for the drop.
const leadOf = (nodes) => {
  const rank = new Map(items.value.map((i, k) => [i.id, k]));
  return [...nodes].sort((a, b) => (rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0))[0];
};
const onSelectionDrag = ({ nodes }) => nodes.length && onNodeDrag({ node: leadOf(nodes), nodes });
const onSelectionDragStop = ({ nodes }) => nodes.length && onNodeDragStop({ node: leadOf(nodes), nodes });

// ---- Opening and menus ----------------------------------------------------

const openSection = (id) => {
  const section = sectionIn(content.value, id);
  if (!section) return;
  void pane.open(props.filePath, (editor) => ({ line: section.line, ch: editor.getLine(section.line).length }));
};

// Clicking a box marks its links, the ones it starts and the ones it ends.
const onNodeClick = ({ node }) => {
  selectedId.value = node.id;
};

const onNodeDoubleClick = ({ node }) => openSection(node.id);

const onNodeContextMenu = ({ event, node }) => {
  event.preventDefault();
  const section = sectionIn(content.value, node.id);
  if (!section) return;
  const promote = promoteTarget(read.value, node.id);
  const demote = demoteTarget(read.value, node.id);
  const siblings = section.parent ? section.parent.children : parseOutline(content.value).roots;
  const place = siblings.findIndex((s) => s.id === section.id);
  const menu = new Menu();
  menu.addItem((item) => item.setTitle('Open').setIcon('file-text').onClick(() => openSection(node.id)));
  menu.addItem((item) => item.setTitle('Rename…').setIcon('pencil').onClick(() => renameById(node.id)));
  menu.addSeparator();
  menu.addItem((item) => item.setTitle('Add subsection…').setIcon('corner-down-right')
    .onClick(() => addSection(node.id, section.children.length, `New subsection under “${section.text}”`)));
  menu.addItem((item) => item.setTitle('Add section after…').setIcon('plus')
    .onClick(() => addSection(section.parent ? section.parent.id : null, place + 1, `New section after “${section.text}”`)));
  if (section.children.length) {
    const folded = collapsed.value.has(node.id);
    menu.addItem((item) => item.setTitle(folded ? 'Unfold' : 'Fold').setIcon(folded ? 'chevrons-up-down' : 'chevrons-down-up')
      .onClick(() => toggleCollapse(node.id)));
  }
  menu.addSeparator();
  menu.addItem((item) => item.setTitle('Promote, one level up').setIcon('arrow-up-left')
    .setDisabled(!promote).onClick(() => moveInNote([node.id], promote.parentId, promote.afterId)));
  menu.addItem((item) => item.setTitle('Demote, into the heading above').setIcon('arrow-down-right')
    .setDisabled(!demote).onClick(() => moveInNote([node.id], demote.parentId, demote.afterId)));
  if (undoStack.value.length) {
    menu.addSeparator();
    menu.addItem((item) => item.setTitle('Undo').setIcon('undo').onClick(undo));
  }
  menu.showAtMouseEvent(event);
};
</script>

<style scoped>
.bf-root {
  position: relative;
  width: 100%;
  height: 100%;
}

.bf-canvas {
  width: 100%;
  height: 100%;
}

.bf-stats {
  color: var(--text-muted, #666);
}

.bf-message {
  position: absolute;
  top: 40%;
  left: 50%;
  z-index: 5;
  max-width: 360px;
  transform: translate(-50%, -50%);
  text-align: center;
  color: var(--text-muted, #666);
}

.bf-message--error {
  color: var(--text-error, #d32f2f);
}

/* The section a dragged box would drop under. */
.bf-canvas :deep(.vue-flow__node.bf-drop > .bf-sec) {
  outline: 2px dashed var(--interactive-accent, #5b6ee1);
  outline-offset: 2px;
}

/* Vue Flow draws a selected node's outline for its default node type
   only; give sections a visible one too. */
.bf-canvas :deep(.vue-flow__node.selected > .bf-sec) {
  box-shadow: 0 0 0 2px var(--interactive-accent, #5b6ee1);
}

/* Pointer: an arrow over the canvas and the boxes, a hand on a box's title
   where it is picked up, and while the canvas or a box is dragged. Vue
   Flow's own rules put a hand on the pane and on every node. */
.bf-canvas :deep(.vue-flow__pane),
.bf-canvas :deep(.vue-flow__pane.draggable),
.bf-canvas :deep(.vue-flow__pane.selection),
.bf-canvas :deep(.vue-flow__node),
.bf-canvas :deep(.vue-flow__node.draggable),
.bf-canvas :deep(.vue-flow__nodesselection-rect) {
  cursor: default;
}

.bf-canvas :deep(.vue-flow__pane.dragging),
.bf-canvas :deep(.vue-flow__node.dragging),
.bf-canvas :deep(.vue-flow__node.dragging .bf-sec__text),
.bf-canvas :deep(.vue-flow__nodesselection-rect.dragging) {
  cursor: grabbing;
}

/* The links a drop would add take no clicks. */
.bf-canvas :deep(.vue-flow__edge.bf-preview) {
  pointer-events: none;
}

/* Tree lines are drawn under the boxes and take no clicks. */
.bf-canvas :deep(.vue-flow__edge.bf-tree) {
  pointer-events: none;
}
</style>
