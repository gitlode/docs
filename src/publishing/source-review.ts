import { join } from "node:path";

import { sourceTree } from "./markdown.ts";
import { fetchSource, git, isPublicationPath, loadNavigation, loadSources } from "./pipeline.ts";

export function reviewSource(root: string, edition: string, ref?: string) {
  const sources = loadSources(root);
  if (!Object.hasOwn(sources.editions, edition)) throw new Error(`Unknown edition: ${edition}`);
  const current = sources.editions[edition];
  const selected = new Set(loadNavigation(root, edition).files);
  const target = { ...current, ref: ref ?? current.ref };
  const commit = fetchSource(root, sources.repository, edition, target);
  const tree = sourceTree(root, commit);
  const regular = (path: string) => /^(100644|100755)$/.test(tree.get(path)?.mode ?? "");
  const changes = git(join(root, ".generated/source"), [
    "diff",
    "--name-status",
    "--find-renames",
    current.commit,
    commit,
    "--",
    "*.md",
  ])
    .toString()
    .trimEnd();
  return {
    current: { ref: current.ref, commit: current.commit },
    candidate: { ref: target.ref, commit },
    changes,
    unavailable: [...selected].filter((path) => !regular(path)),
    unlisted: [...tree.keys()].filter(
      (path) => isPublicationPath(path) && regular(path) && !selected.has(path),
    ),
  };
}
