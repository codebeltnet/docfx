#requires -Version 7.0
[CmdletBinding()]
param(
    [Parameter(Mandatory)][string] $Image,
    [string] $Builder = 'codebeltnet/docfx:2',
    [string] $OutputRoot = '.bot/docfx',
    [string[]] $Include = @(),
    [hashtable] $Properties = @{},
    [string] $Platform = 'linux/amd64,linux/arm64',
    [switch] $Pull
)

$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $false
. "$PSScriptRoot/../framework-views/FrameworkViewConventions.ps1"

function Invoke-Checked {
    $command, $arguments = $args
    & $command @arguments
    if ($LASTEXITCODE) { throw "$command failed with exit code $LASTEXITCODE." }
}

$root = (Get-Location).ProviderPath
if ((Invoke-Checked git rev-parse --show-prefix) -or !(Test-Path -LiteralPath '.docfx/docfx.json')) {
    throw 'Run from the consumer repository root containing .docfx/docfx.json.'
}
$output = [IO.Path]::GetFullPath($OutputRoot, $root)
Assert-SafeOutputPath $output
if ((Test-PathWithin $output $root) -or (Test-PathWithin "$root/.docfx" $output)) {
    throw 'Use a dedicated output directory outside .docfx.'
}
$work = Join-Path ([IO.Path]::GetTempPath()) "docfx-input-$([guid]::NewGuid().ToString('N'))"
New-Item -ItemType Directory -Path $work | Out-Null
if (-not $IsWindows) {
    # The staged tree can contain explicitly included secrets (e.g. a signing
    # key); keep it owner-only where the shared temp directory is listable.
    [IO.DirectoryInfo]::new($work).UnixFileMode = ([IO.UnixFileMode]::UserRead -bor [IO.UnixFileMode]::UserWrite -bor [IO.UnixFileMode]::UserExecute)
}
try {
    # Keep HEAD, tags and history without copying host Git config, hooks or linked worktree paths.
    Invoke-Checked git clone --quiet --no-checkout --no-hardlinks -- . $work
    Invoke-Checked git -C $work read-tree HEAD
    $remote = git config --get remote.origin.url
    if ($LASTEXITCODE -eq 1) {
        Invoke-Checked git -C $work remote remove origin
    } elseif ($LASTEXITCODE) { throw 'Cannot read the Git origin.' }
    else {
        Invoke-Checked git -C $work remote set-url origin ($remote -replace '^(https?://)[^/]*@', '$1')
    }

    $files = @(Invoke-Checked git -c core.quotePath=false ls-files --cached --others --exclude-standard |
        Where-Object { $_ -notmatch '\.snk$' })
    foreach ($path in $Include) {
        $full = [IO.Path]::GetFullPath($path, $root)
        if (!(Test-PathWithin $root $full) -or $full -eq $root -or (Test-PathWithin "$root/.git" $full)) {
            throw "Invalid additional input: $path"
        }
        Assert-SafeOutputPath (Split-Path -Parent $full)
        if ((Get-Item -LiteralPath $full -Force).LinkType) { throw "Linked input: $path" }
        $files += @(Get-ChildItem -LiteralPath $full -Recurse -Force -File | ForEach-Object {
            [IO.Path]::GetRelativePath($root, $_.FullName).Replace('\', '/')
        })
    }
    $directories = [Collections.Generic.HashSet[string]]::new([StringComparer]::Ordinal)
    foreach ($path in $files) {
        if ($path -match '(^|/)(bin|obj|\.git)(/|$)' -or (Test-PathWithin $output "$root/$path")) { continue }
        if ($path.StartsWith('"')) { throw "Unsupported quoted Git path: $path" }
        $source = [IO.FileInfo]::new([IO.Path]::Combine($root, $path))
        if (!$source.Exists) { continue } # Deleted in the working tree.
        if ($source.LinkTarget) { throw "Linked input: $path" }
        for ($dir = $source.Directory; $dir.FullName -ne $root -and $directories.Add($dir.FullName); $dir = $dir.Parent) {
            if ($dir.LinkTarget) { throw "Linked input directory: $dir" }
        }
        $destination = [IO.Path]::Combine($work, $path)
        $null = [IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($destination))
        $source.CopyTo($destination, $true) | Out-Null
    }
    if ($Properties.Count) {
        $config = Get-Content -LiteralPath "$work/.docfx/docfx.json" -Raw | ConvertFrom-Json -AsHashtable
        foreach ($group in $config.metadata) {
            $group.properties ??= @{}
            foreach ($key in $Properties.Keys) { $group.properties[$key] = $Properties[$key] }
        }
        $config | ConvertTo-Json -Depth 100 | Set-Content -LiteralPath "$work/.docfx/docfx.json"
    }
    if ($Pull) { Invoke-Checked docker pull --quiet $Builder }
    $null = [IO.Directory]::CreateDirectory($output)
    Invoke-Checked docker run --rm --mount "type=bind,source=$work,target=/inputs,readonly" --mount "type=bind,source=$output,target=/out" `
        -w /workspace $Builder sh -ec 'cp -R /inputs/. . && exec pwsh -NoProfile -File /opt/docfx/framework-views/Build-DocfxFrameworkViews.ps1 -OutputRoot /out'
    Invoke-Checked docker buildx build --platform $Platform --load -t $Image -f "$output/framework-views.Dockerfile" $output
} finally {
    Remove-Item -LiteralPath $work -Recurse -Force
}
