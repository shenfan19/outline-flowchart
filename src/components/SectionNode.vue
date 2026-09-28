<template>
  <!-- One heading. A heading with subheadings is a frame whose title bar sits
       at the top, with its children placed inside it by the layout; one
       without is a single row. Only the title is shown, never the text. -->
  <div
    class="bf-sec"
    :class="data.frame ? 'bf-sec--frame' : 'bf-sec--row'"
    :style="{ '--bf-hue': HUES[data.depth % HUES.length] }"
    :title="`${'#'.repeat(data.level)} ${data.text}`"
  >
    <!-- A source and a target handle on each side, stacked, as in Tasks
         Flowchart: a link can leave or arrive on whichever side faces the
         other box. Only the source dot is shown. -->
    <Handle type="target" :position="Position.Top" id="top-target" class="bf-handle bf-handle--hidden" />
    <Handle type="source" :position="Position.Top" id="top-source" class="bf-handle" />
    <Handle type="target" :position="Position.Right" id="right-target" class="bf-handle bf-handle--hidden" />
    <Handle type="source" :position="Position.Right" id="right-source" class="bf-handle" />
    <Handle type="target" :position="Position.Bottom" id="bottom-target" class="bf-handle bf-handle--hidden" />
    <Handle type="source" :position="Position.Bottom" id="bottom-source" class="bf-handle" />
    <Handle type="target" :position="Position.Left" id="left-target" class="bf-handle bf-handle--hidden" />
    <Handle type="source" :position="Position.Left" id="left-source" class="bf-handle" />

    <div class="bf-sec__title">
      <span v-if="data.rank" class="bf-sec__rank" title="Place in reading order among its siblings">{{ data.rank }}</span>
      <span class="bf-sec__text">{{ data.text }}</span>
    </div>
  </div>
</template>

<script setup>
import { Handle, Position } from '@vue-flow/core';

defineProps({
  data: {
    type: Object,
    required: true
  }
});

// One hue per nesting depth, so a frame and its children are told apart
// at a glance.
const HUES = [215, 150, 35, 280, 0, 95];
</script>

<style scoped>
.bf-sec {
  position: relative;
  width: 100%;
  height: 100%;
  box-sizing: border-box;
  border-radius: 6px;
  font-size: 12px;
  color: var(--text-normal, #222);
  cursor: grab;
}

.bf-sec--row {
  display: flex;
  align-items: center;
  padding: 0 10px;
  background: var(--background-primary, #fff);
  border: 1px solid var(--background-modifier-border, #d0d4da);
  border-left: 4px solid hsl(var(--bf-hue) 60% 55%);
}

.bf-sec--frame {
  background: hsl(var(--bf-hue) 60% 55% / 0.07);
  border: 1px solid hsl(var(--bf-hue) 45% 60% / 0.6);
}

.bf-sec--frame .bf-sec__title {
  height: 30px;
  padding: 0 10px;
  font-weight: 600;
  border-bottom: 1px solid hsl(var(--bf-hue) 45% 60% / 0.35);
}

.bf-sec__title {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.bf-sec__rank {
  flex: none;
  min-width: 16px;
  padding: 0 4px;
  border-radius: 8px;
  text-align: center;
  font-size: 10px;
  font-weight: 600;
  line-height: 16px;
  color: var(--text-muted, #666);
  background: var(--background-modifier-hover, #eef0f3);
}

.bf-sec__text {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.bf-handle {
  width: 8px;
  height: 8px;
  background: hsl(var(--bf-hue) 60% 50%);
  border: 1px solid var(--background-primary, #fff);
}

.bf-handle--hidden {
  opacity: 0;
  pointer-events: none;
}
</style>
