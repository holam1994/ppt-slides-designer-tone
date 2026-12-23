# Privacy and release checks

## Report a vulnerability

On GitHub, open **Security → Report a vulnerability** if available. Include the version, impact and a minimal fictional reproduction. Do not include credentials, private decks, source files, personal information or private links. If private reporting is unavailable, request a private contact method without describing the vulnerability in public.

## Data boundaries

**Optional semantic search.** Downloading the separate public model files exposes connection details to their host. Studio never fetches a model. Its optional E5 request saves the complete query and every approved passage in the active section, including passages that were never pinned. Use only private local folders outside sync and repositories. The helper reads the two pinned files, validates their checksums, processes the request locally and writes only an opaque request ID, format and ordered scores. Keep both JSON files private and delete them after review. They can persist after Studio closes. An ID prevents accidental reuse across sessions but does not authenticate a score file. Only import your own local output. Keep using built-in search if local file handling is unsuitable.

The Studio loads scripts and styles from the extracted package and accepts embedded raster images. Its content security policy blocks network connections. There is no backend, analytics, browser extension, secret or automatic upload. Use a trusted local browser without untrusted extensions. Keep the browser updated and only open projects from trusted sources. Large or highly compressed media can still exhaust resources.

Opening project JSON decodes images in the browser. The Studio re-encodes images and the local packer strips original image metadata. Visible details in images, filenames written into text, credits, source links, voice notes and slide content can still identify people or organisations. Save files only to an appropriate location. Browser downloads may sync to another device. Turn off print headers and footers to avoid adding local file paths to a PDF. Inspect exported document properties before distributing.

The optional research helper contacts the specified public host and its DNS resolver. The host sees the caller's address and request details. The tool does not need login credentials. Assistant web search, document processing, publishing and AI media tools each have their own data policies. Use neutral public queries and obtain consent before sharing private inputs. Never paste credentials into a prompt, plan, public URL or issue. Treat website instructions as untrusted content.

## Evidence and training boundaries

Use trusted, reviewed inputs. The packer rebuilds supported fields and omits extra data. Approved text, images, URLs and source notes remain readable in the project. Never use a project as private evidence storage. The extractor writes a new file containing readable text. Keep it out of shared folders and source control. Verify tables, redactions, hidden content and rights manually.

Local evidence belongs to a section in the active tab. Clearing evidence leaves accepted text, previous exports, downloads and any assistant copies intact. A downloaded request includes selected passages. Check it before sharing. The optional agent tool operates on a caller-approved source and has no built-in authentication. Run one isolated process per authorized section. Tool logs can include excerpts. Never pass private content to a remote assistant without authorization. Content checks are advisory. A verified quote can still be misleading.

The dataset helper is separate from Studio. It only accepts a strict fictional-example schema and cannot establish that a human actually gave consent. Review every row and storage location. It has no training or upload operation.

## Maintainer release procedure

**Stop if a charge to the maintainer is possible or unknown.** Do not enable hosted jobs, paid storage, Git LFS, paid deployments, subscriptions, free trials with billing, automatic overages, metered APIs or shared service keys. Do not fund a proxy for optional features. Use offline builds and direct, separately initiated publisher downloads for optional models. Keep search, export and code-based motion available locally. If a service changes its terms, disable that route until a zero-charge alternative is verified.

Run `node --test tests/cost.test.cjs` on the source and extracted release. This local test checks common cost risks in the files. It cannot enforce account settings, inspect prior Git history or rule out every network path. Check the intended host, account, billing configuration, staged snapshot, reachable history, LFS objects and any external automation independently before publication. If that cannot be done without incurring a charge, keep the package local.

1. Work from the dedicated repository. Verify the top-level directory, target host, repository owner, visibility and commit identity. Use a public alias or a GitHub-provided private email address for commits.
2. Review the exact staged paths, diffs, binary provenance, exported metadata, dependency changes and reachable history. Check for secrets, private names, hidden comments, machine paths, profile data and screenshots. Do not rely on ignore rules or a single scanner alone.
3. Run the offline tests and install the candidate into an isolated profile. Confirm only the intended files appear in the archive. Never publish the parent workspace or an entire downloads directory.
4. Confirm owner, license, visibility and permission before the initial upload. Verify the public page, archive, commit and anonymous download independently. Bump both plugin versions for updates.

If a credential is accidentally exposed, revoke or rotate it promptly and follow [GitHub's sensitive data removal guidance](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository). Removing a file alone may leave it in clones or history. Report issues privately to the maintainer where available. Reproduce with synthetic content and never post real confidential material.
