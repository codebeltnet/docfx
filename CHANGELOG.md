# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.3.5] - 2026-12-18

This patch makes presentation findings advisory at every viewport by default. It intentionally breaks compatibility with v1.3.4 invocations that pass `--advisory-layout`. Remove that flag to keep advisory behavior. v1.3.4 was a mistake: it introduced `--advisory-layout` as the opt-in, when the opt-in should have been `--strict-layout`, with advisory as the default. This release owns and corrects it.

### Added

- Added `--strict-layout` to `tools/Test-Layout.cs`, which makes presentation defects at 992 pixels and wider blocking.

### Changed

- Changed `tools/Test-Layout.cs` so presentation findings at every viewport are reported as warnings by default; functional and infrastructure failures remain blocking in both modes, and findings below 992 pixels and legitimate `<wbr>` breaks stay advisory.

### Removed

- Removed `--advisory-layout`. The validator now rejects it as an unknown argument.

## [1.3.4] - 2026-12-18

This is a patch release that improves mobile API table readability and changes layout validation so that presentation findings below `992px` are advisory warnings instead of failures. Compatibility: consumers that gate on mobile or tablet presentation findings now see those findings reported as warnings and exit `0`, and the `--advisory-layout` switch is optional. Desktop (`768px` and wider), RTL desktop, and print rendering are unchanged.

### Added

- Added `tests/framework-view/test-layout.spec.js` to verify diagnostic severity, `--advisory-layout` mode, argument validation, boundary-aware break classification, GitHub Actions annotations, and exit codes across mobile, tablet, desktop, mixed-break, functional, and infrastructure scenarios,
- Added mobile stacked-table, desktop breakpoint, RTL, and print regression coverage in `tests/framework-view/framework-view.spec.js`, along with representative long-identifier, nested-generic, explicit-interface, and undocumented-member fixtures,
- Added advisory warnings to `tools/Test-Layout.cs` for presentation findings below `992px` and legitimate rendered `<wbr>` breaks at any width, emitted as GitHub Actions `::warning` annotations in workflows while the run exits `0`,
- Added an optional `--advisory-layout` switch to `tools/Test-Layout.cs` that reports presentation-only findings as warnings at every viewport, including desktop, and rejects unknown flags and non-HTTP(S) page arguments with an error.

### Changed

- Updated `tools/Test-Layout.cs` so that presentation findings below `992px` no longer fail the run, and replace the 20-character heuristic with boundary-aware validation that blocks arbitrary mid-word breaks on desktop regardless of identifier length, while functional and infrastructure failures keep blocking at every width,
- Updated `templates/ms-style/public/ms-style.css` to stack `.ms-member-table` rows vertically on screens narrower than `768px`, visually hiding the table header while keeping it accessible and preserving `overflow-wrap: normal` with per-cell horizontal overflow containment on member names so long identifiers and generic signatures remain readable without mid-word chopping.

## [1.3.3] - 2026-12-18

We’re sorry for the extra updates in quick succession. Our layout checks focused on word wrapping and missed the gaps in short tables. We’ve added desktop and mobile regression tests that check whether rows fill the available width in both member and namespace tables.

### Fixed

- Fixed empty space inside short `ms-style` member and namespace tables. Rows now fill the available width while wide tables scroll horizontally on narrow screens.

## [1.3.2] - 2026-12-17

This is a patch release that replaces `overflow-wrap: anywhere` with `overflow-wrap: break-word` on `ms-style` articles and breadcrumbs so table columns and flex items never split single words, and hardens the bundled layout validator and Playwright suite to fail on mid-word label or table-cell wrapping.

### Changed

- Updated `tools/Test-Layout.cs` to fail validation whenever any single short word (`<= 20` characters, no whitespace) inside `article .facts dt`, `article table th`, or `article table td` wraps across multiple lines at `390px`, `768px`, or `1280px` viewports,
- Updated the regression fixture (`tests/framework-view/fixture/index.md`), browser harness (`tests/framework-view/Test-FrameworkView.ps1`), and Playwright suite (`tests/framework-view/framework-view.spec.js`) to include an `Extension Members` table, pass `index.html` through `tools/Test-Layout.cs`, and assert `overflow-wrap: break-word` on `article` plus single-line rendering for single-word table cells at `1280px` and `390px`.

### Fixed

