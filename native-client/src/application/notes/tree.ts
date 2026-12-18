import type { Note } from '@/domain';

/** The fields the tree needs; a full `Note` fits. */
export type TreeNote = Pick<Note, 'id' | 'parentId' | 'title'>;

export interface TreeNode<T extends TreeNote = TreeNote> {
  note: T;
  children: TreeNode<T>[];
}

export interface TreeRow<T extends TreeNote = TreeNote> {
  note: T;
  depth: number;
  hasChildren: boolean;
  open: boolean;
}

/**
 * Nests pages under their parent, in input order. A page whose parent is
 * missing, deleted or itself, and every page in a parent cycle, shows at the
 * root, so no live page ever disappears. (Port of web/src/lib/notes.js.)
 */
export function buildTree<T extends TreeNote>(
  notes: readonly T[],
): TreeNode<T>[] {
  const nodes = new Map<string, TreeNode<T>>(
    notes.map(n => [n.id, { note: n, children: [] }]),
  );
  const roots: TreeNode<T>[] = [];
  for (const n of notes) {
    const node = nodes.get(n.id)!;
    const parent =
      n.parentId !== null && n.parentId !== n.id
        ? nodes.get(n.parentId)
        : undefined;
    if (parent) {
      parent.children.push(node);
    } else {
      roots.push(node);
    }
  }
  // Pages in a cycle are children of each other, so nothing above reached
  // them: take the first unreached page of each cycle as a root.
  const seen = new Set<string>();
  const mark = (node: TreeNode<T>): void => {
    if (seen.has(node.note.id)) {
      return;
    }
    seen.add(node.note.id);
    node.children.forEach(mark);
  };
  roots.forEach(mark);
  for (const n of notes) {
    if (seen.has(n.id)) {
      continue;
    }
    const node = nodes.get(n.id)!;
    // Cut the link to its parent, or the tree would loop forever.
    const parent = nodes.get(n.parentId!)!;
    parent.children = parent.children.filter(child => child !== node);
    roots.push(node);
    mark(node);
  }
  return roots;
}

/** Ids of every page below `id`, not including it. Stops on cycles. */
export function descendantIds(
  notes: readonly TreeNote[],
  id: string,
): Set<string> {
  const kids = new Map<string, string[]>();
  for (const n of notes) {
    if (n.parentId === null) {
      continue;
    }
    kids.set(n.parentId, [...(kids.get(n.parentId) ?? []), n.id]);
  }
  const out = new Set<string>();
  const stack = [...(kids.get(id) ?? [])];
  while (stack.length > 0) {
    const next = stack.pop()!;
    if (next === id || out.has(next)) {
      continue;
    }
    out.add(next);
    stack.push(...(kids.get(next) ?? []));
  }
  return out;
}

/** Flattens the tree for a list: children only under expanded parents. */
export function visibleRows<T extends TreeNote>(
  roots: readonly TreeNode<T>[],
  expanded: Readonly<Record<string, boolean>>,
): TreeRow<T>[] {
  const rows: TreeRow<T>[] = [];
  const walk = (nodes: readonly TreeNode<T>[], depth: number): void => {
    for (const node of nodes) {
      const open = Boolean(expanded[node.note.id]);
      rows.push({
        note: node.note,
        depth,
        hasChildren: node.children.length > 0,
        open,
      });
      if (open) {
        walk(node.children, depth + 1);
      }
    }
  };
  walk(roots, 0);
  return rows;
}

/**
 * Every page `excludeId` can move under: all but itself and its descendants,
 * indented by depth.
 */
export function pickerRows<T extends TreeNote>(
  notes: readonly T[],
  excludeId: string,
): { note: T; depth: number }[] {
  const blocked = descendantIds(notes, excludeId);
  blocked.add(excludeId);
  const rows: { note: T; depth: number }[] = [];
  const walk = (nodes: readonly TreeNode<T>[], depth: number): void => {
    for (const node of nodes) {
      if (blocked.has(node.note.id)) {
        continue;
      }
      rows.push({ note: node.note, depth });
      walk(node.children, depth + 1);
    }
  };
  walk(buildTree(notes), 0);
  return rows;
}
