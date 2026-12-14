<template>
  <!-- Fonts, colors and lines. An empty font or color follows the Obsidian
       theme; ↺ puts one back to the theme. -->
  <RailCard title="Style">
    <div class="bf-row">
      <label for="bf-font" title="A CSS font family, e.g. Georgia, serif. Empty follows the theme.">Font</label>
      <input id="bf-font" type="text" placeholder="Theme font" :value="settings.fontFamily" @change="set({ fontFamily: $event.target.value.trim() })">
    </div>
    <div v-for="n in NUMBERS" :key="n.key" class="bf-row">
      <label :for="`bf-${n.key}`" :title="n.title">{{ n.label }}</label>
      <span class="bf-row__value">
        <input
          :id="`bf-${n.key}`"
          type="range"
          :min="LIMITS[n.key][0]"
          :max="LIMITS[n.key][1]"
          :step="n.step"
          :value="settings[n.key]"
          @input="set({ [n.key]: Number($event.target.value) }, n.relayout)"
        >
        <span class="bf-row__num">{{ settings[n.key] }}</span>
      </span>
    </div>

    <hr class="bf-sep">

    <div v-for="c in COLORS" :key="c.key" class="bf-row">
      <label :for="`bf-${c.key}`">{{ c.label }}</label>
      <span class="bf-row__value">
        <input :id="`bf-${c.key}`" type="color" :value="settings[c.key] || c.fallback" @input="set({ [c.key]: $event.target.value })">
        <span class="bf-row__num">{{ settings[c.key] ? '' : 'theme' }}</span>
        <button v-if="settings[c.key]" class="clickable-icon bf-reset" title="Back to the theme color" @click="set({ [c.key]: '' })">↺</button>
      </span>
    </div>

    <div class="bf-buttons">
      <button title="Every font, size, color and line back to its default" @click="resetAll">Reset style</button>
    </div>
  </RailCard>
</template>

<script setup>
import RailCard from './RailCard.vue';
import { DEFAULT_STYLE, LIMITS } from '../view/settings.js';

const props = defineProps({
  settings: { type: Object, required: true }
});
const emit = defineEmits(['change']);

const NUMBERS = [
  { key: 'fontSize', label: 'Title size', step: 1, relayout: true },
  { key: 'previewSize', label: 'Text size', step: 1, relayout: true, title: 'Size of the preview text' },
  { key: 'boxWidth', label: 'Box width', step: 10, relayout: true },
  { key: 'lineWidth', label: 'Line width', step: 0.5 },
  { key: 'arrowSize', label: 'Arrow size', step: 1 }
];

// The color the picker shows while a color follows the theme.
const COLORS = [
  { key: 'textColor', label: 'Text', fallback: '#222222' },
  { key: 'backgroundColor', label: 'Background', fallback: '#ffffff' },
  { key: 'borderColor', label: 'Border', fallback: '#d0d4da' },
  { key: 'linkColor', label: 'Links', fallback: '#888888' },
  { key: 'treeColor', label: 'Tree lines', fallback: '#b8bec6' }
];

const set = (patch, relayout = false) => {
  Object.assign(props.settings, patch);
  emit('change', relayout);
};

const resetAll = () => set({ ...DEFAULT_STYLE }, true);
</script>

<style scoped>
.bf-reset {
  padding: 0 4px;
  height: auto;
}

input[type='color'] {
  width: 40px;
  height: 22px;
  padding: 0;
}
</style>
