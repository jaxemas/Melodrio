# Spustí Melodrio Písně s klíčem a portem z .env (viz .env.example).
Set-Location -LiteralPath $PSScriptRoot
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Write-Error 'Node.js nebyl nalezen. Nainstaluj Node.js 20 nebo novější.'
  exit 1
}
node server.js
