$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot

$pgBin = if ($env:HELPDESK_PG_BIN) { $env:HELPDESK_PG_BIN } else { 'C:\Program Files\PostgreSQL\18\bin' }
$localDir = Join-Path $PSScriptRoot '.local-helpdesk'
$dataDir = Join-Path $localDir 'postgres'
$passwordFile = Join-Path $localDir 'pgadmin-password.txt'
$logFile = Join-Path $localDir 'postgres.log'
$dbPort = 55433
$dbName = 'helpdesk'
$dbUser = 'helpdesk'

function Invoke-Checked {
    param([string]$Program, [string[]]$Arguments)
    & $Program @Arguments
    if ($LASTEXITCODE -ne 0) { throw "$Program exited with code $LASTEXITCODE." }
}

function New-Secret {
    $secret = & node -p "require('node:crypto').randomBytes(24).toString('hex')"
    if ($LASTEXITCODE -ne 0) { throw 'Could not generate demo credentials.' }
    return $secret
}

Get-Command node, npm.cmd -ErrorAction Stop | Out-Null
if (-not (Test-Path (Join-Path $pgBin 'initdb.exe'))) {
    throw 'Install PostgreSQL 18 or set HELPDESK_PG_BIN to its bin folder.'
}
if ((Test-Path .env) -and -not (Test-Path -LiteralPath $passwordFile)) {
    throw 'This folder already has a custom .env. Follow the manual setup in the deployment guide.'
}
if (-not (Test-Path -LiteralPath $localDir)) {
    New-Item -ItemType Directory -Path $localDir | Out-Null
}
if (-not (Test-Path -LiteralPath $passwordFile)) {
    Set-Content -LiteralPath $passwordFile -Value (New-Secret) -Encoding Ascii
}
$pgPassword = (Get-Content -LiteralPath $passwordFile -Raw).Trim()
if (-not (Test-Path (Join-Path $dataDir 'PG_VERSION'))) {
    Invoke-Checked "$pgBin\initdb.exe" @('-D', $dataDir, '-U', 'postgres', '-A', 'scram-sha-256', "--pwfile=$passwordFile", '-E', 'UTF8', '--locale=C')
}
& "$pgBin\pg_ctl.exe" status -D $dataDir *> $null
if ($LASTEXITCODE -ne 0) {
    Invoke-Checked "$pgBin\pg_ctl.exe" @('start', '-D', $dataDir, '-l', $logFile, '-o', "-h 127.0.0.1 -p $dbPort", '-w')
}

if (-not (Test-Path .env)) {
    $dbPassword = New-Secret
    $jwtSecret = New-Secret
    $adminPassword = New-Secret
    $demoPassword = New-Secret
    Set-Content -LiteralPath .env -Encoding Ascii -Value @(
        "DATABASE_URL=postgresql://${dbUser}:${dbPassword}@127.0.0.1:$dbPort/${dbName}?schema=public"
        'HOST=127.0.0.1'
        'PORT=3000'
        "JWT_SECRET=$jwtSecret"
        "ADMIN_PASSWORD=$adminPassword"
        "DEMO_PASSWORD=$demoPassword"
    )
}
$dbLine = Get-Content -LiteralPath .env | Where-Object { $_ -like 'DATABASE_URL=*' }
$dbPattern = '^DATABASE_URL=postgresql://helpdesk:([a-f0-9]{48})@127\.0\.0\.1:55433/helpdesk\?schema=public$'
if ($dbLine -notmatch $dbPattern) { throw 'The database connection was customized. Follow the manual setup in the deployment guide.' }
$dbPassword = $Matches[1]

$previousPassword = $env:PGPASSWORD
try {
    $env:PGPASSWORD = $pgPassword
    $connection = @('-h', '127.0.0.1', '-p', "$dbPort", '-U', 'postgres', '-d', 'postgres', '-w', '-X', '-v', 'ON_ERROR_STOP=1')
    $createRole = @"
DO `$body`$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'helpdesk') THEN
        CREATE ROLE helpdesk LOGIN PASSWORD '$dbPassword';
    END IF;
END
`$body`$;
"@
    $createRole | & "$pgBin\psql.exe" @connection
    if ($LASTEXITCODE -ne 0) { throw 'Could not prepare the application database role.' }
    $hasDatabase = & "$pgBin\psql.exe" @connection -Atc "SELECT 1 FROM pg_database WHERE datname = 'helpdesk'"
    if ($LASTEXITCODE -ne 0) { throw 'Could not check for the application database.' }
    if ($hasDatabase -ne '1') {
        Invoke-Checked "$pgBin\createdb.exe" @('-h', '127.0.0.1', '-p', "$dbPort", '-U', 'postgres', '-w', '-O', $dbUser, $dbName)
    }
} finally {
    $env:PGPASSWORD = $previousPassword
}

if (-not (Test-Path .\node_modules\.bin\prisma.cmd)) {
    Invoke-Checked 'npm.cmd' @('ci')
}
Invoke-Checked 'npm.cmd' @('run', 'db:generate')
Invoke-Checked 'npm.cmd' @('run', 'db:deploy')
Invoke-Checked 'npm.cmd' @('run', 'db:seed')
Write-Host 'Prepared. Site passwords are in .env. The pgAdmin password is in .local-helpdesk\pgadmin-password.txt.'
