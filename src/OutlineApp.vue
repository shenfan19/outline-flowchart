<template>
  <div class="bf-root">
    <div class="bf-rail">
      <div class="bf-card">
        <div class="bf-card__title" :title="filePath">{{ noteName }}</div>
        <div class="bf-card__stats">{{ sectionCount }} headings · {{ links.length }} links</div>
        <div class="bf-card__row">
          <button class="mod-cta" title="Fit everything in the view" @click="overview">Overview</button>
          <button class="mod-cta" title="Write the note in reading order to a new note, without the flow markup" @click="exportNote">Export</button>
        </div>
      </div>

      <div class="bf-card">
        <div class="bf-card__label">Edit</div>
        <div class="bf-card__row">
          <button :disabled="!undoStack.length" title="Undo the last change to the note" @click="undo">Undo</button>
          <button :disabled="!redoStack.length" title="Redo the change just undone" @click="redo">Redo</button>
          <button title="Put the sections of the note in reading order" @click="reorderNote">Reorder</button>
        </div>
      </div>

      <div class="bf-card">
        <div class="bf-card__label">View</div>
        <select v-model="direction" class="dropdown" title="Direction the chapters follow each other in" @change="onViewChange">
          <option value="LR">Left to right</option>
          <option value="TB">Top to bottom</option>
        </select>
        <label class="bf-check">
          <input v-model="showNumbers" type="checkbox" @change="onViewChange">
          Show numbers
        </label>
        <label class="bf-check" title="Dashed arrows between neighbouring sections that no link orders yet, in the order of the note">
          <input v-model="showImplied" type="checkbox" @change="onViewChange">
          Show note-order arrows
        </label>
      </div>
    </div>

    <div v-if="error" class="bf-message bf-message--error">{{ error }}</div>
    <div v-else-if="loaded && sectionCount === 0" class="bf-message">
      This note has no headings yet. Each heading becomes a box here, and headings under it are boxes inside it. Drag from the dot on a box to another box to say which comes first.
    </div>

    <VueFlow
      :nodes="nodes"
      :edges="edges"
      :node-types="NODE_TYPES"
      :default-edge-options="{ markerEnd: MarkerType.ArrowClosed }"
      :zoom-on-double-click="false"
      :delete-key-code="['Backspace', 'Delete']"
      :min-zoom="0.1"
      class="bf-canvas"
      @node-drag="onNodeDrag"
      @node-drag-stop="onNodeDragStop"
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
import { computed, markRaw, nextTick, onMounted, onUnmounted, ref, shallowRef } from 'vue';
import { VueFlow, MarkerType, useVueFlow } from '@vue-flow/core';
import { Background } from '@vue-flow/background';
import '@vue-flow/core/dist/style.css';
import '@vue-flow/core/dist/theme-default.css';
import { Menu, Notice, TFile } from 'obsidian';
import SectionNode from './components/SectionNode.vue';
import { getApp, getPlugin } from './pluginContext';
import {
  parseOutline, moveSection, moveProblem, promoteTarget, demoteTarget
} from './outline/outline.js';
import {
  readLinks, sectionLinks, readingOrder, addLink, removeLink, refreshLinkTitles, reorderByFlow, exportText,
  linkInNoteOrder
} from './outline/links.js';
import { layoutOutline, dropTarget } from './outline/layout.js';
import { SidePane } from './ui/openInPane.js';

