<template>
  <!-- Keywords are always matched in the headings, and in each section's
       own text when "Body text too" is ticked; ticked tags pick the sections
       that have any of them. Matches are highlighted, or with "Hide the
       rest" shown alone with the sections above them. Not saved: a filter
       is for the moment. -->
  <RailCard :title="active ? `Filter · ${matchCount}` : 'Filter'">
    <div class="bf-row">
      <label for="bf-keywords" title="Comma-separated, any case">Keywords</label>
      <input id="bf-keywords" type="text" placeholder="e.g. rain, letter" :value="filter.keywords" @input="set({ keywords: $event.target.value })">
    </div>
    <label class="bf-check" title="Headings are always searched">
      <input type="checkbox" :checked="filter.body" @change="set({ body: $event.target.checked })">
      Body text too
    </label>

    <hr class="bf-sep">

    <div class="bf-tags-head">Tags</div>
    <div v-if="tags.length" class="bf-tags">
      <label v-for="tag in tags" :key="tag" class="bf-check">
        <input type="checkbox" :checked="filter.tags.includes(tag)" @change="toggleTag(tag, $event.target.checked)">
        #{{ tag }}
      </label>
    </div>
    <p v-else class="bf-hint">No tags in this note.</p>

    <hr class="bf-sep">

    <label class="bf-check" title="Show only the matching sections and the sections above them">
      <input type="checkbox" :checked="filter.hide" @change="set({ hide: $event.target.checked })">
      Hide the rest
    </label>
    <div class="bf-buttons">
      <button :disabled="!active" @click="clear">Clear filter</button>
    </div>
  </RailCard>
</template>

<script setup>
import RailCard from './RailCard.vue';

const props = defineProps({
  filter: { type: Object, required: true },
  // Tags found in the note.
  tags: { type: Array, required: true },
  active: { type: Boolean, required: true },
  matchCount: { type: Number, required: true }
});
const emit = defineEmits(['change']);

const set = (patch) => {
  Object.assign(props.filter, patch);
  emit('change');
};

const toggleTag = (tag, on) => set({ tags: on ? [...props.filter.tags, tag] : props.filter.tags.filter((t) => t !== tag) });

const clear = () => set({ keywords: '', tags: [] });
</script>

<style scoped>
.bf-tags-head {
  font-weight: 600;
  color: var(--text-muted);
}

.bf-tags {
  display: flex;
  flex-direction: column;
  gap: 3px;
  max-height: 160px;
  overflow-y: auto;
}
</style>
