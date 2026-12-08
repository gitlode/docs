# Publish and recover the Pages sites

The product homepage at `https://gitlode.github.io/` is the organization site. The documentation at
`https://gitlode.github.io/docs/` is the `gitlode/docs` project site. Review both in the
[local preview](../contributing/development.md#site-builds-and-preview) and use the CI results to
review the PR. Each site's deployment job uses its repository's `github-pages` environment and
holds the Pages and OIDC write permissions.

## Set up and publish the homepage

1. Merge the reviewed change to `gitlode/docs` and record its full `main` commit SHA after CI passes.
   For the first homepage release, confirm the edition links already resolve under the hosted `/docs/`.
2. The organization owner creates the public `gitlode/gitlode.github.io` repository or prepares
   its existing `main` branch. In **Settings → Pages → Build and deployment**, choose **GitHub Actions**.
3. Copy the [homepage workflow template](../../.github/pages/deploy-homepage.yml) to
   `.github/workflows/deploy-homepage.yml` on `main` in `gitlode/gitlode.github.io`. The workflow
   builds the homepage from the supplied `gitlode/docs` revision and deploys it using the organization
   site's Pages permissions.
4. On the organization site repository, open **Actions → Deploy homepage → Run workflow**. Select
   `main`, enter the approved `gitlode/docs` commit as `docs_sha` and run it. After deployment, open
   `https://gitlode.github.io/` and follow each edition and language link. Record the workflow run
   and source SHA.
5. After the homepage is live, [publish the documentation revision](#publish-an-approved-revision)
   that points the `gitlode` header title to `/`. Confirm the title opens the homepage from an edition.

For later edition path changes, publish the destination pages first, then run **Deploy homepage**
with the corresponding source SHA and verify the links again. For a homepage-only change, run
**Deploy homepage** with the approved revision. Recover the homepage by dispatching the workflow
with a previous verified `gitlode/docs` SHA and checking its edition links against the live `/docs/`.

## Before the first launch

The owner authorizes the first documentation launch. A maintainer uses
[Deploy documentation](../../.github/workflows/deploy.yml) to publish the approved revision.

1. Review the production changes, wait for the **Test and Build** PR check and squash merge into `main`.
   Record the **full main commit SHA** after the merge.
2. In [Settings → Pages](https://github.com/gitlode/docs/settings/pages), confirm the
   publishing source is **GitHub Actions** and the custom domain is empty. The expected
   site is `https://gitlode.github.io/docs/`.
3. The public GitHub API on 2026-11-19 showed the existing `github-pages` environment
   allowed the `main` branch only and listed no required reviewer. Recheck if those
   settings change. The owner can add reviewer protection if they want an additional
   approval for every deployment. Direct manual dispatch otherwise requires repository write access.

## Publish an approved revision

1. In [Actions → Documentation validation](https://github.com/gitlode/docs/actions/workflows/ci.yml),
   confirm **Test and Build** succeeded for the current **main** commit and record its full SHA.
2. After owner approval, open [Actions → Deploy documentation](https://github.com/gitlode/docs/actions/workflows/deploy.yml).
   Select **Run workflow**, branch **main**, and paste the full docs SHA into the required
   **publish_sha** field. This run builds and verifies the approved revision, uploads the
   documentation artifact from `dist/docs/` and deploys it at `/docs/`. If `main` has moved, review
   the new revision before dispatching again.
   Wait for any configured environment approval and the deploy job. For a permission failure,
   check the environment branch rule, Pages source, and whether `actions/deploy-pages` is
   allowed. A repository-wide writable token or a personal token is unnecessary.
3. Record the publish run URL, docs SHA, edition pins and hosted verification result in the
   release PR or release record. The deploy run's **Verified Pages candidate** summary lists
   the SHA and edition pins. Mark a release known-good only after the hosted checks pass.
   For an example, see the [first verified deployment](../handoff/production-readiness.md#p5-deployment-verification-and-recovery).

## Verify the hosted release

Start at the deploy job's environment URL. Open the following directly over HTTPS and refresh:

- `/docs/` and every configured edition's English and Japanese home. Open the homepage from the
  `gitlode` header title. Check the version switch
  preserves the language, the language switch preserves the document, and styling and scripts load.
- A nested page such as `/docs/stable/en/design/plugins/`. Follow a heading link and reload
  with its fragment. On a document page, compare its canonical link's commit with the run summary.
- A Japanese fallback page and the Japanese Profiling Guide. Compare the language and notices
  with the local preview of the approved revision. Search for `CLI` in each edition and locale,
  then open a result and check its page and fragment. Check the browser network panel for failed
  same-site asset requests.
- A nonexistent path and excluded paths such as `/docs/config/editions.json`,
  `/docs/.generated/preview.json` and `/docs/docs/handoff/current.md` should return HTTP 404.

## Recover a release

- If the build or upload fails, inspect the `prepare` job of the deployment run. For an upload
  failure, check the run log and repository or organization policy for `actions/upload-pages-artifact`
  and `actions/upload-artifact`. Correct the failure and dispatch the approved revision again.
- **Deployment or hosted checks failed:** Check the live site and the environment deployment
  history. Record the affected run and symptoms. For an earlier known-good publish run,
  choose **Re-run all jobs** on that run with owner authorization. GitHub reuses the original
  ref and docs SHA. The workflow reacquires its pins, rebuilds and validates all editions,
  and deploys an artifact named for the new attempt. Repeat all hosted checks. Coordinate
  with other maintainers so a queued manual publication does not immediately supersede recovery.
- **The old run cannot be rerun:** Use an ordinary recovery PR on main to restore the reviewed
  known-good source configuration, translations, lockfile and relevant site implementation
  from Git history. Confirm all pins can be acquired. Publish the resulting `main` SHA through
  the [publication steps](#publish-an-approved-revision). If a pin cannot be fetched, stop and
  select a reviewed, reproducible recovery revision with the owner.
- **First launch, no known-good deployment:** Stop issuing publish runs. If the served site
  needs immediate withdrawal, an owner with admin or maintainer access can select **Unpublish
  site** in Settings → Pages. Correct the failure and obtain approval for the next publish
  attempt. [GitHub's unpublish procedure](https://docs.github.com/en/pages/getting-started-with-github-pages/unpublishing-a-github-pages-site)
