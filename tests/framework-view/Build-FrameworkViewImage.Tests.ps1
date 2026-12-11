Describe 'Consumer image orchestration' {
    It 'stages working files and explicit resources, cleans failed runs and retries with the generated context' {
        $root = (Resolve-Path "$PSScriptRoot/../..").Path
        $consumer = "$TestDrive/consumer"
        git clone --quiet --no-checkout --no-hardlinks -- $root $consumer
        $LASTEXITCODE | Should -Be 0
        Push-Location $consumer
        try {
            git read-tree HEAD
            $revision = git rev-parse HEAD
            New-Item -ItemType Directory -Path .docfx, .docfx/generated, src/obj, src/bin | Out-Null
            Set-Content .gitignore -Value '*.snk', '.docfx/generated/'
            Set-Content README.md 'edited'
            Set-Content .docfx/docfx.json '{"metadata":[{"properties":{"Existing":"kept"}},{}]}'
            Set-Content .docfx/generated/page.md 'generated'
            Set-Content src/obj/old.cs, src/bin/old.dll, test.snk, other.snk 'fixture'
            git add -f -- other.snk src/obj/old.cs src/bin/old.dll
            $LASTEXITCODE | Should -Be 0
            $origin = git remote get-url origin
            $tags = git tag
            $calls = [Collections.Generic.List[string]]::new()
            function docker {
                $calls.Add($args[0])
                if ($args[0] -eq 'pull') { $global:LASTEXITCODE = 0; return }
                if ($args[0] -eq 'run') {
                    $stage = ($args[3] -split 'source=|,target=')[1]
                    Set-Content "$TestDrive/stage" $stage
                    if (-not $IsWindows) {
                        [IO.DirectoryInfo]::new($stage).UnixFileMode | Should -Be ([IO.UnixFileMode]::UserRead -bor [IO.UnixFileMode]::UserWrite -bor [IO.UnixFileMode]::UserExecute)
                    }
                    (git -C $stage rev-parse HEAD) | Should -BeExactly $revision
                    (git -C $stage remote get-url origin) | Should -BeExactly $origin
                    ((git -C $stage tag) -join ',') | Should -BeExactly ($tags -join ',')
                    Get-Content "$stage/README.md" | Should -BeExactly 'edited'
                    Get-Content "$stage/.docfx/generated/page.md" | Should -BeExactly 'generated'
                    Test-Path "$stage/test.snk" | Should -BeTrue
                    foreach ($excluded in 'other.snk', 'src/obj', 'src/bin', 'Dockerfile') {
                        Test-Path "$stage/$excluded" | Should -BeFalse
                    }
                    $groups = (Get-Content "$stage/.docfx/docfx.json" -Raw | ConvertFrom-Json).metadata
                    $groups[0].properties.Existing | Should -BeExactly 'kept'
                    $groups.properties.SkipSignAssembly | Should -Be @('false', 'false')
                } else {
                    $args[0] | Should -BeExactly 'buildx'
                    $args[-2] | Should -BeLike '*/framework-views.Dockerfile'
                    $args | Should -Contain 'linux/amd64,linux/arm64'
                }
                $global:LASTEXITCODE = if ($calls.Count -eq 1) { 17 } else { 0 }
            }
            $options = @{ Image = 'test:local'; Include = @('.docfx/generated', 'test.snk'); Properties = @{ SkipSignAssembly = 'false' } }
            { & "$root/tools/Build-FrameworkViewImage.ps1" @options } | Should -Throw '*exit code 17*'
            Test-Path (Get-Content "$TestDrive/stage") | Should -BeFalse
            & "$root/tools/Build-FrameworkViewImage.ps1" @options -Pull
            $calls | Should -Be @('run', 'pull', 'run', 'buildx')
            Test-Path (Get-Content "$TestDrive/stage") | Should -BeFalse
            Get-Content .docfx/docfx.json | Should -Not -Match 'SkipSignAssembly'
        } finally {
            Pop-Location
        }
    }
    It 'rejects unsafe paths and Git errors before invoking Docker' {
        $build = "$PSScriptRoot/../../tools/Build-FrameworkViewImage.ps1"
        git clone --quiet --no-checkout --no-hardlinks -- "$PSScriptRoot/../.." "$TestDrive/input"
        Push-Location "$TestDrive/input"
        try {
            function docker { throw 'Unexpected Docker execution' }
            { & $build -Image test } | Should -Throw '*consumer repository root*'
            New-Item -ItemType Directory .docfx, real | Out-Null
            Set-Content .docfx/docfx.json '{}'
            Set-Content real/file.txt 'input'
            { & $build -Image test -OutputRoot .docfx } | Should -Throw '*dedicated output*'
            git remote remove origin
            { & $build -Image test -Include ../outside } | Should -Throw '*Invalid additional input*'
            New-Item -ItemType SymbolicLink -Path linked -Target "$PWD/real" | Out-Null
            { & $build -Image test -Include linked } | Should -Throw '*Linked input:*'
            New-Item -ItemType SymbolicLink -Path alias.txt -Target "$PWD/real/file.txt" | Out-Null
            { & $build -Image test } | Should -Throw '*Linked input: alias.txt*'
            $nativeGit = (Get-Command git -CommandType Application | Select-Object -First 1).Source
            function git {
                if ($args[0] -eq 'config') { $global:LASTEXITCODE = $originStatus; return }
                if ($args -contains 'ls-files') { $global:LASTEXITCODE = 0; return $tracked }
                & $nativeGit @args
            }
            $originStatus = 2
            { & $build -Image test } | Should -Throw '*Cannot read the Git origin*'
            $originStatus = 1
            $tracked = '"with\ttab"'
            { & $build -Image test } | Should -Throw '*Unsupported quoted Git path*'
            $tracked = 'linked/file.txt'
            { & $build -Image test } | Should -Throw '*Linked input directory*'
        } finally {
            Pop-Location
        }
    }
}
