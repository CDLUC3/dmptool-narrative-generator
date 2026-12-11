# dmptool-narrative-generator

## Added
- Added the `includeCustomizations` display option. The custom sections and questions added to a template are now left out of the downloaded narrative (HTML, PDF, DOCX, TXT and CSV) unless it is `true`. JSON always returns the full DMP [#739]
- Added masking on emails, which are PII, for a user who is not logged in and is viewing the `json` format [#364]
- Added `GET /templates/:versionedTemplateId/narrative{.:ext}` to download a blank published Template as a PDF or DOCX for the Funder Requirements page (any other format returns a 406). No authentication is required, but only the current published version of a public (or default) Template can be downloaded. Requires `@dmptool/utils` v2.3.0 [#633]
- Added `loadTemplate` and `isTemplateDownloadable` to `dataAccess`
- Added `templateHtml.ts` to render a Template as HTML, following the layout of the old DMP Tool template export (owner and title, sections, then the question text, options, requirements, example/default answer and guidance for each question)
- Template downloads include the full question text (with "(required)" at the end of required questions), the answer options for option based questions, the requirements, example/default answer and guidance, and for Research Output questions the list of selected fields using the labels plan writers see
- Added logic to sanitize HTML
- Added `apt-get upgrade` to Dockerfiles so that we get latest updates for all package
- Added additional unit tests
- Added override for `argparse` dependency
- Added new `AUTH TOKEN`, `TOKEN_ISSUER`, `TOKEN_AUDIENCES` and `ACCESS_TOKEN_NAME` environment variables
- Added new `auth.ts` file to handle authentication and authorization for narrative generation
- Added `jwks-rsa` package and override for `axios` dependency
- Added `version` to `loadMaDMPFromDynamo` so that we can load the versioned plan to JSON. Fixed issue with the detected `ext` value for `app.get("/dmps/{*splat}/narrative{.:ext}"`. Also, fixed some security vulnerabilties for `brace-expansion`, `js-yaml` and `puppeteer` [#342]
- Added overrides for `axios`, `brace-expansion`, `form-data`, `js-yaml` and `qs`  
- Added override for `follow-redirects` dependency
- Added override for `axios` dependency
- Added override for `fast-xml-parser` and `flatted` dependencies
- Added override for `minimatch` dependency
- Added `@dmptool/utils` package
- Added new `dataAccess` file that works with the `@dmptool/utils` package
- Added a Dependabot config file
- Added this `CHANGELOG.md`, `CONTRIBUTING.md` and `CODE_OF_CONDUCT.md` files

## Updated
- Ran `npm audit fix` to fix security vulnerabilities in `cross-spawn` (critical, `7.1.2`), `ws` (high, `8.23.2`), `terser` (`5.51.4`) and `glob` (`13.0.7`), and in `minimatch` for `eslint` (`10.16.0`), `@eslint/config-array` (`0.23.7`) and `@typescript-eslint/*` (`8.75.0`) [#364]
- Moved the format detection (file extension or `Accept` header) in `server.ts` into a `determineAccept` helper, and the `LOG_LEVEL`/`ENV` parsing into a `loadEnvSettings` helper that both the DMP and Template routes use
- Fixed out of sync package-lock for html-sanitizer
- Updated eslint dependencies
- Updated `@dmptool/utils` to `v2.2.3`
- Fixed a bug with the token revocation check URL in `auth.ts`
- Updated `package-lock.json` with new version of `@dmptool/utils` [#388]
- Updated `@dmptool/utils` to `v2.2.2` to get bug fixes for customization and research output [#388]
- Updated `@dmptool/utils` to `v2.2.0` to get the conditional logic code [#510]
- Updated buildspec to run run audit, lint and tests
- Updated to Typescript 6 and ESM
- Updated `csv.ts` to display `researchOutputTable` answers in a more readable format
- Updated `html.ts` and `csv.ts` to work with new `commonStandardId` property
- Updated `@dmptool/types` to v4.0.0
- Updated override for `fast-xml-parser`
- Updated `@dmptool/types` and `@dmptool/utils` dependencies
- Updated `puppeteer` dependency
- Updated `html.ts`'s `answerToHTML` function to include additional comments in the download. Also, added additional comments text to `csv.ts` [#164]
- Updated the `html` rendering for `researchOutputTable` type answers by rendering all the descriptions above the table [#184]
- Updated `puppeteer` and `turbodocx/html-to-docx` dependencies
- Updated renovate config to rebase when behind the base branch
- Fixed an issue with a check to determine if the maDMP is missing or just outdated
- Updated `docx.ts` so that borders display around tables
- Updated `html.ts` to format layout for `researchOutputTable` question types
- Updated override for `minimatch` dependency and updated all dependencies
- Added `renovate` config
- Fixed issue with narrative generation by adding undefined checks to handlebars functions
- Upgraded dependencies
- Update the `server` file to use the new `dataAccess` file and to get its logger from `@dmptool/utils`
- Updated `server` file so that it will first try to get maDMP from Dynamo, will then try to build the maDMP from the MySQL record if none was found in Dynamo (and save it to Dynamo)
- Updated `html` and `csv` to work with RDA Common Standard `v1.2`
- Updated `dotenv`, `mysql2`, `@eslint/js`, `fast-check` and `puppeteer` dependencies
- Updated the `glob` and `js-yaml` dependencies

## Fixed
- Fixed the display options (`includeCoverPage`, `includeSectionHeadings`, etc.) always being `true`, which meant the download page checkboxes were ignored. They now default to `false` when not specified [#739]
- Fixed the large page margins in DOCX downloads of Templates. The default margins were in pixels (`96`/`76`) but the DOCX renderer treats margins as millimeters, so they became ~3.8"/3". Margins are now millimeters everywhere: the defaults are `25.4` (left/right) and `20` (top/bottom), and the HTML/PDF `@page` CSS uses `mm`, so plan PDFs now get the margins chosen on the download page [#633]
- Removed an `it.only` in `server.spec.ts` that was skipping 20 of the `server` tests
- Added override for `js-yaml` (`^4.1.1`) under `@istanbuljs/load-nyc-config` to remove the vulnerable `argparse@1`/`sprintf-js` dependency chain from `jest`/`ts-jest`. High vulnerability in `handlebars` was addressed by updating to `v4.7.10` via `npm audit fix` [#470]
- Fixed `hasPermissionToDownloadNarrative` to allow users to download their own plan even if its not yet published

## Deleted
- Removed the `JWT_SECRET` environment variable
- Removed old override for `follow-redirects`
- Removed override for `axios`
- Removed overrides for `picomatch`, `brace-expansion`, `flatted`, `lodash` and `path-to-regexp`
- Removed override for `minimatch` dependency
- Removed old dependabot config (we now use renovate)
- Removed the old `logger`, `mysql` and `dynamo` files
- Removed the `@types/eslint__js` dependency as `@eslint/js` includes its own types now
