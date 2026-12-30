# Security policy

Report suspected vulnerabilities privately through GitHub's **Report a vulnerability** feature for this repository. Do not include credentials or private repository data in a public issue.

The action sends a read-only authenticated request to the GitHub API. It does not execute pull request code, write comments, or change repository state. Workflows should grant only `pull-requests: read` unless the host repository needs other permissions for its own steps.
