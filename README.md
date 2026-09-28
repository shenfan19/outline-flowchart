# Block Flow

Design the structure of a long piece with links, then write it in blocks. Block Flow for Obsidian draws a note's headings as nested boxes, and you link the boxes to say what comes before what. Links, not positions, decide the reading order: any box can link to many others, so a report or a novel can be laid out as a web of sections first and put in order afterwards. The note stays plain Markdown.

## Using it

Open any note with **Block Flow: Open current note as block flow**, the blocks icon in the ribbon, or **Open as block flow** in a note's context menu. The first time a note without a flow callout is opened, its sections are linked in the order of the note, so it opens as a flow; Undo removes those links. A note that already has a callout is never changed by opening it.

- **Note order**: sections that no link orders yet, such as headings written later, are joined by dashed arrows in the order of the note. Right-click one to make it a real link.
- **Link**: drag from a dot on a box and let go anywhere on another box. The first comes before the second. Chapters, subsections and subsections of different chapters can all be linked.
- **Unlink**: right-click a link and choose **Delete link**, or select it and press Delete.
- **Move a section**: drag its box into another box, next to a row, or onto empty canvas to make it a chapter. Its subsections come along, and the heading levels shift to fit.
- **Promote and demote**: right-click a box.
- **Open**: double-click a box to open the note in a side pane at that heading.
- **Reorder** puts the sections of the note in reading order. **Export** writes the note in reading order to `<note>_export.md`, without the flow markup.
- **Undo** and **Redo** step through your changes, unless the note was edited since.
- **View**: flow direction, reading-order numbers on the boxes, and the dashed note-order arrows.

Links are written into a `[!flow]` callout near the top of the note as ordinary links, so they show up in backlinks and the graph view. A linked heading gets a block id such as `^bf-7jvr` on the line below it, which Obsidian hides in reading view. Details are in [SYNTAX_ai.md](SYNTAX_ai.md).

## Development

```
npm install
npm test        # heading tree, section moves, links, reading order, layout
npm run build   # dist/main.js, dist/styles.css, dist/manifest.json
```

Copy the three files in `dist/` into `<vault>/.obsidian/plugins/block-flow/` to try it. Releases are built by GitHub Actions from a pushed tag, as in Tasks Flowchart.

## License

MIT
