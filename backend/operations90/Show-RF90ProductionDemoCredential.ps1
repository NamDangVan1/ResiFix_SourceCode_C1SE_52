[CmdletBinding()]
param(
    [ValidateSet('ALL', 'BMB', 'TECHNICIAN', 'RESIDENT')]
    [string]$Role = 'ALL'
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Security
$resiCredentialPath = Join-Path $PSScriptRoot '../.cache/rf90/production-rf90-access.dpapi'
$resiEncrypted = [Convert]::FromBase64String((Get-Content -LiteralPath $resiCredentialPath -Raw).Trim())
$resiPlaintext = [Security.Cryptography.ProtectedData]::Unprotect(
    $resiEncrypted, $null, [Security.Cryptography.DataProtectionScope]::CurrentUser
)
try {
    $resiCredentials = [Text.Encoding]::UTF8.GetString($resiPlaintext) | ConvertFrom-Json
    $resiAccounts = @($resiCredentials | Where-Object { $Role -eq 'ALL' -or $_.role -eq $Role })
    if ($resiAccounts.Count -eq 0) { throw 'No accounts match the requested role.' }
    $resiAccounts | ForEach-Object {
        [pscustomobject]@{ Role = $_.role; Identifier = $_.identifier; Password = $_.password }
    } | Format-List
} finally {
    [Array]::Clear($resiPlaintext, 0, $resiPlaintext.Length)
}
