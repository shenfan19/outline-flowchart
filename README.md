# Outline Flowchart

Design the structure of a long piece with links, then write it in blocks. Outline Flowchart for Obsidian draws a note's headings as a tree of boxes, and you link the boxes to say what comes before what. Links, not positions, decide the reading order: any box can link to many others, so a report or a novel can be laid out as a web of sections first and put in order afterwards. The note stays plain Markdown.

## Using it

Open any note with **Outline Flowchart: Open current note as outline flowchart**, the blocks icon in the ribbon, or **Open as outline flowchart** in a note's context menu. The first time a note without a flow callout is opened, its sections are linked in the order of the note, so it opens as a flow; Undo removes those links. A note that already has a callout is never changed by opening it.

- **Note order**: sections that no link orders yet, such as headings written later, are joined by dashed arrows in the order of the note. Right-click one to make it a real link.
- **Link**: drag from a dot on a box and let go anywhere on another box. The first comes before the second. Chapters, subsections and subsections of different chapters can all be linked.
- **Unlink**: right-click a link and choose **Delete link**, or select it and press Delete.
- **Layout**: one box per heading, never one inside another. Each heading level has its own column, so headings of the same level line up, and subsections branch off to the right. Reading runs top to bottom: a section sits level with its first subsection, the others follow below it, and the next section starts below the whole subtree.
- **Move a section**: drag its box to a column and a height. The column sets the heading level, the height sets the place in the note, and the section goes under the nearest box above it in a column further left. Its subsections come along, and the heading levels shift to fit.
- **Promote and demote**: right-click a box.
- **Open**: double-click a box to open the note in a side pane at that heading.
- **Reorder** puts the sections of the note in reading order. **Export** writes the note in reading order to `<note>_export.md`, without the flow markup.
- **Undo** and **Redo** step through your changes, unless the note was edited since.
- **View**: reading-order numbers on the boxes, and the dashed note-order arrows.

Links are written into a `[!flow]` callout near the top of the note as ordinary links, so they show up in backlinks and the graph view. A linked heading gets a block id such as `^of-7jvr` on the line below it, which Obsidian hides in reading view. Details are in [SYNTAX.md](SYNTAX.md).

## Your notes

Outline Flowchart edits your notes directly. It adds a `[!flow]` callout and block ids when you link sections, the first time a note is opened, and it cuts and pastes whole sections when you move, promote, demote or reorder them. Undo reverts its changes while the view is open, and each change is checked against the note first, so newer text is never overwritten. Even so, keep your vault backed up or under version control, such as git or Obsidian Sync version history, before using it on notes that matter.

The plugin is provided as is, without warranty of any kind, as set out in the [MIT licence](LICENSE).

## Development

```
npm install
npm test        # heading tree, section moves, links, reading order, layout
npm run build   # dist/main.js, dist/styles.css, dist/manifest.json
```

Copy the three files in `dist/` into `<vault>/.obsidian/plugins/outline-flowchart/` to try it. Releases are built by GitHub Actions from a pushed tag, as in Tasks Flowchart.

## License

MIT