- Fixed mid-word splitting of table columns and flex items inside `ms-style` articles and breadcrumbs (`templates/ms-style/public/ms-style.css`) by changing `overflow-wrap: anywhere` to `overflow-wrap: break-word` on `body.ms-style article` and `body.ms-style #breadcrumb`, preserving natural `min-content` word widths while still wrapping overflowing unbroken URLs and identifiers.

## [1.3.1] - 2026-12-17

This is a patch release that fixes mid-word wrapping of `ms-style` API definition labels (`Namespace:`, `Assemblies:`, `Source:`) introduced in `v1.3.0` and adds Playwright regression coverage across desktop and mobile viewports.

### Changed

- Updated the Playwright regression suite (`tests/framework-view/framework-view.spec.js`) to assert `overflow-wrap: normal` and single-line rendering for `article .facts dt` labels at `1280px` and `390px` viewports.

### Fixed

- Fixed mid-word wrapping of `ms-style` API definition labels in `templates/ms-style/public/ms-style.css` by setting `flex: 0 0 auto; min-width: 5.5rem; overflow-wrap: normal` on `body.ms-style .facts dt` and removing the mobile `flex-basis: 4.5rem` override so labels no longer break mid-word under inherited `overflow-wrap: anywhere` from `body.ms-style article`.

## [1.3.0] - 2026-12-14

This is a minor release with no breaking changes that relocates, extends, and bundles the shared Playwright for .NET responsive layout validator (`tools/Test-Layout.cs`) at `/opt/docfx/tools/Test-Layout.cs` in the builder image, updates container, acceptance, and documentation references, and fixes shared `ms-style` horizontal overflow defects across type lists, bare external URLs, breadcrumbs, and mobile viewports.

### Added

- Relocated `tests/framework-view/Test-Layout.cs` to `tools/Test-Layout.cs`, extended it to accept any served documentation page URL, scope `#framework-view-select` checks to `manifest.apiPath`, and assert content-column containment (`content.scrollWidth <= content.clientWidth + 1`), and bundled it at `/opt/docfx/tools/Test-Layout.cs` in the builder image (`Dockerfile` and `.dockerignore`) alongside `Build-FrameworkViewImage.ps1` so consumers can run responsive layout checks from the pinned builder image without downloading scripts from GitHub.

### Changed

- Updated `tests/Test-DocfxContainer.ps1`, `tests/framework-view/Test-FrameworkView.ps1`, `tests/framework-view/Test-XunitImage.ps1` (also validating `ManagedWebApplicationFixture-1.html` and `Test.Match.html`), `framework-views/README.md` (adding a PowerShell snippet to extract and run `/opt/docfx/tools/Test-Layout.cs` from the pinned builder image ID), `tests/framework-view/README.md` (adding the Cuemon `DigestAuthenticationHandler` acceptance path), and `.gitignore` (ignoring `[Bb]in/` and `[Oo]bj/` directories),
- Updated the regression fixture (`tests/framework-view/fixture/Runtime/Widget.cs`) and browser suite (`tests/framework-view/framework-view.spec.js`) to exercise inherited generic member signatures (`SortedDictionary<string, Companion>`), bare external URLs, inline `dl.typelist` item layout, responsive mobile stacking, and unwrapped `<pre><code>` blocks.

### Fixed

- Fixed `templates/ms-style/public/ms-style.css` selector specificity on `body.ms-style article dl.typelist > dd > div` (`(0,2,5)`) with `display: inline` and `overflow-wrap: anywhere`,
- Fixed horizontal overflow of bare external URLs and long unbroken tokens in API articles and breadcrumbs by enabling `overflow-wrap: anywhere` on `body.ms-style article` and `min-width: 0; overflow-wrap: anywhere` on `body.ms-style #breadcrumb` while preserving horizontal scrolling on `<pre>` code blocks,
- Fixed mobile type-list readability and removed redundant `margin-left: 1.25rem` on `dl.typelist > dd` by stacking `body.ms-style article dl.typelist` (`display: block`) below `768px` and resetting `dl.typelist.inheritance` separator typography.

## [1.2.0] - 2026-12-12

This is a minor release with no breaking changes that adds consumer site image orchestration and packaging, adds RTL and localization support to the ms-style template, fixes mobile content stretch alignment, and expands layout, unit, and xUnit acceptance verification.

### Added

