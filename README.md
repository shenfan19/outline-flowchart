# Outline Flowchart

[![Obsidian plugin](https://img.shields.io/badge/Obsidian-plugin-7C3AED?logo=obsidian&logoColor=white)](https://community.obsidian.md/plugins/outline-flowchart)
[![Downloads](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fcommunity.obsidian.md%2Fapi%2Fv1%2Fplugins%2Foutline-flowchart&query=%24.downloads&label=downloads&logo=obsidian&logoColor=white&color=7C3AED)](https://community.obsidian.md/plugins/outline-flowchart)
[![Latest release](https://img.shields.io/github/v/release/shenfan19/outline-flowchart?sort=semver)](https://github.com/shenfan19/outline-flowchart/releases/latest)
[![License](https://img.shields.io/github/license/shenfan19/outline-flowchart)](https://github.com/shenfan19/outline-flowchart/blob/main/LICENSE)

See the structure of a long piece and rearrange it, with its text, by dragging. Outline Flowchart for Obsidian draws a note's headings as a tree of boxes, with arrows that follow the order of the note. Drag a box and its section moves in the note, subsections and all. Everything on the canvas is worked out from the headings each time, so nothing is added to the note: it stays plain Markdown.

**Install:** search **Outline Flowchart** under **Settings → Community plugins → Browse**, or [add it to Obsidian from the community page](https://community.obsidian.md/plugins/outline-flowchart).

**[Watch the quick start](docs/showcase/quick-start.mp4)** (50 seconds, [captions](docs/showcase/quick-start.srt)), or follow it step by step with [the sample note](docs/showcase/README.md).

![Three chapters of a short story as boxes down the left, each with its two scenes in a column to the right, and the control dock beside them](docs/showcase/overview.png)

**Drag a scene to change what happens first; its text moves with its heading.**

![Dragging the scene The Radio above The Empty House under the same chapter](docs/showcase/move-scene.gif)

**Filter by keyword to find a scene again.**

![The keyword light highlights the scene First Light while the other scenes fade](docs/showcase/filter.png)

## Using it

A note and its flowchart are two views of one note, switched in the same tab the way reading and editing views are: the flowchart button in the header of a note switches the tab to the flowchart, and the note button in the header of the flowchart switches it back. **Outline Flowchart: Switch between markdown and flowchart** in the command palette and the flowchart icon in the ribbon do the same, and **Open as outline flowchart** in a note's context menu opens it as a flowchart. **Outline Flowchart: Create new note**, or **New outline flowchart** in a folder's context menu, asks for a name and makes a note with that name as its only heading, opened as a flowchart. Opening a note never changes it.

- **Layout**: one box per heading, never one inside another. Two kinds of line join the boxes: **branches**, plain lines from a section to its subsections, show the structure; **arrows**, from each section to the next one beside it, show the reading order, which is the order of the note. Structure branches off at a right angle to the reading flow: each heading level has its own column, so headings of the same level line up, and a section's subsections sit one column further on. Reading runs along the flow: a section's subsections follow one another, and the next section starts past the whole subtree. By default the flow runs down and subsections branch off to the right.
- **Move a section**: drag its box by its title. The column it is dropped in sets the heading level and the place along the flow sets its place in the order; the outlined box is the section it will go under. Its subsections come along, and the heading levels shift to fit. While dragging, the arrows that would go fade and the ones that would appear are drawn dashed.
- **Move several**: Shift-drag on the canvas to select boxes, or Ctrl-click (Cmd-click on a Mac) to add one, then drag any of them. They land one after another, in the order of the note. Dragging the empty canvas pans it.
- **Fold**: the − button on a box with subsections folds them away, and +N unfolds them. **Levels** in View folds the whole note to a number of levels. Folded sections are remembered per note.
- **Right-click a box** to open, rename, add a subsection or a section after it, fold, promote or demote it. Promote puts a section after the one it was under; demote puts it under the one before it.
- **Highlight**: click a box to highlight the arrows into and out of it.
- **Open**: double-click a box to open the note in a side pane at that heading.
- **Undo** and **Redo** step through your changes, unless the note was edited since. Keys: Ctrl+Z (Cmd+Z on a Mac) undoes, Ctrl+Shift+Z or Ctrl+Y redoes, while the flowchart tab is active.

The controls sit in one dock that folds into a gear button and can be dragged anywhere on the canvas:

- **View**: flow direction and branch direction, which is always at a right angle to the flow; where a section sits beside its subsections, level with the first, centered or level with the last; folding to a number of levels; preview lines of each section's own text; section numbers, word counts, level colors and order arrows.
- **Filter**: keywords, comma-separated, matched in every heading and also in the body text when **Body text too** is ticked; tags found in the note, any of the ticked ones. Matches are highlighted and the rest dimmed, or with **Hide the rest** only the matches and the sections above them are shown.
- **Style**: for boxes, font, title and text size, width, and the colors of text, background and border; for branches, shape (curve, step or straight), width and color; for arrows, width, size and color. An empty font or color follows the Obsidian theme.

Word counts count each Chinese, Japanese or Korean character as one word.

Details are in [SYNTAX.md](SYNTAX.md).

## Your notes

Outline Flowchart edits your notes directly, and only when you ask it to: it cuts and pastes whole sections when you move, promote or demote them, and writes headings you add or rename. It adds no marks of its own. Undo reverts its changes while the view is open, and each change is checked against the note first, so newer text is never overwritten. Even so, keep your vault backed up or under version control, such as git or Obsidian Sync version history, before using it on notes that matter.

Versions up to 0.6.6 wrote a `[!flow]` callout and `^of-` block ids into notes. They are no longer read. **Outline Flowchart: Remove links left by earlier versions** takes them out of the current note and keeps any id that another link points to.

The plugin is provided as is, without warranty of any kind, as set out in the [MIT licence](LICENSE).

## Development

```
npm install
npm test        # heading tree, section moves, arrows, layout, cleanup
npm run build   # dist/main.js, dist/styles.css, dist/manifest.json
```

Copy the three files in `dist/` into `<vault>/.obsidian/plugins/outline-flowchart/` to try it. Releases are built by GitHub Actions from a pushed tag, as in Tasks Flowchart.

## License

MIT
