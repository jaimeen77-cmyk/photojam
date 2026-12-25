# 설치 파일을 조용히 깔고 버전과 이름을 확인한다: verify-install.ps1 설치파일 버전
param($Setup, $Version)
$ErrorActionPreference = 'Stop'
$p = Start-Process (Get-Item $Setup).FullName -ArgumentList '/S' -Wait -PassThru
if ($p.ExitCode -ne 0) { throw "설치 실패: $($p.ExitCode)" }
$exe = "$env:LOCALAPPDATA\Programs\photojam-desktop\photojam.exe"; $now = (Get-Item $exe).VersionInfo
"설치됨: $($now.FileDescription.Trim()) $($now.ProductVersion), 서명 $((Get-AuthenticodeSignature $exe).Status)"
if (-not $now.ProductVersion.StartsWith($Version)) { throw "버전이 달라요: $($now.ProductVersion)" }
if ($now.FileDescription.Trim() -cne 'photojam') { throw "이름이 photojam이 아니에요" }