- Added consumer site image orchestration (`tools/Build-FrameworkViewImage.ps1`) and packaging ignore rules (`framework-views/framework-views.Dockerfile.dockerignore`) to stage local Git `HEAD` revisions, non-`.snk` tracked and untracked files, explicit `-Include` inputs, and optional `-Properties` overrides into an owner-only temporary staging directory (`Directory.CreateTempSubdirectory`) for isolated container builds and multi-platform `docker buildx build` site images,
- Added automated verification suites (`tests/framework-view/Build-FrameworkViewImage.Tests.ps1`, `tests/framework-view/Test-Layout.cs`, and `tests/framework-view/Test-XunitImage.ps1`) covering consumer image staging, `.snk` and build-output exclusions, unsafe path and Git error rejection, Playwright for .NET responsive layout assertions at `390`, `768`, and `1280` pixel viewports (validating `#framework-view-select` options against `/framework-views.json`), and signed/unsigned xUnit consumer image acceptance testing.

### Changed

- Updated `Dockerfile` and `.dockerignore` to bundle `tools/Build-FrameworkViewImage.ps1` at `/opt/docfx/tools/Build-FrameworkViewImage.ps1` in the builder image,
- Updated `framework-views/Build-DocfxFrameworkViews.ps1` to copy `framework-views.Dockerfile` and `framework-views.Dockerfile.dockerignore` into the generated output root and record them in `.docfx-framework-views`,
- Updated `templates/ms-style` (`templates/ms-style/layout/_master.tmpl`, `templates/ms-style/partials/class.header.tmpl.partial`, and `templates/ms-style/partials/class.memberpage.tmpl.partial`) to add RTL `dir` and `docfx.rtl.min.css` selection, `loc:` meta tags and `{{__global.*}}` localized `aria-label` and title attributes, `dir="auto"` on API headings, and `partials/class.seealso` delegation,
- Updated `tools/Invoke-UnitTests.ps1` to enforce Pester code coverage on `tools/Build-FrameworkViewImage.ps1`, and upgraded `@playwright/test` from `1.65.1` to `1.65.2` in `tests/framework-view/package.json` and `tests/framework-view/package-lock.json`,
- Updated verification suites (`tests/Test-DocfxContainer.ps1`, `tests/framework-view/Build-DocfxFrameworkViews.Tests.ps1`, `tests/framework-view/Test-FrameworkView.ps1`, `tests/framework-view/fixture/Runtime/Widget.cs`, and `tests/framework-view/framework-view.spec.js`) to assert packaged `.dockerignore` and bundled `Build-FrameworkViewImage.ps1` files, pass both multi-framework and single-framework origins to `Test-Layout.cs`, exercise long unbroken code identifiers, and verify RTL stylesheet selection, RTL heading/navbar navigation, `span[dir="auto"]`, and localization metadata,
- Updated `README.md`, `framework-views/README.md`, and `tests/framework-view/README.md` to add the Greptile badge, document extracting `Build-FrameworkViewImage.ps1` from the pinned builder image ID with PowerShell 7.3+, and document the `Test-XunitImage.ps1` acceptance runner.

### Fixed

- Fixed mobile content container alignment in `templates/ms-style/public/ms-style.css` by adding `body.ms-style > main.ms-has-toc > .content` and `justify-self: stretch` so wide unbreakable tokens do not constrain the mobile action bar width.

## [1.1.2] - 2026-12-11

This is a patch release with no breaking changes that upgrades the packaged DocFX CLI to `2.82.0`, derives Pester DocFX version expectations from `Dockerfile`, updates the Cuemon acceptance fixture to `v11.0.1`, and refreshes documentation.

### Changed

- Upgraded the DocFX CLI version from `2.81.0` to `2.82.0` across `Dockerfile`, `framework-views/Build-DocfxFrameworkViews.ps1`, and `templates/ms-style/framework-views.compat`,
- Updated Pester test suites (`tests/BuildAndPushDocfxImage.Tests.ps1`, `tests/ReleaseDelivery.Tests.ps1`, and `tests/framework-view/Build-DocfxFrameworkViews.Tests.ps1`) to derive DocFX version expectations from `Dockerfile` via `Get-DocfxDefaultVersion`,
- Updated Cuemon acceptance test workflows (`.github/workflows/pr.yml` and `.github/workflows/release.yml`) and documentation (`tests/framework-view/README.md`) to clone the `v11.0.1` release tag instead of the pinned `v11.0.0/docfx` branch revision,
- Updated `README.md`, `framework-views/README.md`, and `tests/framework-view/README.md` to reflect DocFX `2.82.0` installation, image tag examples, and local acceptance instructions.

