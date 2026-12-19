import type { MovieComment } from "../types/movie";

export type ThreadRow<T> = { comment: T; depth: number; missingTarget: boolean };

export function flattenCommentThread<T extends MovieComment>(rootId: string, replies: readonly T[]): ThreadRow<T>[] {
  const indexed = new Map(replies.map((reply) => [reply.id, reply]));
  const targetOf = (reply: T) => reply.replyToCommentId || reply.parentCommentId || rootId;
  const branches = new Map<string, T[]>();
  const missing = new Set<string>();
  for (const reply of indexed.values()) {
    let parent = targetOf(reply);
    let pointer = parent;
    const visited = new Set([reply.id]);
    while (pointer !== rootId && indexed.has(pointer) && !visited.has(pointer)) {
      visited.add(pointer);
      pointer = targetOf(indexed.get(pointer)!);
    }
    if (visited.has(pointer) || (parent !== rootId && !indexed.has(parent))) {
      missing.add(reply.id);
      parent = rootId;
    }
    const adjacent = branches.get(parent) ?? [];
    adjacent.push(reply);
    branches.set(parent, adjacent);
  }
  // Depth stays visual only: DOM remains readable and even very deep threads don't consume the phone's width.
  const output: ThreadRow<T>[] = [];
  const stack = (branches.get(rootId) ?? []).slice().reverse().map((comment) => ({ comment, depth: 0 }));
  while (stack.length) {
    const { comment, depth } = stack.pop()!;
    output.push({ comment, depth: Math.min(2, depth), missingTarget: missing.has(comment.id) });
    const children = branches.get(comment.id) ?? [];
    for (let i = children.length - 1; i >= 0; i--) stack.push({ comment: children[i], depth: depth + 1 });
  }
  return output;
}