const props = defineProps({
  filePath: {
    type: String,
    required: true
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
const direction = ref('LR');
const showNumbers = ref(true);
const showImplied = ref(true);
// Bumped to make Vue Flow put every box back where the layout says, e.g.
// after a drag that changed nothing.
const layoutVersion = ref(0);
const undoStack = shallowRef([]);
const redoStack = shallowRef([]);

const noteName = computed(() => props.filePath.slice(props.filePath.lastIndexOf('/') + 1).replace(/\.md$/i, ''));
const read = computed(() => readLinks(content.value));
const outline = computed(() => read.value.outline);
const sectionCount = computed(() => outline.value.sections.length);
const links = computed(() => sectionLinks(read.value));
const reading = computed(() => readingOrder(read.value));

// Links between top-level sections, lifted from links between anything
// inside them; they decide the lanes chapters are spread over.
const rootLinks = computed(() => {
  const byId = new Map(outline.value.sections.map((s) => [s.id, s]));
  const rootOf = (s) => {
    let x = s;
    while (x.parent) x = x.parent;
    return x;
  };
  const seen = new Set();
  const out = [];
  for (const link of links.value) {
    const a = rootOf(byId.get(link.source));
    const b = rootOf(byId.get(link.target));
    const key = `${a.id}->${b.id}`;
    if (a === b || seen.has(key)) continue;
    seen.add(key);
    out.push({ source: a.id, target: b.id });
  }
  return out;
});

const items = computed(() => layoutOutline(outline.value.roots, direction.value, reading.value.order, rootLinks.value));

// Place of each section in reading order among its siblings, from 1.
const rankOf = computed(() => {
  const ranks = new Map();
  for (const ids of reading.value.order.values()) ids.forEach((id, i) => ranks.set(id, i + 1));
  return ranks;
});

const nodes = computed(() => {
  void layoutVersion.value;
  return items.value.map((item) => ({
    id: item.id,
    type: 'section',
    position: { x: item.x, y: item.y },
    ...(item.parentId && { parentNode: item.parentId }),
    style: { width: `${item.width}px`, height: `${item.height}px` },
    data: {
      text: item.section.text,
      level: item.section.level,
      depth: item.depth,
      rank: showNumbers.value ? rankOf.value.get(item.id) : null,
      frame: item.section.children.length > 0
    },
    // Taking a heading out of the note is not something a key press on the
    // canvas should do.
    deletable: false
  }));
});

const HANDLES = {
  right: { source: 'right-source', target: 'left-target' },
  left: { source: 'left-source', target: 'right-target' },
  bottom: { source: 'bottom-source', target: 'top-target' },
  top: { source: 'top-source', target: 'bottom-target' }
};

// A link leaves the side of its box that faces the other box.
const pickHandles = (a, b) => {
  const dx = (b.absX + b.width / 2) - (a.absX + a.width / 2);
  const dy = (b.absY + b.height / 2) - (a.absY + a.height / 2);
  if (Math.abs(dx) > Math.abs(dy)) return HANDLES[dx >= 0 ? 'right' : 'left'];
  return HANDLES[dy >= 0 ? 'bottom' : 'top'];
};

// A link that closes a loop cannot be followed in reading order; red.
const LOOP_COLOR = '#d32f2f';

// Neighbours in reading order that no link of their own orders: the order
// they have comes from the note. Shown as dashed arrows so the canvas reads
// as a flow from the start; nothing is written to the note for them.
const impliedLinks = computed(() => {
  if (!showImplied.value) return [];
  const linked = new Set(links.value.map((l) => `${l.source}->${l.target}`));
  const out = [];
  for (const ids of reading.value.order.values()) {
    for (let i = 0; i + 1 < ids.length; i++) {
      if (!linked.has(`${ids[i]}->${ids[i + 1]}`)) out.push({ source: ids[i], target: ids[i + 1] });
    }
  }
  return out;
});

const IMPLIED_PREFIX = 'implied:';
const IMPLIED_COLOR = 'var(--text-faint, #9aa0a6)';

const edges = computed(() => {
  const at = new Map(items.value.map((i) => [i.id, i]));
  const implied = impliedLinks.value.map((link) => {
    const a = at.get(link.source);
    const b = at.get(link.target);
    const handles = a && b ? pickHandles(a, b) : HANDLES.bottom;
    return {
      id: `${IMPLIED_PREFIX}${link.source}->${link.target}`,
      source: link.source,
      target: link.target,
      sourceHandle: handles.source,
      targetHandle: handles.target,
      zIndex: 1000,
      deletable: false,
      class: 'bf-implied',
      style: { stroke: IMPLIED_COLOR, strokeDasharray: '5 4' },
      markerEnd: { type: MarkerType.ArrowClosed, color: IMPLIED_COLOR }
    };
  });
  return [...implied, ...links.value.map((link) => {
    const a = at.get(link.source);
    const b = at.get(link.target);
    const handles = a && b ? pickHandles(a, b) : HANDLES.bottom;
    const loop = reading.value.loopLinks.has(`${link.source}->${link.target}`);
    return {
      id: `${link.source}->${link.target}`,
      source: link.source,
      target: link.target,
      sourceHandle: handles.source,
      targetHandle: handles.target,
      zIndex: 1000,
      ...(loop && { style: { stroke: LOOP_COLOR }, markerEnd: { type: MarkerType.ArrowClosed, color: LOOP_COLOR } })
    };
  })];
});

const file = () => {
  const f = app.vault.getAbstractFileByPath(props.filePath);
  return f instanceof TFile ? f : null;
};

// ---- Reading --------------------------------------------------------------

let fitted = false;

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
  if (!fitted && sectionCount.value > 0) {
    fitted = true;
    await nextTick();
    activeWindow.setTimeout(() => fitView({ padding: 0.15 }), 50);
  }
};

// Edits made anywhere else, e.g. in the note itself, show up after the
// typing stops.
const RELOAD_DELAY_MS = 300;
let reloadTimer = null;
let modifyRef = null;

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
  const saved = (await plugin?.loadData())?.view;
  if (saved?.direction) direction.value = saved.direction;
  if (typeof saved?.showNumbers === 'boolean') showNumbers.value = saved.showNumbers;
  if (typeof saved?.showImplied === 'boolean') showImplied.value = saved.showImplied;
  await load();
  await linkNewNote();
  modifyRef = app.vault.on('modify', (f) => {
    if (f.path === props.filePath) scheduleReload();
  });
});