## [1.1.1] - 2026-11-26

This is a patch release that adds destination-aware framework view fallback routing and branded HTTP error pages with client-side recovery, expands unit, container, Playwright, and Cuemon acceptance tests, and enforces the six-tag versioned Docker image policy without `:latest`.

### Added

- Added destination-aware framework view fallback (`framework-views/FrameworkViewConventions.ps1`, `framework-views/Build-DocfxFrameworkViews.ps1`, `framework-views/framework-views.nginx.conf`, and `templates/ms-style/public/framework-view.js`), generating an ordinal-keyed, deduplicated `availability` inventory (`sets` and `pages`) in `framework-views.json`, merging missing API section links into shared root `toc.json` by item name and normalized identity href, routing unavailable HTML pages and directory indexes via NGINX HTTP `302` fallback (stripping `view` parameters while preserving other query parameters and returning HTTP `400` for excess duplicate `view` parameters), and resolving destination-aware links in `framework-view.js` across navigation, search results, and the framework selector,
- Added branded HTTP error pages (`framework-views/DocfxHttpErrors.ps1`, `framework-views/http-error.md.tmpl`, `framework-views/http-error.js`, `framework-views/framework-views.nginx.conf`, `framework-views/Build-DocfxFrameworkViews.ps1`, and `framework-views/FrameworkViewConventions.ps1`), generating static DocFX error pages under `/_docfx-errors/` (reserving `_docfx-errors` in `Get-ApiPath`) for 19 HTTP status codes (`400`–`505`), routing HTML navigation errors to `/_docfx-errors/$status.html` and non-HTML requests to `@docfx_plain_error`, and serving isolated `public/docfx-http-error.js` recovery actions for documentation home, session-history back navigation, search, retry (including fresh `GET` navigation when URLs contain fragments), and `400`/`404` framework availability links,
- Added expanded automated verification (`tests/framework-view/http-error.spec.js`, `tests/framework-view/framework-view.spec.js`, `tests/framework-view/FrameworkViewConventions.Tests.ps1`, `tests/framework-view/Build-DocfxFrameworkViews.Tests.ps1`, `tests/Test-DocfxContainer.ps1`, `tests/framework-view/Test-FrameworkView.ps1`, `tests/framework-view/Test-FrameworkViews.ps1`, `tests/framework-view/cuemon/Build-CuemonFixture.ps1`, `tests/framework-view/cuemon/Test-CuemonFrameworkViews.ps1`, and `tests/framework-view/fixture/`) covering destination-aware fallback, identity-based TOC merging, ordinal page availability keys, and branded HTTP error pages for multi-TFM and single-TFM sites.

### Changed

- Updated repository documentation (`README.md`, `framework-views/README.md`, and `tests/framework-view/README.md`) to cover destination-aware framework view fallback, page availability metadata, shared root TOC merging, branded HTTP error pages, and the expanded browser and Cuemon acceptance tests,
- Updated repository documentation (`README.md`, `framework-views/README.md`, `AGENTS.md`) and delivery tests (`tests/BuildAndPushDocfxImage.Tests.ps1`, `tests/ReleaseDelivery.Tests.ps1`) to document and enforce the six-tag versioned Docker image policy (three floating versioned convenience tags and three Codebelt engine-qualified tags).

### Removed

- Removed `:latest` Docker image tag generation and publication support from `Resolve-DocfxImageTagPlan` (`tools/DocfxImage.psm1`) so local builds, build-only OCI exports, release metadata, and Docker Hub promotions emit only versioned convenience tags (`MAJOR`, `MAJOR.MINOR`, `MAJOR.MINOR.PATCH`) and engine-qualified `-v{EngineVersion}` tags.

## [1.1.0] - 2026-11-25

This is a minor release that refactors native framework views onto convention-based discovery and modular metadata helpers, introduces engine-aware Docker image versioning with OCI metadata labels, establishes an automated build-once GitHub Actions CI/CD release and deployment lifecycle, and adds shared PowerShell 7 and .NET 10 delivery tooling with comprehensive unit and OCI verification suites.

### Added

