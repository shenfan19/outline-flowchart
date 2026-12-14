import test from 'node:test';
import assert from 'node:assert/strict';
import { loadView, loadStyle, DEFAULT_STYLE } from '../src/view/settings.js';

test('settings from 0.3.0 carry over to branches and links', () => {
  const style = loadStyle({ lineWidth: 2.5, treeColor: '#112233', linkColor: '#445566' }, { treeEdge: 'straight', linkEdge: 'step' });
  assert.equal(style.branchWidth, 2.5);
  assert.equal(style.linkWidth, 2.5);
  assert.equal(style.branchColor, '#112233');
  assert.equal(style.linkColor, '#445566');
  assert.equal(style.branchShape, 'straight');
  assert.equal('linkEdge' in loadView({ linkEdge: 'step' }), false);
});

test('values of the wrong kind or out of range fall back to defaults', () => {
  const style = loadStyle({ branchWidth: 99, branchShape: 'zigzag', fontSize: '12' });
  assert.equal(style.branchWidth, DEFAULT_STYLE.branchWidth);
  assert.equal(style.branchShape, DEFAULT_STYLE.branchShape);
  assert.equal(style.fontSize, DEFAULT_STYLE.fontSize);
  assert.equal(loadView({ flow: 'left', branch: 'right' }).branch, 'down');
});
