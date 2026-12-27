# Publishing the Workbench

Publish one GitHub release per software version. Zenodo processes every published GitHub release for this repository. Attach the relative-path app and checksum to the versioned source release.

1. Update the package and lockfile versions, citation metadata, changelog, and `docs/RELEASE-X.Y.Z.md`. Include the download link for `vX.Y.Z` and note that the local archive omits the image and paper mirrors.
2. Set `RELEASE_VERSION` in `.github/workflows/release-3.yml` to the intended version in the same reviewed change. Merge after CI passes. The publisher uses the tested main commit. A manual retry via **Release workbench app build** requires the same green main commit and an input such as `v3.0.2`.
3. Check the release target and run `sha256sum -c sha256.txt` alongside the download. Pin `releases/download/vX.Y.Z/workbench-app.tar.gz` in PyAegean. Preserve previous URLs and hashes, and update the installer test to recognize the canonical tag when moving off the legacy path.
4. Check the published site and [Zenodo version history](https://doi.org/10.5281/zenodo.20657022). If an archive notification reports a failure, check for an existing record with the same source commit before retrying. A second published record for the same source can create a duplicate DOI.

The publisher skips versions with an existing canonical or legacy app tag. Investigate partial releases before continuing. Never move a published tag or replace a pinned asset.

## Historical versions

Through 3.0.1, the app could be published separately under `workbench-app-vX.Y.Z`. Both [v3.0.1](https://github.com/ryanpavlicek/linearaworkbench/releases/tag/v3.0.1) and [workbench-app-v3.0.1](https://github.com/ryanpavlicek/linearaworkbench/releases/tag/workbench-app-v3.0.1) point to [the same source commit](https://github.com/ryanpavlicek/linearaworkbench/commit/6c51c747c8e6f0cc515e6e3aa7fe33e39e6cf89c). The published [3.0.1 source archive](https://doi.org/10.5281/zenodo.25698810) uses the app tag. Both old download links stay valid.
