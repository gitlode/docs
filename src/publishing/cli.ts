import { resolve } from "node:path";
import { parseArgs } from "node:util";

import { acquire, loadSources, stage } from "./pipeline.ts";
import { reviewSource } from "./source-review.ts";
import { transferTranslations } from "./translation-transfer.ts";

try {
  const root = resolve(import.meta.dirname, "../..");
  switch (process.argv[2]) {
    case "transfer": {
      const usage =
        "Replace all Japanese translations in the destination edition.\n\n" +
        "npm run translations:transfer -- --from <edition> --to <edition>";
      const { values } = parseArgs({
        args: process.argv.slice(3),
        options: { from: { type: "string" }, to: { type: "string" }, help: { type: "boolean" } },
      });
      if (values.help) {
        console.log(usage);
        break;
      }
      if (!values.from || !values.to) throw new Error(usage);
      const result = transferTranslations(root, values.from, values.to);
      console.log(`Replaced all Japanese translations in ${result.to} using ${result.from}.`);
      console.log(result);
      break;
    }
    case "acquire":
      acquire(root, loadSources(root));
      break;
    case "review": {
      const usage = "npm run source:review -- <edition> [refs/heads/... | refs/tags/...]";
      const [, , , edition, ref] = process.argv;
      if (edition === "--help") {
        console.log(usage);
        break;
      }
      if (!edition || process.argv.length > 5) throw new Error(usage);
      const { current, candidate, changes, unavailable, unlisted } = reviewSource(
        root,
        edition,
        ref,
      );
      console.log(`Current ${edition}: ${current.ref} at ${current.commit}`);
      console.log(`Candidate (config/${edition}/source.json is unchanged):`);
      console.log(JSON.stringify(candidate, null, 2));
      console.log("\nMarkdown changes:\n" + (changes || "(none)"));
      console.log(
        "\nSelected but missing or non-regular:\n" + (unavailable.join("\n") || "(none)"),
      );
      console.log("\nUnlisted publication candidates:\n" + (unlisted.join("\n") || "(none)"));
      console.log(
        `\nReview packages: https://github.com/gitlode/gitlode/tree/${candidate.commit}/packages`,
      );
      console.log(
        `Repository README: https://github.com/gitlode/gitlode/blob/${candidate.commit}/README.md`,
      );
      break;
    }
    case "stage": {
      console.log(stage(root));
      break;
    }
    default:
      throw new Error("Expected acquire, review, stage, or transfer command.");
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
