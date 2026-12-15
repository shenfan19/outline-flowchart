<template>
  <!-- Three groups: the boxes, the branches and the arrows. Branches are the
       plain lines from a section to its subsections and show the structure;
       arrows show the reading order. Each has its own
       width and color. An empty font or color follows the Obsidian theme;
       ↺ puts one back to the theme. -->
  <RailCard title="Style">
    <div class="bf-group">Boxes</div>
    <div class="bf-row">
      <label for="bf-font" title="A CSS font family, e.g. Georgia, serif. Empty follows the theme.">Font</label>
      <input id="bf-font" type="text" placeholder="Theme font" :value="settings.fontFamily" @change="set({ fontFamily: $event.target.value.trim() })">
    </div>
    <StyleNumber v-for="n in BOX_NUMBERS" :key="n.key" :settings="settings" :item="n" @set="set" />
    <StyleColor v-for="c in BOX_COLORS" :key="c.key" :settings="settings" :item="c" @set="set" />

    <hr class="bf-sep">

    <div class="bf-group">Branches</div>
    <p class="bf-hint">Lines from a section to its subsections, showing the structure.</p>
    <div class="bf-row">
      <label for="bf-branch-shape">Shape</label>
      <select id="bf-branch-shape" class="dropdown" :value="settings.branchShape" @change="set({ branchShape: $event.target.value })">
        <option v-for="t in BRANCH_SHAPES" :key="t.value" :value="t.value">{{ t.label }}</option>
      </select>
    </div>
    <StyleNumber :settings="settings" :item="{ key: 'branchWidth', label: 'Width', step: 0.5 }" @set="set" />
    <StyleColor :settings="settings" :item="{ key: 'branchColor', label: 'Color', fallback: '#777777' }" @set="set" />

    <hr class="bf-sep">

    <div class="bf-group">Arrows</div>
    <p class="bf-hint">From each section to the next one, in the order of the note.</p>
    <StyleNumber :settings="settings" :item="{ key: 'arrowWidth', label: 'Width', step: 0.5 }" @set="set" />
    <StyleNumber :settings="settings" :item="{ key: 'arrowSize', label: 'Arrow size', step: 1 }" @set="set" />
    <StyleColor :settings="settings" :item="{ key: 'arrowColor', label: 'Color', fallback: '#333333' }" @set="set" />

    <div class="bf-buttons">
      <button title="Every font, size, color and line back to its default" @click="set({ ...DEFAULT_STYLE }, true)">Reset style</button>
    </div>
  </RailCard>
</template>

<script setup>
import { h } from 'vue';
import RailCard from './RailCard.vue';
import { DEFAULT_STYLE, LIMITS, BRANCH_SHAPES } from '../view/settings.ts';

const props = defineProps({
  settings: { type: Object, required: true }
});
const emit = defineEmits(['change']);

const BOX_NUMBERS = [
  { key: 'fontSize', label: 'Title size', step: 1, relayout: true },
  { key: 'previewSize', label: 'Text size', step: 1, relayout: true },
  { key: 'boxWidth', label: 'Width', step: 10, relayout: true }
];

// `fallback` is the color the picker shows while a color follows the theme.
const BOX_COLORS = [
  { key: 'textColor', label: 'Text', fallback: '#222222' },
  { key: 'backgroundColor', label: 'Background', fallback: '#ffffff' },
  { key: 'borderColor', label: 'Border', fallback: '#d0d4da' }
];

const set = (patch, relayout = false) => {
  Object.assign(props.settings, patch);
  emit('change', relayout);
};

// A slider row: item is {key, label, step, relayout}.
const StyleNumber = (p, { emit: up }) => {
  const { key, label, step, relayout } = p.item;
  return h('div', { class: 'bf-row' }, [
    h('label', { for: `bf-${key}` }, label),
    h('span', { class: 'bf-row__value' }, [
      h('input', {
        id: `bf-${key}`,
        type: 'range',
        min: LIMITS[key][0],
        max: LIMITS[key][1],
        step,
        value: p.settings[key],
        onInput: (e) => up('set', { [key]: Number(e.target.value) }, relayout)
      }),
      h('span', { class: 'bf-row__num' }, String(p.settings[key]))
    ])
  ]);
};
StyleNumber.props = ['settings', 'item'];
StyleNumber.emits = ['set'];

// A color row: item is {key, label, fallback}, with ↺ back to the theme.
const StyleColor = (p, { emit: up }) => {
  const { key, label, fallback } = p.item;
  const value = p.settings[key];
  return h('div', { class: 'bf-row' }, [
    h('label', { for: `bf-${key}` }, label),
    h('span', { class: 'bf-row__value' }, [
      h('input', {
        id: `bf-${key}`,
        type: 'color',
        class: 'bf-color',
        value: value || fallback,
        onInput: (e) => up('set', { [key]: e.target.value })
      }),
      value
        ? h('button', { class: 'clickable-icon bf-reset', title: 'Back to the theme color', onClick: () => up('set', { [key]: '' }) }, '↺')
        : h('span', { class: 'bf-row__num' }, 'theme')
    ])
  ]);
};
StyleColor.props = ['settings', 'item'];
StyleColor.emits = ['set'];
</script>

<style scoped>
.bf-group {
  font-weight: 600;
  color: var(--text-normal);
}

:deep(.bf-reset) {
  padding: 0 4px;
  height: auto;
}

:deep(.bf-color) {
  width: 40px;
  height: 22px;
  padding: 0;
}
</style>
