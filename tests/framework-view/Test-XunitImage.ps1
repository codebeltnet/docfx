#requires -Version 7.3
[CmdletBinding()]
param(
    [Parameter(Mandatory)][string] $Builder,
    [Parameter(Mandatory)][string] $XunitRoot
)

$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
$image = "xunit-test:$([guid]::NewGuid().ToString('N'))"
$builderId = docker image inspect --format '{{.Id}}' $Builder
$work = [IO.Directory]::CreateTempSubdirectory('xunit-acceptance-').FullName
$container = $null
try {
    $container = docker create $builderId
    docker cp "${container}:/opt/docfx" $work
    git clone --quiet --no-hardlinks -- $XunitRoot "$work/consumer"
    Push-Location "$work/consumer"
    try {
        git remote set-url origin https://github.com/codebeltnet/xunit.git
        $head = git rev-parse HEAD
        $branch = git branch --show-current
        $tags = git tag
        $version = minver -t v -v w
        if (git status --porcelain) { throw 'Expected a clean checkout.' }
        $options = @{ Image = $image; Builder = $builderId; Platform = (docker image inspect --format '{{.Os}}/{{.Architecture}}' $builderId) }
        $build = "$work/docfx/tools/Build-FrameworkViewImage.ps1"
        $api = 'Codebelt.Extensions.Xunit.Hosting.AspNetCore'
        # Force the real generator to fail before restoring the clean checkout.
        $tempName = if ($IsWindows) { 'TMP' } else { 'TMPDIR' }
        $oldTemp = [Environment]::GetEnvironmentVariable($tempName)
        try {
            [Environment]::SetEnvironmentVariable($tempName, $work)
            Set-Content .docfx/docfx.json '{}'
            try {
                & $build @options
                throw 'Expected the invalid configuration to fail.'
            } catch {
                if ($_.Exception.Message -notlike 'docker failed with exit code *') { throw }
            }
            if (Get-ChildItem $work -Filter 'docfx-input-*') { throw 'Failed build left staged files.' }
        } finally {
            [Environment]::SetEnvironmentVariable($tempName, $oldTemp)
            git restore .docfx/docfx.json
        }
        foreach ($signed in $false, $true) {
            if ($signed) {
                $key = [Security.Cryptography.RSACryptoServiceProvider]::new(2048)
                try { [IO.File]::WriteAllBytes("$PWD/xunit.snk", $key.ExportCspBlob($true)) }
                finally { $key.Dispose() }
                New-Item -ItemType Directory -Force bin, obj, .docfx/run-actions | Out-Null
                Set-Content bin/host, obj/host, implicit.snk 'excluded'
                Set-Content .docfx/run-actions/probe.txt 'explicit'
                Add-Content .git/info/exclude '/.docfx/run-actions/'
                # Compile once during restore. DocFX normally evaluates projects in design-time mode.
                $probe = @"
  <Target Name="VerifyInputs" AfterTargets="Restore" Condition="'`$(MSBuildProjectName)' == 'Codebelt.Extensions.Xunit'">
    <Error Condition="Exists('../../bin/host') Or Exists('../../obj/host') Or Exists('../../implicit.snk')" Text="Leaked host files" />
    <Error Condition="'`$(SignAssembly)' != 'true' Or '`$(SkipSignAssembly)' != 'false'" Text="Lost properties" />
    <Exec Command="dotnet build --no-restore -f net11.0 -p:SignAssembly=true -p:SkipSignAssembly=false" />
  </Target>
  <Target Name="VerifyVersion" AfterTargets="Build" Condition="'`$(MSBuildProjectName)' == 'Codebelt.Extensions.Xunit'">
    <Error Condition="'`$(MinVerVersion)' != '$version'" Text="Unexpected version `$(MinVerVersion)" />
    <GetAssemblyIdentity AssemblyFiles="`$(TargetPath)">
      <Output TaskParameter="Assemblies" ItemName="BuiltAssembly" />
    </GetAssemblyIdentity>
    <Error Condition="'%(BuiltAssembly.PublicKeyToken)' == '' Or '%(BuiltAssembly.PublicKeyToken)' == 'null'" Text="Unsigned assembly" />
  </Target>
</Project>
"@
                (Get-Content Directory.Build.targets -Raw).Replace('</Project>', $probe) | Set-Content Directory.Build.targets
                Add-Content .docfx/index.md 'Local acceptance edit'
                $options.Include = @('.docfx/run-actions', 'xunit.snk')
            }
            $options.Properties = @{ SignAssembly = "$signed"; SkipSignAssembly = "$(!$signed)" }
            $timer = [Diagnostics.Stopwatch]::StartNew()
            & $build @options
            Write-Host "Signed=$signed completed in $($timer.Elapsed.TotalSeconds) seconds"
            $site = '.bot/docfx/site'
            $link = "https://github.com/codebeltnet/xunit/blob/$branch/src/$api/WebApplicationTestFactory.cs/#L"
            if (!(Get-Content "$site/api/$api.WebApplicationTestFactory.Create.html" -Raw).Contains('title="View Source" href="' + $link)) { throw 'Wrong source link.' }
            if ($signed -and (!(Select-String 'Local acceptance edit' "$site/index.html") -or
                (Get-Content "$site/run-actions/probe.txt") -ne 'explicit')) { throw 'Missing staged input.' }
            if ((git rev-parse HEAD) -ne $head -or (Compare-Object $tags (git tag)) -or
                (git remote get-url origin) -ne 'https://github.com/codebeltnet/xunit.git') { throw 'Changed Git identity.' }
            $server = docker run --rm -d -p 127.0.0.1::8080 $image
            try {
                $url = "http://$(docker port $server 8080/tcp)/api/$api"
                $rootUrl = "http://$(docker port $server 8080/tcp)/api/Codebelt.Extensions.Xunit"
                dotnet run --file "$work/docfx/tools/Test-Layout.cs" -- --strict-layout "$url.html" "$url.WebApplicationTestFactory.html" "$url.ManagedWebApplicationFixture-1.html" "$rootUrl.Test.Match.html"
                docker cp "${server}:/usr/share/nginx/html" "$work/runtime-$signed"
                if (Get-ChildItem "$work/runtime-$signed" -Recurse -Force | Where-Object Name -Match '^(\.git|.*\.snk|Directory.Build.targets)$') { throw 'Private input packaged.' }
            } finally { docker stop $server | Out-Null }
        }
    } finally { Pop-Location }
} finally {
    try {
        if ($container) { docker rm $container | Out-Null }
        if (docker image ls -q $image) { docker image rm $image | Out-Null }
        if ($IsLinux -and (Test-Path "$work/consumer/.bot/docfx")) {
            docker run --rm --mount "type=bind,source=$work/consumer/.bot/docfx,target=/out" $builderId chown -Rh "$(id -u):$(id -g)" /out
        }
    } finally {
        Remove-Item -LiteralPath $work -Recurse -Force
    }
}
