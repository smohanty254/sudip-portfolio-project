param(
  [switch]$DryRun
)

$ErrorActionPreference = 'Stop'

Write-Host 'Applying lint-backed SAST-safe fixes'
npx oxlint --fix

if (-not $DryRun) {
  Write-Host 'Running Semgrep autofix for the default JavaScript/TypeScript rules'
  docker run --rm -v "${PWD}:/src" -w /src returntocorp/semgrep:latest semgrep --config p/javascript --config p/security-audit --autofix --error --metrics=off /src
}

git --no-pager diff --stat
git --no-pager diff --name-only
