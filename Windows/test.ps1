# Windows\test.ps1 : builds the Windows version and runs every test that does not play a whole song. About a minute.
# -Sound also compares every saved track of every song with the engine in Node. Some minutes more.
# -NoDevice leaves out the tests that need a sound output.
param([switch]$Sound, [switch]$NoDevice)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$logs = Join-Path ([IO.Path]::GetTempPath()) ('songsheet-tests-' + [Guid]::NewGuid())
$running = [ordered]@{}
$failed = $false

function Start-Test($name, $folder, $program, $words) {
    $process = Start-Process $program -ArgumentList $words -WorkingDirectory $folder -NoNewWindow -PassThru -RedirectStandardOutput "$logs\$name.txt" -RedirectStandardError "$logs\$name.err.txt"
    $null = $process.Handle # without this, Windows PowerShell forgets the exit code
    $running[$name] = $process
}
function Wait-Tests {
    foreach ($name in $running.Keys) {
        $running[$name].WaitForExit()
        if ($running[$name].ExitCode -eq 0) { Write-Output "ok      $name"; continue }
        Write-Output "FAILED  $name"
        Get-Content "$logs\$name.txt", "$logs\$name.err.txt" -Encoding UTF8 -Tail 40
        $script:failed = $true
    }
    $running.Clear()
}

$null = New-Item -ItemType Directory $logs
Push-Location $PSScriptRoot # global.json is here
try {
    dotnet build -c Release Songsheet.slnx
    if ($LASTEXITCODE -ne 0) { exit 1 }
    $tool = "$PSScriptRoot\noctave\bin\Release\net10.0\noctave.exe"
    $words = 'test -c Release --no-build --solution Songsheet.slnx'
    if ($NoDevice) { $words += ' --filter-not-trait Needs=Device' }
    Start-Test 'dotnet' $PSScriptRoot 'dotnet' $words
    foreach ($test in 'same', 'wild', 'words', 'tuning', 'time', 'play', 'instruments', 'mix', 'midi', 'sounds', 'pieces', 'pages', 'loop', 'guide') {
        Start-Test $test $root 'node' "Tests/js/$test.js"
    }
    foreach ($test in 'banks', 'mcp') { Start-Test $test $root 'node' "Tests/js/$test.js `"$tool`"" }
    Wait-Tests
    if ($Sound) {
        Start-Test 'sound' $root 'node' "Windows/Tests/compare.js `"$tool`""
        Wait-Tests
    }
}
finally {
    foreach ($process in $running.Values) { if (-not $process.HasExited) { $process.Kill() } }
    Pop-Location
    Remove-Item $logs -Recurse -Force -ErrorAction SilentlyContinue
}
if ($failed) { exit 1 }
