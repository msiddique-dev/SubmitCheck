param([string]$OutputDirectory = (Join-Path $PSScriptRoot 'generated'))

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression
New-Item -ItemType Directory -Path $OutputDirectory -Force | Out-Null
$timestamp = [DateTimeOffset]::Parse('2024-01-01T00:00:00Z')

function Write-ZipEntries([System.IO.Stream]$Stream, [System.Collections.IDictionary]$Entries) {
    $archive = [System.IO.Compression.ZipArchive]::new($Stream, [System.IO.Compression.ZipArchiveMode]::Create, $true)
    try {
        foreach ($name in $Entries.Keys) {
            $entry = $archive.CreateEntry($name, [System.IO.Compression.CompressionLevel]::Optimal)
            $entry.LastWriteTime = $timestamp
            $bytes = $Entries[$name]
            if ($null -eq $bytes) { continue }
            if ($bytes -is [string]) { $bytes = [System.Text.Encoding]::UTF8.GetBytes($bytes) }
            $contents = $entry.Open()
            try { $contents.Write($bytes, 0, $bytes.Length) } finally { $contents.Dispose() }
        }
    } finally { $archive.Dispose() }
}

function New-DemoZip([string]$Name, [System.Collections.IDictionary]$Entries) {
    $path = Join-Path $OutputDirectory $Name
    if (Test-Path -LiteralPath $path) { Write-Output "Kept existing $path"; return }
    $file = [System.IO.File]::Open($path, [System.IO.FileMode]::CreateNew)
    try { Write-ZipEntries $file $Entries } finally { $file.Dispose() }
    Write-Output "Created $path"
}

$instructions = 'Fictional demo assignment - Data Structures - Student Sample 0000'
$report = 'Fictional report for the sample data structures exercise.'
$nested = [System.IO.MemoryStream]::new()
try {
    Write-ZipEntries $nested ([ordered]@{ 'reference.txt' = 'Fictional course reference.' })
    $nestedZip = $nested.ToArray()
} finally { $nested.Dispose() }

New-DemoZip 'complete-submission.zip' ([ordered]@{
    'README.md' = $instructions
    'src/' = $null
    'src/heap.cpp' = '// Fictional heap exercise'
    'src/queue.cpp' = '// Fictional queue exercise'
    'src/tests.cpp' = '// Fictional exercise tests'
    'docs/report.md' = $report
})
New-DemoZip 'missing-report.zip' ([ordered]@{
    'README.md' = $instructions
    'src/heap.cpp' = '// Fictional heap exercise'
})
New-DemoZip 'duplicate-files.zip' ([ordered]@{
    'README.md' = $instructions
    'docs/report.md' = $report
    'drafts/report-copy.md' = $report
})
New-DemoZip 'empty-files.zip' ([ordered]@{
    'README.md' = $instructions
    'src/notes.txt' = ''
    'docs/report.md' = $report
})
New-DemoZip 'nested-folders.zip' ([ordered]@{
    'README.md' = $instructions
    'src/project/components/heap.cpp' = '// Fictional heap exercise'
    'src/project/tests/heap.test.cpp' = '// Fictional heap test'
    'docs/report.md' = $report
    'resources/reference.zip' = $nestedZip
})
