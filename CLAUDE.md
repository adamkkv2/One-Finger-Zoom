# Notes for working on this repo

- Every push to `main` is published immediately (the owner's choice: personal use, no separate test step). The workflow moves `release` to match `main` and creates the release.
- For each new version:
  - Bump `@version` in `one-finger-zoom.user.js`.
  - Add the version at the top of `CHANGELOG.md`.
  - Commit with the first line `vX.Y.Z: Short title` and the release notes as the rest of the message. The workflow turns that commit into release `vX.Y.Z` with the notes and the script attached.
- Keep `@updateURL` and `@downloadURL` pointing at the `release` branch.
- A commit that edits `.github/workflows/` must be pushed to both `main` and `release` by hand: the workflow isn't allowed to push workflow-file changes.
