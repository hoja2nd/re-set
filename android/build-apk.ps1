param(
    [string]$SdkRoot = (Join-Path $env:LOCALAPPDATA 'ResetClockBuild\sdk'),
    [string]$JdkRoot = ''
)

$ErrorActionPreference = 'Stop'
$projectRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
if (-not $JdkRoot) {
    $compiler = (Get-Command javac -ErrorAction Stop).Source
    $JdkRoot = Split-Path (Split-Path $compiler -Parent) -Parent
}
$java = Join-Path $JdkRoot 'bin\java.exe'
$javac = Join-Path $JdkRoot 'bin\javac.exe'
$keytool = Join-Path $JdkRoot 'bin\keytool.exe'
$androidJar = Get-ChildItem -LiteralPath $SdkRoot -Filter android.jar -Recurse |
    Where-Object { $_.FullName -match 'android-36' } | Select-Object -First 1 -ExpandProperty FullName
$aapt2 = Get-ChildItem -LiteralPath $SdkRoot -Filter aapt2.exe -Recurse |
    Select-Object -First 1 -ExpandProperty FullName
if (-not $androidJar -or -not $aapt2) { throw 'Android platform 36 and build-tools 35.0.1 are required.' }
$buildTools = Split-Path $aapt2 -Parent
$zipalign = Join-Path $buildTools 'zipalign.exe'
$d8 = Join-Path $buildTools 'lib\d8.jar'
$apksigner = Join-Path $buildTools 'lib\apksigner.jar'

function Invoke-BuildTool {
    param([string]$Tool, [string[]]$ToolArguments)
    & $Tool @ToolArguments
    if ($LASTEXITCODE -ne 0) { throw "Build tool failed: $([IO.Path]::GetFileName($Tool)) (exit $LASTEXITCODE)" }
}

# Native SDK tools on Windows require an ASCII staging path.
$build = Join-Path $env:LOCALAPPDATA ('ResetClockBuild\work\' + (Get-Date -Format 'yyyyMMdd-HHmmss-fff'))
$resources = Join-Path $build 'res'
$assets = Join-Path $build 'assets\www'
$classes = Join-Path $build 'classes'
$dex = Join-Path $build 'dex'
$outputDir = Join-Path $projectRoot 'dist'
New-Item -ItemType Directory -Path $build,$resources,$assets,$classes,$dex,$outputDir -Force | Out-Null
Copy-Item -Path (Join-Path $PSScriptRoot 'res\*') -Destination $resources -Recurse
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'AndroidManifest.xml') -Destination (Join-Path $build 'AndroidManifest.xml')
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'src') -Destination (Join-Path $build 'src') -Recurse
Copy-Item -LiteralPath (Join-Path $projectRoot 'assets\icon-512.png') -Destination (Join-Path $resources 'drawable\launcher_art.png')

# Bundle only the files needed by the app. The clock has no server dependency.
$webFiles = @('index.html','manifest.webmanifest','src\app.js','src\time.js','src\styles.css',
    'assets\icon.svg','assets\icon-192.png','assets\icon-512.png',
    'assets\fonts\InterDisplay-ExtraLight.woff2','assets\fonts\Inter-LICENSE.txt')
foreach ($relative in $webFiles) {
    $destination = Join-Path $assets $relative
    New-Item -ItemType Directory -Path (Split-Path $destination -Parent) -Force | Out-Null
    Copy-Item -LiteralPath (Join-Path $projectRoot $relative) -Destination $destination
}

$resourceZip = Join-Path $build 'resources.zip'
$unsigned = Join-Path $build 'unsigned.apk'
$aligned = Join-Path $build 'aligned.apk'
Invoke-BuildTool $aapt2 @('compile','--dir',$resources,'-o',$resourceZip)
Invoke-BuildTool $aapt2 @('link','-I',$androidJar,'--manifest',(Join-Path $build 'AndroidManifest.xml'),
    '--auto-add-overlay','-o',$unsigned,$resourceZip)

$sources = @(Get-ChildItem -LiteralPath (Join-Path $build 'src') -Recurse -Filter '*.java' |
    Select-Object -ExpandProperty FullName)
