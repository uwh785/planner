import {
  buildTree,
  descendantIds,
  pickerRows,
  visibleRows,
  type TreeNode,
} from '@/application/notes/tree';

const n = (id: string, parentId: string | null = null) => ({
  id,
  parentId,
  title: id,
});
const ids = (nodes: readonly TreeNode[]) => nodes.map(x => x.note.id);

describe('page tree', () => {
  it('nests children under their parent, keeping input order', () => {
    const tree = buildTree([
      n('a'),
      n('b'),
      n('a1', 'a'),
      n('a2', 'a'),
      n('a1x', 'a1'),
    ]);
    expect(ids(tree)).toEqual(['a', 'b']);
    expect(ids(tree[0]!.children)).toEqual(['a1', 'a2']);
    expect(ids(tree[0]!.children[0]!.children)).toEqual(['a1x']);
  });

  it('puts a page whose parent is missing or itself at the root', () => {
    expect(ids(buildTree([n('a', 'gone'), n('b', 'b')]))).toEqual(['a', 'b']);
  });

  it('survives a parent cycle: every page reachable once, no loop', () => {
    const tree = buildTree([n('a', 'b'), n('b', 'a'), n('c')]);
    const all: string[] = [];
    const walk = (nodes: readonly TreeNode[]): void =>
      nodes.forEach(x => {
        all.push(x.note.id);
        walk(x.children);
      });
    walk(tree);
    expect(all.sort()).toEqual(['a', 'b', 'c']);
  });

  it('descendantIds excludes the page and stops on cycles', () => {
    const notes = [n('a'), n('a1', 'a'), n('a1x', 'a1'), n('b')];
    expect([...descendantIds(notes, 'a')].sort()).toEqual(['a1', 'a1x']);
    expect(descendantIds([n('a', 'b'), n('b', 'a')], 'a').size).toBe(1);
  });

  it('visibleRows shows children only under expanded parents', () => {
    const tree = buildTree([n('a'), n('a1', 'a'), n('a1x', 'a1'), n('b')]);
    expect(
      visibleRows(tree, {}).map(r => [
        r.note.id,
        r.depth,
        r.hasChildren,
        r.open,
      ]),
    ).toEqual([
      ['a', 0, true, false],
      ['b', 0, false, false],
    ]);
    const rows = visibleRows(tree, { a: true });
    expect(rows.map(r => r.note.id)).toEqual(['a', 'a1', 'b']);
    expect(rows[1]!.depth).toBe(1);
  });

  it('pickerRows leaves out the page and its descendants', () => {
    const notes = [n('a'), n('a1', 'a'), n('b'), n('b1', 'b')];
    expect(pickerRows(notes, 'a').map(r => r.note.id)).toEqual(['b', 'b1']);
  });
});
