<template>
  <!-- One heading, as one box; its subheadings are boxes of their own,
       never inside it. The title row carries the reading-order number, the
       word count and, for a section with subsections, the fold button.
       Below it, when Preview is on, the first lines of the section's own
       text. -->
  <div
    class="bf-sec"
    :class="{ 'bf-sec--match': data.state === 'match', 'bf-sec--dim': data.state === 'dim', 'bf-sec--hued': data.hue !== null }"
    :style="data.hue !== null ? { '--bf-hue': data.hue } : null"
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
      <span v-if="data.rank" class="bf-sec__badge" title="Place in reading order among its siblings">{{ data.rank }}</span>
      <span class="bf-sec__text">{{ data.text }}</span>
      <span v-if="data.words !== null" class="bf-sec__words" title="Words in this section's own text">{{ data.words }}</span>
      <button
        v-if="data.hasChildren"
        class="bf-sec__fold nodrag nopan"
        :title="data.collapsed ? `Unfold ${data.hiddenCount} subsections` : 'Fold the subsections'"
        @click.stop="data.onToggle()"
        @dblclick.stop
      >{{ data.collapsed ? `+${data.hiddenCount}` : '−' }}</button>
    </div>
    <div
      v-if="data.previewLines"
      class="bf-sec__preview"
      :style="{ '-webkit-line-clamp': data.previewLines }"
    >{{ data.preview }}</div>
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
</script>

<style scoped>
.bf-sec {
  position: relative;
  width: 100%;
  height: 100%;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 2px;
  padding: 0 8px 0 10px;
  border-radius: 6px;
  font-family: var(--bf-font);
  font-size: var(--bf-font-size);
  color: var(--bf-text);
  background: var(--bf-bg);
  border: 1px solid var(--bf-border);
  cursor: default;
  overflow: hidden;
}

.bf-sec--hued {
  border-left: 4px solid hsl(var(--bf-hue) 60% 55%);
}

.bf-sec--match {
  box-shadow: 0 0 0 2px var(--interactive-accent, #5b6ee1);
}

.bf-sec--dim {
  opacity: 0.3;
}

.bf-sec__title {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  flex: none;
}

/* A hand only on the title text, where a box is picked up. */
.bf-sec__text {
  cursor: grab;
}

.bf-sec__badge,
.bf-sec__words {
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

.bf-sec__words {
  font-weight: 400;
  background: none;
}

.bf-sec__text {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  font-weight: 600;
}

.bf-sec__fold {
  flex: none;
  height: 18px;
  min-width: 22px;
  padding: 0 4px;
  font-size: 11px;
  line-height: 16px;
  cursor: pointer;
  color: var(--text-muted, #666);
  background: var(--background-modifier-hover, #eef0f3);
  border: none;
  box-shadow: none;
}

.bf-sec__fold:hover {
  color: var(--text-normal, #222);
  background: var(--background-modifier-active-hover, #dde1e6);
}

.bf-sec__preview {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  overflow: hidden;
  font-size: var(--bf-preview-size);
  line-height: 1.45;
  color: var(--text-muted, #666);
  white-space: normal;
  word-break: break-word;
}

.bf-handle {
  width: 8px;
  height: 8px;
  background: hsl(var(--bf-hue, 215) 60% 50%);
  border: 1px solid var(--background-primary, #fff);
}

.bf-handle--hidden {
  opacity: 0;
  pointer-events: none;
}
</style>