Invoke-BuildTool $javac (@('-encoding','UTF-8','-source','8','-target','8','-bootclasspath',$androidJar,'-d',$classes) + $sources)
$compiledClasses = @(Get-ChildItem -LiteralPath $classes -Recurse -Filter '*.class' | Select-Object -ExpandProperty FullName)
Invoke-BuildTool $java (@('-cp',$d8,'com.android.tools.r8.D8','--lib',$androidJar,'--min-api','26','--output',$dex) + $compiledClasses)

Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$archive = [IO.Compression.ZipFile]::Open($unsigned, [IO.Compression.ZipArchiveMode]::Update)
try {
    # Write ZIP paths explicitly: this aapt2 Windows version emits backslashes
    # for -A assets, which Android's AssetManager cannot resolve.
    foreach ($relative in $webFiles) {
        $entryName = 'assets/www/' + $relative.Replace('\','/')
        [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive,(Join-Path $assets $relative),$entryName,
            [IO.Compression.CompressionLevel]::Optimal) | Out-Null
    }
    foreach ($dexFile in Get-ChildItem -LiteralPath $dex -Filter '*.dex') {
        [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive,$dexFile.FullName,$dexFile.Name,
            [IO.Compression.CompressionLevel]::Optimal) | Out-Null
    }
} finally { $archive.Dispose() }
Invoke-BuildTool $zipalign @('-f','-p','4',$unsigned,$aligned)

# Keep this signing key so later versions install as updates and preserve settings.
$signingDir = Join-Path $PSScriptRoot '.signing'
$keystore = Join-Path $signingDir 'reset-clock.p12'
$passwordFile = Join-Path $signingDir 'key-password.txt'
if (-not (Test-Path -LiteralPath $keystore)) {
    if (Test-Path -LiteralPath $passwordFile) { throw 'Signing password exists without its key; restore the original key before rebuilding.' }
    New-Item -ItemType Directory -Path $signingDir -Force | Out-Null
    $identity = [Security.Principal.WindowsIdentity]::GetCurrent().Name
    Invoke-BuildTool 'icacls.exe' @($signingDir,'/inheritance:r','/grant:r',"${identity}:(OI)(CI)F")
    $randomBytes = New-Object byte[] 32
    $random = [Security.Cryptography.RandomNumberGenerator]::Create()
    try { $random.GetBytes($randomBytes) } finally { $random.Dispose() }
    [IO.File]::WriteAllText($passwordFile,[Convert]::ToBase64String($randomBytes),[Text.Encoding]::ASCII)
    Invoke-BuildTool $keytool @('-genkeypair','-keystore',$keystore,'-storetype','PKCS12','-alias','resetclock',
        '-keyalg','RSA','-keysize','3072','-validity','10950','-dname','CN=RE SET, OU=Mobile, O=ResetClock',
        '-storepass:file',$passwordFile,'-keypass:file',$passwordFile,'-noprompt')
}
if (-not (Test-Path -LiteralPath $passwordFile)) { throw 'Restore the password file for the existing signing key.' }
[xml]$manifest = Get-Content -LiteralPath (Join-Path $PSScriptRoot 'AndroidManifest.xml')
$version = $manifest.manifest.GetAttribute('versionName','http://schemas.android.com/apk/res/android')
$apkName = "RE-SET-$version.apk"
$apk = Join-Path $build $apkName
Invoke-BuildTool $java @('-jar',$apksigner,'sign','--ks',$keystore,'--ks-key-alias','resetclock',
    '--ks-pass',("file:" + $passwordFile),
    '--min-sdk-version','26','--out',$apk,$aligned)
Invoke-BuildTool $java @('-jar',$apksigner,'verify','--verbose',$apk)
Invoke-BuildTool $zipalign @('-c','-p','4',$apk)
Invoke-BuildTool (Join-Path $buildTools 'aapt.exe') @('dump','badging',$apk)
$verifiedArchive = [IO.Compression.ZipFile]::OpenRead($apk)
try {
    if (-not $verifiedArchive.GetEntry('classes.dex')) { throw 'APK is missing its Android executable.' }
    foreach ($digit in 0..9) {
        $digitEntries = @($verifiedArchive.Entries | Where-Object { $_.FullName -match "/ic_target_$digit\.png$" })
        if ($digitEntries.Count -ne 1) { throw "APK is missing the TARGET $digit notification icon." }
    }
    foreach ($relative in $webFiles) {
        $entryName = 'assets/www/' + $relative.Replace('\','/')
        $entry = $verifiedArchive.GetEntry($entryName)
        if (-not $entry) { throw "APK is missing $entryName" }
        $stream = $entry.Open()
        $sha = [Security.Cryptography.SHA256]::Create()
        try { $bundledHash = [BitConverter]::ToString($sha.ComputeHash($stream)).Replace('-','') }
        finally { $stream.Dispose(); $sha.Dispose() }
        if ($bundledHash -ne (Get-FileHash -LiteralPath (Join-Path $projectRoot $relative) -Algorithm SHA256).Hash) {
            throw "APK content differs from source: $relative"
        }
    }
} finally { $verifiedArchive.Dispose() }
Write-Output 'All bundled app files match current source.'
$hash = (Get-FileHash -LiteralPath $apk -Algorithm SHA256).Hash.ToLowerInvariant()
$deliveredApk = Join-Path $outputDir $apkName
Copy-Item -LiteralPath $apk -Destination $deliveredApk -Force
[IO.File]::WriteAllText(("$deliveredApk.sha256"),("$hash  $apkName`n"),[Text.Encoding]::ASCII)
Write-Output "APK ready: $deliveredApk"
