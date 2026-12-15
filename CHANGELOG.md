# Changelog

## 0.7.1

### Removed

- The command **Remove links left by earlier versions**.

## 0.7.0

### Changed

- Nothing is written to a note to show its flow. The arrows come from the order of the headings each time a note is opened, and opening a note never changes it.
- The reading order is the order of the note. Dragging, promoting and demoting move the text, as before.
- The Links settings under Style are now Arrows, and Note-order arrows under View is now Order arrows. Saved widths and colors carry over.

### Added

- The command **Remove links left by earlier versions** takes the `[!flow]` callout and the `^of-` block ids out of the current note. An id that this or another note links to stays.

### Removed

- Links drawn by hand between boxes, and the `[!flow]` callout they were kept in. Callouts already in notes are left in place and no longer read.

### Fixed

- Moving the last section of a note keeps the newline at the end of the note.

## 0.6.6

### Changed

- The README links to the plugin's page in the Obsidian community directory, and shows a quick-start video, screenshots and a sample note to try.

## 0.6.5

### Changed

- Three branch shapes instead of five: curve, step and straight. A saved simple curve becomes the curve, and a saved square step the step.

## 0.6.4

### Changed

- The logic modules are written in TypeScript, so the code is type-checked from end to end. Leftover code from 0.1 that nothing used any more is gone. Nothing changes in use.

## 0.6.3

### Changed

- Command names no longer repeat the plugin name: **Switch between markdown and flowchart** and **Create new note**.

### Fixed

- Points flagged by the community directory scan: timers use `window`, text fields are recognised in a way that works across windows, the view's padding is set without `!important`, and the `source-map-js` dependency is updated past its advisory.

## 0.6.2

### Changed

- A new icon, a list with branches, for the ribbon, the tab, the switch button and the menus.

## 0.6.1

### Removed

- **Reorder**. A move already puts the section in the note where it reads, so the note keeps to the reading order as you go.

## 0.6.0

### Added

- Several boxes move together: select them with Shift-drag or Ctrl-click (Cmd-click on a Mac) and drag one of them or their frame. They land one after another, in their reading order.
- While a box is dragged, the links the drop would remove fade and the links it would add are drawn dashed in the accent color.
- Keys for Undo and Redo in the flowchart tab: Ctrl+Z (Cmd+Z on a Mac), Ctrl+Shift+Z and Ctrl+Y. Text fields keep their own undo.

### Fixed

- Moving a section, across levels or within one, did not update the links, so the reading order did not follow the drop. Now the links that tied the section to its old place go, the sections it leaves are linked when they held it between them, and it is linked in between its new neighbours. A drop where the section already is changes nothing.
- The place of a drop was counted in note order while the boxes are drawn in reading order, so a note whose two orders differ could get the section in the wrong place. It is now taken in reading order.
- Promote and demote follow the reading order and move the links the same way.

### Changed

- The pointer is an arrow over the canvas and the boxes, and a hand only over a box's title, where it is picked up.

## 0.5.0

### Added

- **Create new outline flowchart**, a command, and **New outline flowchart** in a folder's context menu: name a note and it is made with that name as its only heading, opened as a flowchart.

### Changed

- A note and its flowchart switch in the same tab, the way reading and editing views do: a flowchart button in the header of every note, a note button in the header of the flowchart. The ribbon icon and the command **Switch between markdown and outline flowchart** switch the current tab, and **Open as outline flowchart** opens the note in the current tab instead of a new one.
- SYNTAX.md describes the tree layout, the dock and the two kinds of line.

### Removed

- **Export**.

## 0.4.0

### Changed

- Branches and links are two kinds of line, named and set apart everywhere. Branches, the lines from a section to its subsections, show the structure; links, the arrows written in the flow callout, set the reading order.
- Style has a group for each: boxes; branches, with shape, width and color; links, with width, arrow size and color. Branches and links no longer share one line width.
- Branches are darker by default, in the theme's muted text color, and links in its normal text color.
- The branch shape moved from View to Style. Settings saved by 0.3.0 carry over.

### Removed

- The line shape for links: links and note-order arrows are always straight.

## 0.3.0

### Added

- Fold and unfold the subsections of any box with its − and +N button, from its context menu, or the whole note to a number of levels with **Levels**. Folded sections are remembered per note.
- Flow and branch directions: reading can run down, up, right or left, and subsections branch off at a right angle to it on either side.
- **Align**: a section sits level with its first subsection, centered on its subsections, or level with its last.
- Line shapes for tree lines and links, each on its own: Bezier, simple curve, rounded step, step or straight.
- **Preview**: up to six lines of each section's own text under its title.
- **Word counts** on the boxes, and the total for the note; each Chinese, Japanese or Korean character counts as one word.
- **Filter**: keywords in the headings, and in the body text when asked; tags found in the note, as checkboxes; highlight the matches or hide the rest.
- **Style**: font, title and text size, box width, line width, arrow size, and the colors of text, background, border, links and tree lines. Empty font and colors follow the theme.
- Clicking a box highlights its links.
- **Rename**, **Add subsection** and **Add section after** in a box's context menu.

### Changed

- The controls are one dock, as in Tasks Flowchart: it folds into a gear button, can be dragged anywhere, and holds the note's buttons and the View, Filter and Style cards. Where it is and whether it is open are remembered.
- Arrows are larger by default, 16 pixels.
- A link to a folded or filtered-out section is drawn, dotted, to the box it is shown in.
- The view is fitted once the boxes are measured, so a note opens with everything in sight.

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
