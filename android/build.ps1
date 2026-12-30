# 打包安卓输入法 APK（不用 Gradle）。需要 JDK 17+ 和 Android SDK（platforms;android-35、build-tools;35.0.0）。
param([string]$Sdk = $(if ($env:ANDROID_HOME) { $env:ANDROID_HOME } else { 'D:\Android\Sdk' }))
$ErrorActionPreference = 'Stop'
$here = $PSScriptRoot
$repo = Split-Path $here
$out = Join-Path $here 'build'
$tools = Join-Path $Sdk 'build-tools\35.0.0'
$jar = Join-Path $Sdk 'platforms\android-35\android.jar'
if (-not (Test-Path $jar)) { throw "找不到 $jar" }

function Invoke-Tool($exe) { & $exe @args; if ($LASTEXITCODE -ne 0) { throw "$exe 失败（$LASTEXITCODE）" } }

if (Test-Path $out) { Remove-Item -Recurse -Force -Confirm:$false $out }
New-Item -ItemType Directory -Force "$out\assets", "$out\classes", "$out\dex", "$out\gen" | Out-Null
foreach ($f in 'index.html', 'i18n.js', 'common.js', 'engine.js', 'mozc-data.js', 'corpus-data.js') {
    Copy-Item (Join-Path $repo $f) "$out\assets\"
}
Copy-Item -Recurse (Join-Path $repo 'licenses') "$out\assets\licenses"

Invoke-Tool "$tools\aapt2.exe" compile --dir "$here\res" -o "$out\res.zip"
Invoke-Tool "$tools\aapt2.exe" link -o "$out\unsigned.apk" -I $jar --manifest "$here\AndroidManifest.xml" -A "$out\assets" --java "$out\gen" "$out\res.zip"
$sources = Get-ChildItem -Recurse "$here\java", "$out\gen" -Filter *.java | ForEach-Object FullName
Invoke-Tool javac -encoding UTF-8 --release 17 -classpath $jar -d "$out\classes" $sources
$classes = Get-ChildItem -Recurse "$out\classes" -Filter *.class | ForEach-Object FullName
Invoke-Tool "$tools\d8.bat" --release --min-api 26 --lib $jar --output "$out\dex" $classes
Invoke-Tool jar uf "$out\unsigned.apk" -C "$out\dex" classes.dex
Invoke-Tool "$tools\zipalign.exe" -f -p 4 "$out\unsigned.apk" "$out\aligned.apk"

# 本机调试签名；换了签名就不能覆盖安装，所以放在 build 目录之外
$key = Join-Path $here 'debug.keystore'
if (-not (Test-Path $key)) {
    Invoke-Tool keytool -genkeypair -keystore $key -storepass android -keypass android -alias debug -keyalg RSA -keysize 2048 -validity 10000 -dname 'CN=Debug'
}
Invoke-Tool "$tools\apksigner.bat" sign --ks $key --ks-pass pass:android --out "$out\jp-t9.apk" "$out\aligned.apk"
Invoke-Tool "$tools\apksigner.bat" verify "$out\jp-t9.apk"
Get-Item "$out\jp-t9.apk" | Select-Object FullName, @{n = 'MB'; e = { [math]::Round($_.Length / 1MB, 1) } }