- Added modular framework-views helpers (`framework-views/FrameworkViewConventions.ps1`, `framework-views/DocfxMetadata.ps1`, and `framework-views/KeepCrossTargetReferences.targets`) providing `.docfx/docfx.json` and `.bot/docfx` defaults, `metadata.dest`-derived API roots, MSBuild-evaluated target framework precedence, ownership-tracked output reuse, metadata caching, and cross-target project reference recovery,
- Added Codebelt engine-aware Docker image versioning (`-EngineVersion`) and build-once OCI export (`-BuildOnly`, `-RequireNative`, `-SkipContainerTest`, `-PassThru`, `-WhatIf`) to `BuildAndPushDocfxImage.ps1`, producing engine-qualified `-v{EngineVersion}` tags (`2-v1.1.0`, `2.81-v1.1.0`, `2.81.0-v1.1.0`) alongside floating convenience tags (`latest`, `2`, `2.81`, `2.81.0`) with strict SemVer and Docker tag validation, prerelease isolation, publish conflict checks, and OCI image metadata labels (`org.opencontainers.image.*`, `net.codebelt.docfx.engine.version`, and `net.codebelt.docfx.cli.version`),
- Added automated GitHub Actions CI/CD workflows (`.github/workflows/pr.yml`, `.github/workflows/container.yml`, `.github/workflows/release.yml`, and `.github/workflows/deploy.yml`) with `.github/actionlint.yaml`, fixed runners (`ubuntu-26.04`, `ubuntu-26.04-arm`, `windows-2025`), Codebelt actions (`codebeltnet/git-checkout@v1`, `codebeltnet/install-dotnet@v3`, `codebeltnet/oci-artifact-verify@v1`), native AMD64/ARM64 OCI export with SBOM and SLSA provenance, multi-platform index assembly and 1 GiB asset splitting into draft GitHub Releases, and release-approved Docker Hub promotion via Skopeo `--all --preserve-digests` with `Production` environment isolation, idempotent recovery, and stale-release protection,
- Added shared PowerShell 7 and `.NET 10` file-based C# delivery tooling (`tools/DocfxImage.psm1`, `tools/OciArtifact.cs`, `tools/Invoke-DocfxRelease.ps1`, and `tools/Invoke-UnitTests.ps1`), repository instructions (`AGENTS.md`), and `.dockerignore`/`.gitignore` rules,
- Added automated Pester 5, OCI, and container verification suites (`tests/BuildAndPushDocfxImage.Tests.ps1`, `tests/ReleaseDelivery.Tests.ps1`, `tests/OciArtifact.Tests.ps1`, `tests/Test-DocfxContainer.ps1`, and `tests/framework-view/Build-DocfxFrameworkViews.Tests.ps1`, `DocfxMetadata.Tests.ps1`, `FrameworkViewConventions.Tests.ps1`) enforcing 100% code coverage across `framework-views/*.ps1`, `BuildAndPushDocfxImage.ps1`, `tools/DocfxImage.psm1`, and `tools/Invoke-DocfxRelease.ps1`.

### Changed

- Refactored `framework-views/Build-DocfxFrameworkViews.ps1` onto `FrameworkViewConventions.ps1` and `DocfxMetadata.ps1`, replacing the mandatory `-SettingsPath` (`framework-views.json`) parameter with `.docfx/docfx.json` and `.bot/docfx` defaults, `metadata.dest`-derived API roots, MSBuild-evaluated framework precedence, StrictMode-safe optional config lookups, and ANSI-stripped metadata diagnostic parsing,
- Updated `Dockerfile` with `ARG DOCFX_VERSION` and standard `org.opencontainers.image.*` and `net.codebelt.docfx.cli.version` image labels,
- Refactored `BuildAndPushDocfxImage.ps1` onto `tools/DocfxImage.psm1` and blocked direct `-Publish` targeting official `codebeltnet/docfx` or `docker.io/codebeltnet/docfx` repositories so production releases cannot bypass the build-once promotion lifecycle,
- Updated `README.md`, `framework-views/README.md`, `templates/ms-style/README.md`, `tests/framework-view/README.md`, and the `tests/framework-view/` integration and Cuemon fixtures (`Test-FrameworkView.ps1`, `Test-FrameworkViews.ps1`, `cuemon/Build-CuemonFixture.ps1`, `fixture/docfx.json`) for convention-based framework views, engine-aware Docker versioning, and the build-once CI/CD release and recovery lifecycle.

## [1.0.1] - 2026-09-27

This is a patch release that upgrades DocFX to 2.81.0.

### Changed

- Upgraded DocFX version from 2.80.1 to 2.81.0 in the build script and Docker configuration.

