# Changelog

## 0.1.0

First version.

- Any note opens as a canvas of nested boxes, one per heading, showing titles only.
- Links between any two boxes set the reading order. They are kept in a `[!flow]` callout as ordinary links, with a block id under each linked heading.
- The canvas is laid out from the links: chapters one step each in reading order, branches side by side, subsections in order inside their frames.
- Dragging a box moves the whole section in the note, with its heading levels adjusted to the new place.
- Right-click to promote or demote a section with its subsections; double-click to open the note at that heading.
- Reorder note puts the note in reading order; Export writes the reading order to a new note without the flow markup.
- Undo for the last changes, skipped when the note was edited since.
