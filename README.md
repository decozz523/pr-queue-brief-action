# PR Queue Brief

A small GitHub Action that writes a read-only snapshot of a repository's open pull requests to the GitHub Actions job summary. It helps maintainers see drafts, long-quiet PRs, requested reviewers, and labels in one place.

The action does not post comments, add labels, close pull requests, or infer whether a change is safe to merge. It uses the GitHub pull request list API and makes one request per run.

## Use it

Add a workflow such as `.github/workflows/pr-queue.yml` to the repository you maintain:

```yaml
name: Pull request queue

on:
  workflow_dispatch:
  schedule:
    - cron: "15 9 * * 1-5"

permissions:
  pull-requests: read

jobs:
  brief:
    runs-on: ubuntu-latest
    steps:
      - name: Summarize the queue
        uses: decozz523/pr-queue-brief-action@main
        with:
          github-token: ${{ github.token }}
          stale-days: "14"
```

For supply-chain-sensitive workflows, pin the action to a full commit SHA.

## Inputs

| Input | Required | Default | Description |
| --- | --- | --- | --- |
| `github-token` | yes | — | Token with `pull-requests: read` permission for the current repository. |
| `stale-days` | no | `14` | Flag a PR as stale when GitHub's `updated_at` timestamp is at least this many days old. Range: 1–3650. |
| `max-items` | no | `100` | Number of open PRs to show, oldest-updated first. Range: 1–100. |

## What the report means

- **draft** comes from GitHub's draft flag.
- **stale** means the PR's `updated_at` timestamp is older than the configured threshold. It is a prompt for a human to look, not a judgment that the work is abandoned.
- **Review requests** lists reviewers and teams currently requested by GitHub. An empty value does not mean a PR has not already been reviewed.
- The action does not check review approvals, CI status, merge conflicts, or mergeability.

The token is sent only to the GitHub API. It is not printed or written to the report. The action needs no repository checkout and does not modify repository state.

## Development

Requires Node.js 20 or later. The entry point is `index.js`; it has no third-party runtime dependencies. To check syntax locally, run `node --check index.js`.

## Contributing

Bug reports and focused improvements are welcome. Please include a minimal reproduction and keep the action read-only unless a future change has a clear maintainer need and an explicit permission design.

See [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md).

## License

MIT. See [LICENSE](LICENSE).
