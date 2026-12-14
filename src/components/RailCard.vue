<template>
  <!-- One card of the control dock: a title bar that folds the card, and
       its controls below, as in Tasks Flowchart. -->
  <div class="bf-card" :class="{ 'bf-card--open': open, 'bf-card--fixed': !collapsible }">
    <div
      class="bf-card__head"
      :role="collapsible ? 'button' : undefined"
      :tabindex="collapsible ? 0 : undefined"
      @click="toggle"
      @keydown.enter.prevent="toggle"
    >
      <span class="bf-card__title">{{ title }}</span>
      <span v-if="collapsible" class="bf-card__chevron">{{ open ? '▲' : '▼' }}</span>
    </div>
    <div v-show="open" class="bf-card__body">
      <slot />
    </div>
  </div>
</template>

<script setup>
import { ref } from 'vue';

const props = defineProps({
  title: {
    type: String,
    required: true
  },
  // A card that cannot be folded is always open.
  collapsible: {
    type: Boolean,
    default: true
  },
  // Whether a foldable card starts unfolded; folded by default, like
  // Obsidian's graph view controls.
  initiallyOpen: {
    type: Boolean,
    default: false
  }
});

const open = ref(!props.collapsible || props.initiallyOpen);

const toggle = () => {
  if (props.collapsible) open.value = !open.value;
};
</script>

<style scoped>
.bf-card {
  box-sizing: border-box;
  font-size: 12px;
}

.bf-card__head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 6px;
  padding: 7px 10px;
  font-size: 13px;
  font-weight: 600;
  color: var(--text-normal, #222);
  background: color-mix(in srgb, var(--text-normal, #222) 9%, transparent);
  cursor: pointer;
  border-radius: 6px;
  user-select: none;
}

.bf-card--fixed .bf-card__head {
  cursor: default;
}

.bf-card__head:hover {
  background: color-mix(in srgb, var(--text-normal, #222) 16%, transparent);
}


.bf-card--fixed .bf-card__head:hover {
  background: color-mix(in srgb, var(--text-normal, #222) 9%, transparent);
}

.bf-card__chevron {
  font-size: 10px;
  color: var(--text-muted, #666);
}

/* Long cards (the filters) scroll inside themselves instead of running off
   the bottom of the view. */
.bf-card__body {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 6px 4px 8px;
  max-height: calc(100vh - 260px);
  overflow-y: auto;
}

/* A line between groups of controls inside a card. It stays within the
   padding and is fainter than the line under the title, so it reads as a
   step below the card's own frame. */
.bf-card__body :deep(.bf-sep) {
  border: none;
  border-top: 1px solid var(--background-modifier-border, #d0d4da);
  margin: 0;
  opacity: 0.5;
}
</style>