onUnmounted(() => {
  if (modifyRef) app.vault.offref(modifyRef);
  if (reloadTimer) activeWindow.clearTimeout(reloadTimer);
});

// View settings are shared by every note and kept in the plugin's data.
const onViewChange = async (event) => {
  if (event?.target?.tagName === 'SELECT') {
    layoutVersion.value++;
    await nextTick();
    fitView({ padding: 0.15 });
  }
  const data = (await plugin?.loadData()) ?? {};
  await plugin?.saveData({
    ...data,
    view: { ...data.view, direction: direction.value, showNumbers: showNumbers.value, showImplied: showImplied.value }
  });
};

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

const moveById = (sectionId, parentId, index) =>
  edit((text) => {
    const section = sectionIn(text, sectionId);
    const parent = sectionIn(text, parentId);
    if (!section || (parentId !== null && !parent)) return text;
    const problem = moveProblem(text, section.line, parent ? parent.line : null);
    if (problem) {
      new Notice(problem);
      return text;
    }
    return moveSection(text, section.line, parent ? parent.line : null, index);
  });

const moveToTarget = (sectionId, target) => (target ? moveById(sectionId, target.parentId, target.index) : null);

const targetFor = (sectionId, find) => {
  const section = sectionIn(content.value, sectionId);
  if (!section) return null;
  const t = find(content.value, section.line);
  if (!t) return null;
  const parent = t.parentLine === null ? null : outline.value.sections.find((s) => s.line === t.parentLine);
  return { parentId: parent ? parent.id : null, index: t.index };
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
// too, which is what a large frame needs: its dots are far from where one
// naturally lets go.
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
  // The innermost box under the pointer; the connection line itself is not
  // hit-tested.
  const hit = document.elementsFromPoint(point.x, point.y)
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

// A selected link removed with Delete or Backspace.
const onEdgesChange = (changes) => {
  for (const change of changes) {
    if (change.type !== 'remove' || change.id.startsWith(IMPLIED_PREFIX)) continue;
    const edge = edges.value.find((e) => e.id === change.id);
    if (edge) void unlink(edge.source, edge.target);
  }
};

const onEdgeContextMenu = ({ event, edge }) => {
  event.preventDefault();
  const menu = new Menu();
  if (edge.id.startsWith(IMPLIED_PREFIX)) {
    menu.addItem((item) => item.setTitle('Make this a link').setIcon('link').onClick(() => linkSections(edge.source, edge.target)));
    menu.showAtMouseEvent(event);
    return;
  }
  menu.addItem((item) => item.setTitle('Open the earlier heading').setIcon('arrow-left').onClick(() => openSection(edge.source)));
  menu.addItem((item) => item.setTitle('Open the later heading').setIcon('arrow-right').onClick(() => openSection(edge.target)));
  menu.addSeparator();
  menu.addItem((item) => item.setTitle('Delete link').setIcon('trash').onClick(() => unlink(edge.source, edge.target)));
  menu.showAtMouseEvent(event);
};

// Puts every group of sibling sections in the note in reading order.
const reorderNote = async () => {
  const before = content.value;
  await edit((text) => reorderByFlow(text));
  if (content.value === before) new Notice('The note is already in reading order.');
};

// Writes the note in reading order, without the flow callout and the block
// ids, to "<note>_export.md" beside it, and opens it.
const exportNote = async () => {
  const f = file();
  if (!f) return;
  const text = exportText(await app.vault.read(f));
  const folder = f.parent && f.parent.path !== '/' ? `${f.parent.path}/` : '';
  const path = `${folder}${f.basename}_export.md`;
  const existing = app.vault.getAbstractFileByPath(path);
  if (existing instanceof TFile) await app.vault.modify(existing, text);
  else await app.vault.create(path, text);
  new Notice(`Exported to ${path}`);
  await pane.open(path, () => ({ line: 0, ch: 0 }));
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

// Center of a node being dragged, in canvas coordinates.
const centerOf = (node) => ({
  x: node.computedPosition.x + (node.dimensions?.width ?? 0) / 2,
  y: node.computedPosition.y + (node.dimensions?.height ?? 0) / 2
});

// The frame a drop would go into is outlined while dragging. Done on the
// element directly, so the node list is not rebuilt on every mouse move.
let markedEl = null;
const markDropFrame = (id) => {
  const el = id === null ? null : document.querySelector(`.bf-canvas .vue-flow__node[data-id="${CSS.escape(id)}"]`);
  if (el === markedEl) return;
  markedEl?.classList.remove('bf-drop');
  el?.classList.add('bf-drop');
  markedEl = el;
};

const onNodeDrag = ({ node }) => {
  const { x, y } = centerOf(node);
  markDropFrame(dropTarget(items.value, node.id, x, y, direction.value).parentId);
};

const onNodeDragStop = ({ node }) => {
  markDropFrame(null);
  const { x, y } = centerOf(node);
  const target = dropTarget(items.value, node.id, x, y, direction.value);
  void moveById(node.id, target.parentId, target.index);
};

// ---- Opening and menus ----------------------------------------------------

const openSection = (id) => {
  const section = sectionIn(content.value, id);
  if (!section) return;
  void pane.open(props.filePath, (editor) => ({ line: section.line, ch: editor.getLine(section.line).length }));
};

const onNodeDoubleClick = ({ node }) => openSection(node.id);

const onNodeContextMenu = ({ event, node }) => {
  event.preventDefault();
  const promote = targetFor(node.id, promoteTarget);
  const demote = targetFor(node.id, demoteTarget);
  const menu = new Menu();
  menu.addItem((item) => item.setTitle('Open').setIcon('file-text').onClick(() => openSection(node.id)));
  menu.addSeparator();
  menu.addItem((item) => item.setTitle('Promote, one level up').setIcon('arrow-up-left')
    .setDisabled(!promote).onClick(() => moveToTarget(node.id, promote)));
  menu.addItem((item) => item.setTitle('Demote, into the heading above').setIcon('arrow-down-right')
    .setDisabled(!demote).onClick(() => moveToTarget(node.id, demote)));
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

.bf-rail {
  position: absolute;
  top: 12px;
  left: 12px;
  z-index: 10;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.bf-card {
  width: 220px;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px;
  border-radius: 8px;
  border: 1px solid var(--background-modifier-border, #d0d4da);
  background: var(--background-primary, #fff);
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.08);
  font-size: 12px;
}

.bf-card__title {
  font-weight: 600;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.bf-card__label {
  font-weight: 600;
  color: var(--text-muted, #666);
}

.bf-check {
  display: flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
}

.bf-card__stats {
  color: var(--text-muted, #666);
}

.bf-card__row {
  display: flex;
  gap: 6px;
}

.bf-card__row button {
  flex: 1 1 0;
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

/* The frame a dragged box would drop into. */
.bf-canvas :deep(.vue-flow__node.bf-drop > .bf-sec) {
  outline: 2px dashed var(--interactive-accent, #5b6ee1);
  outline-offset: 2px;
}

/* Vue Flow draws a selected node's outline for its default node type
   only; give sections a visible one too. */
.bf-canvas :deep(.vue-flow__node.selected > .bf-sec) {
  box-shadow: 0 0 0 2px var(--interactive-accent, #5b6ee1);
}
</style>
