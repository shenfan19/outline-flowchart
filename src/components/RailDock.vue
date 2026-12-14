<template>
  <!-- The one frame around all the controls, as in Tasks Flowchart. Its
       header has the fold button (a gear when folded, a dash when open) and
       is the handle to drag the dock by. Folded, the header also carries
       Overview, so it stays one click away. Where the dock is and whether
       it is open are kept with the view settings. -->
  <div ref="root" class="bf-dock" :class="{ 'bf-dock--open': state.open }" :style="{ left: state.x + 'px', top: state.y + 'px' }">
    <div class="bf-dock__head" title="Drag to move" @pointerdown="startDrag">
      <button
        class="bf-dock__toggle clickable-icon"
        :title="state.open ? 'Fold the controls' : 'Open the controls (drag to move)'"
        @click="onToggleClick"
      >{{ state.open ? '–' : '⚙' }}</button>
      <span v-if="state.open" class="bf-dock__grip">⋯⋯</span>
      <button
        v-else
        class="bf-dock__action mod-cta"
        title="Fit everything in the view"
        @pointerdown.stop
        @click="$emit('overview')"
      >Overview</button>
    </div>
    <div v-if="state.open" class="bf-dock__body">
      <slot />
    </div>
  </div>
</template>

<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue';

// `state` is {open, x, y}; the dock changes it in place and emits
// `change` when the change should be saved.
const props = defineProps({
  state: {
    type: Object,
    required: true
  }
});
const emit = defineEmits(['overview', 'change']);

const MARGIN = 4;
const DRAG_THRESHOLD = 4;
const root = ref(null);

// Keeps at least the top-left corner reachable inside the view.
const clamp = () => {
  const parent = root.value?.offsetParent;
  if (!parent) return;
  const w = root.value.offsetWidth;
  const s = props.state;
  s.x = Math.min(Math.max(MARGIN, s.x), Math.max(MARGIN, parent.clientWidth - Math.min(w, 60) - MARGIN));
  s.y = Math.min(Math.max(MARGIN, s.y), Math.max(MARGIN, parent.clientHeight - 40 - MARGIN));
};

let drag = null;
let justDragged = false;

const onMove = (event) => {
  if (!drag) return;
  const dx = event.clientX - drag.x;
  const dy = event.clientY - drag.y;
  if (!drag.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
  drag.moved = true;
  props.state.x = drag.px + dx;
  props.state.y = drag.py + dy;
  clamp();
};

const endDrag = () => {
  activeWindow.removeEventListener('pointermove', onMove);
  activeWindow.removeEventListener('pointerup', endDrag);
  if (drag?.moved) {
    justDragged = true;
    emit('change');
    // The click that follows the release belongs to the drag.
    activeWindow.setTimeout(() => { justDragged = false; }, 0);
  }
  drag = null;
};

const startDrag = (event) => {
  if (event.button !== 0) return;
  drag = { x: event.clientX, y: event.clientY, px: props.state.x, py: props.state.y, moved: false };
  activeWindow.addEventListener('pointermove', onMove);
  activeWindow.addEventListener('pointerup', endDrag);
};

const onToggleClick = () => {
  if (justDragged) return;
  props.state.open = !props.state.open;
  emit('change');
};

onMounted(() => {
  clamp();
  activeWindow.addEventListener('resize', clamp);
});

onBeforeUnmount(() => {
  activeWindow.removeEventListener('resize', clamp);
  activeWindow.removeEventListener('pointermove', onMove);
  activeWindow.removeEventListener('pointerup', endDrag);
});
</script>

<style scoped>
.bf-dock {
  position: absolute;
  z-index: 10;
  box-sizing: border-box;
  border-radius: 8px;
  border: 1px solid var(--background-modifier-border, #d0d4da);
  background: var(--background-primary, #fff);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
  font-size: 12px;
}

.bf-dock--open {
  width: 250px;
}

.bf-dock__head {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 0 4px 0 0;
  cursor: grab;
  user-select: none;
}

.bf-dock--open .bf-dock__head {
  border-bottom: 1px solid var(--background-modifier-border, #d0d4da);
}

.bf-dock__toggle {
  display: flex;
  align-items: center;
  justify-content: center;
  flex: none;
  width: 30px;
  height: 30px;
  padding: 0;
  font-size: 16px;
  cursor: grab;
  background: none;
  border: none;
  box-shadow: none;
}

.bf-dock__grip {
  flex: 1 1 auto;
  text-align: center;
  letter-spacing: 2px;
  line-height: 1;
  color: var(--text-faint, #999);
}

.bf-dock__action {
  flex: none;
  height: 24px;
  padding: 0 10px;
  font-weight: 600;
  cursor: pointer;
  color: var(--text-normal, #222);
  background: color-mix(in srgb, var(--interactive-accent, #5b6ee1) 22%, transparent);
  border: none;
  box-shadow: none;
}

.bf-dock__action:hover {
  background: color-mix(in srgb, var(--interactive-accent, #5b6ee1) 28%, transparent);
}

.bf-dock__body {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 6px 6px 8px;
  max-height: calc(100vh - 160px);
  overflow-y: auto;
}
</style>
