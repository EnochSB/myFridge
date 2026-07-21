$ErrorActionPreference = 'Stop'

$repoRoot = Split-Path -Parent $PSScriptRoot
$mobileRoot = Join-Path $repoRoot 'mobile'

Write-Host '나만의 냉장고 발표 데모를 시작합니다.' -ForegroundColor Green
Write-Host '브라우저가 열리면 아래 순서로 진행하세요:'
Write-Host '  사진 분석 시작 -> 변경 제안 검토 -> 선택한 변경 적용'
Write-Host '백업 주소: http://localhost:8084/?stage=review'
Write-Host '종료: Ctrl+C'

Set-Location $mobileRoot
npm.cmd run present
