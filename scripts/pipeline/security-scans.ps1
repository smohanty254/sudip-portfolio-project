param(
  [ValidateSet('sonar', 'synopsys', 'twistlock', 'all')]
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

if ($Scanner -in @('synopsys', 'all') -and $env:SYNOPSYS_BLACK_DUCK_URL -and $env:SYNOPSYS_BLACK_DUCK_TOKEN) {
  Write-Host 'Running Synopsys Black Duck Detect'
  docker run --rm --network none `
    -e BLACKDUCK_URL=$env:SYNOPSYS_BLACK_DUCK_URL `
    -e BLACKDUCK_API_TOKEN=$env:SYNOPSYS_BLACK_DUCK_TOKEN `
    -e DETECT_PROJECT_NAME=$env:BLACK_DUCK_PROJECT_NAME `
    -v "${PWD}:/source" `
    sig-repo.synopsys.com/synopsys-detect:latest `
    --detect.project.name=$env:BLACK_DUCK_PROJECT_NAME `
    --detect.source.path=/source
}
elseif ($Scanner -in @('synopsys', 'all')) {
  Write-Warning 'Synopsys scan skipped: SYNOPSYS_BLACK_DUCK_URL or SYNOPSYS_BLACK_DUCK_TOKEN is not configured.'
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
