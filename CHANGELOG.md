# Changelog

## 0.2.0

### Changed

- Boxes are no longer nested. Every heading is one box of the same size. Structure runs left to right as a tree: each heading level has its own column, so headings of the same level line up, with lines from each section to its subsections. Reading runs top to bottom: a section sits level with its first subsection, the others follow below it, and the next section starts below the whole subtree.
- Dragging a box sets its heading level by the column it is dropped in and its place by the height.

### Removed

- The flow direction setting in View, and the lanes that spread linked chapters side by side.

## 0.1.2

### Changed

- The plugin is called **Outline Flowchart**, with the id `outline-flowchart`, and the block ids it writes start with `of-`.
- The first time a note without a flow callout is opened, its sections are linked in the order of the note at every level, so it opens as a flow ready to be rewired. A notice says how many links were added, and Undo removes them. Notes that already have a callout, even an empty one, are not changed by opening them.

## 0.1.1

### Added

- Dashed arrows show the order sections already have from the note wherever no link orders them yet, so a note opens as a flow. Nothing is written for them; right-click one and choose **Make this a link** to keep it. **Show note-order arrows** in View turns them off.
- **Redo**, next to Undo.
- **Show numbers** in View shows or hides the reading-order number on each box.

### Changed

- The buttons on the left are three groups: **Overview** and **Export**; **Undo**, **Redo** and **Reorder**; and View, with the flow direction and the two switches. View settings are kept between sessions.
- Subsections inside a frame are spaced further apart, so the arrows between them show.

## 0.1.0

First version.

- Any note opens as a canvas of nested boxes, one per heading, showing titles only.
- Links between any two boxes set the reading order. They are kept in a `[!flow]` callout as ordinary links, with a block id under each linked heading.
- The canvas is laid out from the links: chapters one step each in reading order, branches side by side, subsections in order inside their frames.
- Dragging a box moves the whole section in the note, with its heading levels adjusted to the new place.
- Right-click to promote or demote a section with its subsections; double-click to open the note at that heading.
- Reorder note puts the note in reading order; Export writes the reading order to a new note without the flow markup.
- Undo for the last changes, skipped when the note was edited since.
