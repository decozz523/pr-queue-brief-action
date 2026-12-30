"use strict";

const DAY_MS = 24 * 60 * 60 * 1000;

function readInput(name, fallback) {
  const key = `INPUT_${name.toUpperCase().replace(/-/g, "_")}`;
  const value = process.env[key];
  return value == null || value.trim() === "" ? fallback : value.trim();
}

function boundedInteger(value, name, min, max) {
  if (!/^\d+$/.test(value)) {
    throw new Error(`Input '${name}' must be an integer from ${min} to ${max}.`);
  }
  const parsed = Number(value);
  if (parsed < min || parsed > max) {
    throw new Error(`Input '${name}' must be an integer from ${min} to ${max}.`);
  }
  return parsed;
}

function cell(value) {
  return String(value ?? "")
    .replace(/[\r\n]+/g, " ")
    .replace(/\|/g, "\\|")
    .trim();
}

function markdownText(value) {
  return cell(value).replace(/([\\`*_{}\[\]()#+.!>])/g, "\\$1");
}

function daysSince(dateText, now) {
  const timestamp = Date.parse(dateText);
  if (!Number.isFinite(timestamp)) return null;
  return Math.max(0, Math.floor((now - timestamp) / DAY_MS));
}

function compactNames(users, teams) {
  const names = [
    ...(Array.isArray(users) ? users.map((user) => `@${user.login}`) : []),
    ...(Array.isArray(teams) ? teams.map((team) => `@${team.slug}`) : []),
  ];
  if (names.length === 0) return "—";
  const shown = names.slice(0, 4).map(markdownText);
  if (names.length > shown.length) shown.push(`+${names.length - shown.length}`);
  return shown.join(", ");
}

function getLinkHasNext(linkHeader) {
  return /<[^>]+>;\s*rel="next"/.test(linkHeader || "");
}

function renderReport(pulls, options) {
  const now = Date.now();
  const rows = pulls.map((pull) => {
    const updatedDays = daysSince(pull.updated_at, now);
    const createdDays = daysSince(pull.created_at, now);
    const flags = [];
    if (pull.draft) flags.push("draft");
    if (updatedDays != null && updatedDays >= options.staleDays) flags.push("stale");
    if (flags.length === 0) flags.push("open");

    const labelNames = Array.isArray(pull.labels)
      ? pull.labels.slice(0, 5).map((label) => markdownText(label.name))
      : [];
    if (Array.isArray(pull.labels) && pull.labels.length > labelNames.length) {
      labelNames.push(`+${pull.labels.length - labelNames.length}`);
    }

    return {
      number: pull.number,
      url: pull.html_url,
      title: markdownText(pull.title),
      author: markdownText(pull.user?.login || "unknown"),
      flags: flags.join(", "),
      created: createdDays == null ? "?" : `${createdDays}d`,
      updated: updatedDays == null ? "?" : `${updatedDays}d`,
      reviewers: compactNames(pull.requested_reviewers, pull.requested_teams),
      labels: labelNames.length ? labelNames.join(", ") : "—",
    };
  });

  const drafts = pulls.filter((pull) => pull.draft).length;
  const stale = pulls.filter((pull) => {
    const age = daysSince(pull.updated_at, now);
    return age != null && age >= options.staleDays;
  }).length;

  const lines = [
    "## Pull request queue",
    "",
    `Open pull requests shown: **${pulls.length}** · drafts: **${drafts}** · stale (no update for ${options.staleDays}+ days): **${stale}**.`,
    "",
  ];

  if (options.truncated) {
    lines.push(`Showing the first ${options.maxItems} results, ordered from least recently updated. Increase \`max-items\` only if you need more of the queue.`, "");
  }

  if (rows.length === 0) {
    lines.push("No open pull requests.");
    return lines.join("\n");
  }

  lines.push(
    "| PR | Author | State | Open | Updated | Review requests | Labels |",
    "| --- | --- | --- | ---: | ---: | --- | --- |",
  );

  for (const row of rows) {
    lines.push(
      `| [#${row.number}: ${row.title}](${row.url}) | ${row.author} | ${row.flags} | ${row.created} | ${row.updated} | ${row.reviewers} | ${row.labels} |`,
    );
  }

  lines.push(
    "",
    "This report only reflects fields returned by GitHub's open pull request list. It does not infer approval, CI health, mergeability, or whether a pull request is ready to merge.",
  );
  return lines.join("\n");
}

async function main() {
  const repository = process.env.GITHUB_REPOSITORY;
  const token = readInput("github-token", process.env.GITHUB_TOKEN || "");
  if (!repository || !repository.includes("/")) {
    throw new Error("GITHUB_REPOSITORY is missing or invalid.");
  }
  if (!token) throw new Error("Input 'github-token' is required.");

  const [owner, repo] = repository.split("/", 2);
  const staleDays = boundedInteger(readInput("stale-days", "14"), "stale-days", 1, 3650);
  const maxItems = boundedInteger(readInput("max-items", "100"), "max-items", 1, 100);
  const apiBase = (process.env.GITHUB_API_URL || "https://api.github.com").replace(/\/+$/, "");
  const url = new URL(`${apiBase}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pulls`);
  url.searchParams.set("state", "open");
  url.searchParams.set("per_page", String(maxItems));
  url.searchParams.set("sort", "updated");
  url.searchParams.set("direction", "asc");

  const response = await fetch(url, {
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "pr-queue-brief-action",
    },
  });
  if (!response.ok) {
    throw new Error(`GitHub API request failed with HTTP ${response.status} ${response.statusText}. Check repository access and pull-requests: read permission.`);
  }

  const pulls = await response.json();
  if (!Array.isArray(pulls)) throw new Error("GitHub API returned an unexpected response.");
  const report = renderReport(pulls, {
    staleDays,
    maxItems,
    truncated: getLinkHasNext(response.headers.get("link")),
  });

  const summaryPath = process.env.GITHUB_STEP_SUMMARY;
  if (summaryPath) {
    const fs = require("node:fs/promises");
    await fs.appendFile(summaryPath, `${report}\n`, "utf8");
  } else {
    process.stdout.write(`${report}\n`);
  }
}

main().catch((error) => {
  process.stderr.write(`PR Queue Brief: ${error.message}\n`);
  process.exitCode = 1;
});
