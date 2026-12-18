import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTree, descendantIds, visibleRows, pickerRows } from '../../src/lib/notes.js';

const n = (id, parent_id = null) => ({ note_id: id, parent_id, title: id });
const ids = nodes => nodes.map(x => x.note.note_id);

test('buildTree nests children under their parent, keeping input order', () => {
  const tree = buildTree([n('a'), n('b'), n('a1', 'a'), n('a2', 'a'), n('a1x', 'a1')]);
  assert.deepEqual(ids(tree), ['a', 'b']);
  assert.deepEqual(ids(tree[0].children), ['a1', 'a2']);
  assert.deepEqual(ids(tree[0].children[0].children), ['a1x']);
});

test('buildTree puts a page whose parent is missing or itself at the root', () => {
  const tree = buildTree([n('a', 'gone'), n('b', 'b')]);
  assert.deepEqual(ids(tree), ['a', 'b']);
});

test('buildTree survives a parent cycle: both pages stay reachable', () => {
  const tree = buildTree([n('a', 'b'), n('b', 'a'), n('c')]);
  const all = [];
  const walk = nodes => nodes.forEach(x => { all.push(x.note.note_id); walk(x.children); });
  walk(tree);
  assert.deepEqual(all.sort(), ['a', 'b', 'c']);
});

test('descendantIds returns every page below, not the page itself, and stops on cycles', () => {
  const notes = [n('a'), n('a1', 'a'), n('a1x', 'a1'), n('b')];
  assert.deepEqual([...descendantIds(notes, 'a')].sort(), ['a1', 'a1x']);
  assert.equal(descendantIds([n('a', 'b'), n('b', 'a')], 'a').size, 1);
});

test('visibleRows lists children only under expanded parents, with depth', () => {
  const tree = buildTree([n('a'), n('a1', 'a'), n('a1x', 'a1'), n('b')]);
  assert.deepEqual(visibleRows(tree, {}).map(r => [r.note.note_id, r.depth, r.hasChildren, r.open]),
    [['a', 0, true, false], ['b', 0, false, false]]);
  const rows = visibleRows(tree, { a: true });
  assert.deepEqual(rows.map(r => r.note.note_id), ['a', 'a1', 'b']);
  assert.equal(rows[1].depth, 1);
});

test('pickerRows leaves out the page and its descendants', () => {
  const notes = [n('a'), n('a1', 'a'), n('b'), n('b1', 'b')];
  assert.deepEqual(pickerRows(notes, 'a').map(r => r.note.note_id), ['b', 'b1']);
});
