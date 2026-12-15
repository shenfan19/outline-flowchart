import test from 'node:test';
import assert from 'node:assert/strict';
import { loadView, loadStyle, DEFAULT_STYLE } from '../src/view/settings.ts';

test('settings from 0.3.0 carry over to branches and arrows', () => {
  const style = loadStyle({ lineWidth: 2.5, treeColor: '#112233', linkColor: '#445566' }, { treeEdge: 'straight', linkEdge: 'step' });
  assert.equal(style.branchWidth, 2.5);
  assert.equal(style.arrowWidth, 2.5);
  assert.equal(style.branchColor, '#112233');
  assert.equal(style.arrowColor, '#445566');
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

test('branch shapes folded together in 0.6.5 load as the one they joined', () => {
  assert.equal(loadStyle({ branchShape: 'simplebezier' }).branchShape, 'default');
  assert.equal(loadStyle({ branchShape: 'step' }).branchShape, 'smoothstep');
  assert.equal(loadStyle({}, { treeEdge: 'simplebezier' }).branchShape, 'default');
});
