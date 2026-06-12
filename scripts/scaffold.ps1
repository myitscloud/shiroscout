<# .SYNOPSIS ShiroScout scaffolding script — generates a new feature module. #>
param(
    [Parameter(Mandatory)]
    [string]`$Name,
    [switch]`$WithTypes,
    [switch]`$DryRun
)
