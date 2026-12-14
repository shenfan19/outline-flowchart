<template>
  <!-- Layout and what the boxes show. Every change is applied at once and
       saved; a change of layout also fits the view again. -->
  <RailCard title="View" :initially-open="true">
    <div class="bf-row">
      <label for="bf-flow" title="The way reading runs">Flow</label>
      <select id="bf-flow" class="dropdown" :value="view.flow" @change="setFlow($event.target.value)">
        <option v-for="d in DIRECTIONS" :key="d" :value="d">{{ NAMES[d] }}</option>
      </select>
    </div>
    <div class="bf-row">
      <label for="bf-branch" title="The way subsections branch off, at a right angle to the flow">Branch</label>
      <select id="bf-branch" class="dropdown" :value="view.branch" @change="set({ branch: $event.target.value }, true)">
        <option v-for="d in branches" :key="d" :value="d">{{ NAMES[d] }}</option>
      </select>
    </div>
    <div class="bf-row">
      <label for="bf-align" title="Where a section sits beside its subsections">Align</label>
      <select id="bf-align" class="dropdown" :value="view.align" @change="set({ align: $event.target.value }, true)">
        <option value="start">With the first</option>
        <option value="center">Centered</option>
        <option value="end">With the last</option>
      </select>
    </div>
    <div class="bf-row">
      <label for="bf-tree-edge" title="Lines from each section to its subsections">Tree lines</label>
      <select id="bf-tree-edge" class="dropdown" :value="view.treeEdge" @change="set({ treeEdge: $event.target.value })">
        <option v-for="t in EDGE_TYPES" :key="t.value" :value="t.value">{{ t.label }}</option>
      </select>
    </div>
    <div class="bf-row">
      <label for="bf-link-edge" title="Arrows that set the reading order">Links</label>
      <select id="bf-link-edge" class="dropdown" :value="view.linkEdge" @change="set({ linkEdge: $event.target.value })">
        <option v-for="t in EDGE_TYPES" :key="t.value" :value="t.value">{{ t.label }}</option>
      </select>
    </div>

    <hr class="bf-sep">

    <div class="bf-row">
      <label for="bf-levels" title="Fold every section below this level">Levels</label>
      <select id="bf-levels" class="dropdown" value="" @change="onLevels($event)">
        <option value="" disabled>Fold to…</option>
        <option value="all">Show all</option>
        <option v-for="n in levels" :key="n" :value="n">{{ n === 1 ? 'Top level only' : `${n} levels` }}</option>
      </select>
    </div>
    <div class="bf-row">
      <label for="bf-preview" title="Lines of each section's own text shown under its title">Preview</label>
      <span class="bf-row__value">
        <input id="bf-preview" type="range" :min="LIMITS.previewLines[0]" :max="LIMITS.previewLines[1]" step="1" :value="view.previewLines" @input="set({ previewLines: Number($event.target.value) }, true)">
        <span class="bf-row__num">{{ view.previewLines || 'off' }}</span>
      </span>
    </div>
    <label class="bf-check">
      <input type="checkbox" :checked="view.showNumbers" @change="set({ showNumbers: $event.target.checked })">
      Reading-order numbers
    </label>
    <label class="bf-check" title="Word count of each section's own text; CJK characters count one each">
      <input type="checkbox" :checked="view.showWords" @change="set({ showWords: $event.target.checked })">
      Word counts
    </label>
    <label class="bf-check" title="A colored edge on each box, one color per heading level">
      <input type="checkbox" :checked="view.levelColors" @change="set({ levelColors: $event.target.checked })">
      Level colors
    </label>
    <label class="bf-check" title="Dashed arrows between neighbouring sections that no link orders yet, in the order of the note">
      <input type="checkbox" :checked="view.showImplied" @change="set({ showImplied: $event.target.checked })">
      Note-order arrows
    </label>
  </RailCard>
</template>

<script setup>
import { computed } from 'vue';
import RailCard from './RailCard.vue';
import { DIRECTIONS, branchFor, isVertical } from '../outline/layout.js';
import { EDGE_TYPES, LIMITS } from '../view/settings.js';

const props = defineProps({
  view: { type: Object, required: true },
  // Number of heading levels in the note.
  levels: { type: Number, required: true }
});
// change(relayout): a setting changed; relayout when the boxes moved.
// fold(level): fold below `level`, or unfold all with 'all'.
const emit = defineEmits(['change', 'fold']);

const NAMES = { down: 'Down', up: 'Up', right: 'Right', left: 'Left' };

// The branch directions at a right angle to the flow.
const branches = computed(() => DIRECTIONS.filter((d) => isVertical(d) !== isVertical(props.view.flow)));

const set = (patch, relayout = false) => {
  Object.assign(props.view, patch);
  emit('change', relayout);
};

const setFlow = (flow) => set({ flow, branch: branchFor(flow, props.view.branch) }, true);

const onLevels = (event) => {
  const value = event.target.value;
  event.target.value = '';
  emit('fold', value === 'all' ? 'all' : Number(value));
};
</script>
