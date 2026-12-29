import { appendFileSync } from "node:fs";

import { handlePreviewSignals } from "../publishing/preview-server.ts";
import { buildCover, buildSite, prepareSite, preview, verifySite } from "../ssg/vitepress/build.ts";
import { translationSummary } from "./translation-summary.ts";

try {
  switch (process.argv[2]) {
    case "prepare":
      console.log(prepareSite(process.argv[3]).output);
      break;
    case "build": {
      const { editions, warnings, message } = buildSite(process.argv[3]);
      const { GITHUB_STEP_SUMMARY, GITHUB_REPOSITORY, GITHUB_SHA } = process.env;
      const docsBlob =
        GITHUB_REPOSITORY && GITHUB_SHA
          ? `https://github.com/${GITHUB_REPOSITORY}/blob/${GITHUB_SHA}`
          : undefined;
      const summary = translationSummary(editions, warnings, docsBlob);
      console.log(summary.text);
      if (summary.details) console.warn(summary.details);
      if (GITHUB_STEP_SUMMARY) appendFileSync(GITHUB_STEP_SUMMARY, summary.markdown);
      console.log(message);
      break;
    }
    case "cover": {
      const dist = buildCover();
      if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `dist=${dist}\n`);
      console.log(`Built homepage artifact: ${dist}`);
      break;
    }
    case "preview":
      handlePreviewSignals(await preview());
      break;
    case "verify":
      await verifySite();
      break;
    default:
      throw new Error("Expected prepare, build, cover, preview, or verify command.");
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
