param(
  [ValidateSet('sonar', 'trivy', 'twistlock', 'all')]
  [string]$Scanner = 'all'
)

$ErrorActionPreference = 'Stop'

if ($Scanner -in @('sonar', 'all') -and $env:SONAR_TOKEN -and $env:SONAR_HOST_URL) {
  Write-Host 'Running SonarQube scan'
  npx --yes sonar-scanner -Dsonar.host.url=$env:SONAR_HOST_URL -Dsonar.token=$env:SONAR_TOKEN -Dsonar.projectKey=$env:SONAR_PROJECT_KEY
}
elseif ($Scanner -in @('sonar', 'all')) {
  Write-Warning 'Sonar scan skipped: SONAR_TOKEN or SONAR_HOST_URL is not configured.'
}

if ($Scanner -in @('trivy', 'all')) {
  Write-Host 'Running Trivy filesystem scan'
  docker run --rm `
    -v "${PWD}:/work" `
    -w /work `
    aquasec/trivy:0.62.1 fs --scanners vuln,secret,misconfig --severity HIGH,CRITICAL --exit-code 1 .
}

if ($Scanner -in @('twistlock', 'all') -and $env:PRISMA_TWISTLOCK_URL -and $env:PRISMA_TWISTLOCK_USER -and $env:PRISMA_TWISTLOCK_PASSWORD) {
  Write-Host 'Running Prisma Cloud Compute (Twistlock) image scan'
  docker run --rm `
    -v /var/run/docker.sock:/var/run/docker.sock `
    -e PRISMA_TWISTLOCK_URL=$env:PRISMA_TWISTLOCK_URL `
    -e PRISMA_TWISTLOCK_USER=$env:PRISMA_TWISTLOCK_USER `
    -e PRISMA_TWISTLOCK_PASSWORD=$env:PRISMA_TWISTLOCK_PASSWORD `
    ghcr.io/paloaltonetworks/pc-scan:latest `
    scan --image $env:IMAGE_TO_SCAN
}
elseif ($Scanner -in @('twistlock', 'all')) {
  Write-Warning 'Prisma/Twistlock scan skipped: PRISMA_TWISTLOCK_URL, PRISMA_TWISTLOCK_USER, or PRISMA_TWISTLOCK_PASSWORD is not configured.'
}