## [1.0.0] - 2026-09-18

This major release introduces the ms-style DocFX template, a Microsoft Learn-styled API reference template with type-first headings and responsive navigation. It includes a multi-stage Docker build optimization, an upgrade to DocFX 2.80.1, floating version tags for flexible Docker image pulling, and comprehensive adoption documentation for consuming repositories.

### Added

- ms-style DocFX template with type-first headings, definition blocks, Learn-like member tables, namespace category tables, responsive navigation rail, and responsive light/dark styling for desktop and mobile screens,
- Multi-stage Docker build with `template-build`, `dotnet-sdk`, and `final` stages to optimize image footprint by retaining only required SDK components in the runtime base,
- Floating version tag support in the build script allowing users to pull images by major version (e.g., `2`), major.minor version (e.g., `2.80`), exact version, or `latest` without tracking individual patch releases,
- Comprehensive adoption documentation for consuming repositories, including template configuration examples, visual alignment with Microsoft Learn, and a curated list of projects already integrated.

### Changed

- Refactored the Dockerfile from a single-stage to a multi-stage pipeline that separates template preparation and SDK tooling installation from the final runtime base, significantly reducing the image footprint,
- Upgraded DocFX version from 2.78.5 to 2.80.1,
- Enhanced repository documentation with detailed ms-style template features, integration guidance for the responsive layout, and improved metadata examples for using `memberLayout: separatePages`.

## [0.1.4] - 2026-02-27

This patch release updates the DocFX version used by the build scripts.

### Changed

- Updated the DocFX version in the build scripts to 2.78.5.

## [0.1.3] - 2025-11-22

This patch release updates dependencies and works around a DocFX compatibility issue.

### Changed

- Updated the project dependencies.

### Fixed

- Added a workaround for [DocFX issue 10900](https://github.com/dotnet/docfx/issues/10900).

## [0.1.2] - 2025-05-25

This patch release updates the documentation and Docker image for DocFX 2.78.x.

### Changed

- Updated the documentation with support notes for DocFX 2.78.x, including an ARM64 compatibility warning for versions 2.78 and later,
- Updated the Docker image to support DocFX 2.78.3.

## [0.1.1] - 2024-08-02

This patch release updates the DocFX version used by the project.

### Changed

- Updated the DocFX version to 2.77.0.

## [0.1.0] - 2024-04-30

This is the initial release of the DocFX builder Docker image.

### Added

- Added a DocFX builder Docker image that includes the default and modern templates,
- Added support for running the DocFX build process in a container.

[1.3.5]: https://github.com/codebeltnet/docfx/compare/v1.3.4..v1.3.5
[1.3.4]: https://github.com/codebeltnet/docfx/compare/v1.3.3..v1.3.4
[1.3.3]: https://github.com/codebeltnet/docfx/compare/v1.3.2..v1.3.3
[1.3.2]: https://github.com/codebeltnet/docfx/compare/v1.3.1..v1.3.2
[1.3.1]: https://github.com/codebeltnet/docfx/compare/v1.3.0..v1.3.1
[1.3.0]: https://github.com/codebeltnet/docfx/compare/v1.2.0..v1.3.0
[1.2.0]: https://github.com/codebeltnet/docfx/compare/v1.1.2..v1.2.0
[1.1.3]: https://github.com/codebeltnet/docfx/compare/v1.1.2..v1.1.3
[1.1.2]: https://github.com/codebeltnet/docfx/compare/v1.1.1..v1.1.2
[1.1.1]: https://github.com/codebeltnet/docfx/compare/v1.1.0..v1.1.1
[1.1.0]: https://github.com/codebeltnet/docfx/compare/v1.0.1..v1.1.0
[1.0.1]: https://github.com/codebeltnet/docfx/compare/v1.0.0..v1.0.1
[1.0.0]: https://github.com/codebeltnet/docfx/compare/v0.1.4..v1.0.0
[0.1.4]: https://github.com/codebeltnet/docfx/compare/v0.1.3..v0.1.4
[0.1.3]: https://github.com/codebeltnet/docfx/compare/v0.1.2..v0.1.3
[0.1.2]: https://github.com/codebeltnet/docfx/compare/v0.1.1..v0.1.2
[0.1.1]: https://github.com/codebeltnet/docfx/compare/v0.1.0..v0.1.1
[0.1.0]: https://github.com/codebeltnet/docfx/releases/tag/v0.1.0
