// Pure helpers for the page tree. `notes` are the summaries GET /api/notes
// returns (note_id, parent_id, title), in creation order.

// buildTree nests pages under their parent. A page whose parent is missing,
// deleted or itself, and every page in a parent cycle, shows at the root, so
// no live page ever disappears from the tree.
export function buildTree(notes) {
  const byId = new Map(notes.map(n => [n.note_id, n]));
  const nodes = new Map(notes.map(n => [n.note_id, { note: n, children: [] }]));
  const roots = [];
  for (const n of notes) {
    const parent = n.parent_id && n.parent_id !== n.note_id ? nodes.get(n.parent_id) : null;
    if (parent && byId.has(n.parent_id)) parent.children.push(nodes.get(n.note_id));
    else roots.push(nodes.get(n.note_id));
  }
  // Pages in a cycle are children of each other, so nothing above reached
  // them: take the first unreached page of each cycle as a root.
  const seen = new Set();
  const mark = node => {
    if (seen.has(node.note.note_id)) return;
    seen.add(node.note.note_id);
    node.children.forEach(mark);
  };
  roots.forEach(mark);
  for (const n of notes) {
    if (seen.has(n.note_id)) continue;
    const node = nodes.get(n.note_id);
    // Cut the link to its parent, or the tree would loop forever.
    const parent = nodes.get(n.parent_id);
    parent.children = parent.children.filter(child => child !== node);
    roots.push(node);
    mark(node);
  }
  return roots;
}

// descendantIds are the ids of every page below `id`, not including it.
export function descendantIds(notes, id) {
  const kids = new Map();
  for (const n of notes) {
    if (!n.parent_id) continue;
    if (!kids.has(n.parent_id)) kids.set(n.parent_id, []);
    kids.get(n.parent_id).push(n.note_id);
  }
  const out = new Set();
  const stack = [...(kids.get(id) ?? [])];
  while (stack.length) {
    const next = stack.pop();
    if (next === id || out.has(next)) continue;
    out.add(next);
    stack.push(...(kids.get(next) ?? []));
  }
  return out;
}

// visibleRows flattens the tree for rendering: children only under expanded
// parents. `expanded` maps a page id to true.
export function visibleRows(roots, expanded) {
  const rows = [];
  const walk = (nodes, depth) => {
    for (const node of nodes) {
      const open = Boolean(expanded[node.note.note_id]);
      rows.push({ note: node.note, depth, hasChildren: node.children.length > 0, open });
      if (open) walk(node.children, depth + 1);
    }
  };
  walk(roots, 0);
  return rows;
}

// pickerRows lists every page a page can move under: all of them except the
// page itself and its descendants, indented by depth.
export function pickerRows(notes, excludeId) {
  const blocked = descendantIds(notes, excludeId);
  blocked.add(excludeId);
  const rows = [];
  const walk = (nodes, depth) => {
    for (const node of nodes) {
      if (blocked.has(node.note.note_id)) continue;
      rows.push({ note: node.note, depth });
      walk(node.children, depth + 1);
    }
  };
  walk(buildTree(notes), 0);
  return rows;
}
