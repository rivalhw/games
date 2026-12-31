param([int]$Port = 8896)
# Simple static file server for the Doudizhu (4-player card) game (PowerShell 5.1 compatible).
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
# This script's folder with a trailing backslash: every served file must be inside it
$rootFull = [System.IO.Path]::GetFullPath($root).TrimEnd('\') + '\'

# Map a URL path to a file inside the given folder. Returns nothing for anything else.
function Resolve-GameFile([string]$RootDir, [string]$UrlPath) {
    if ($UrlPath -eq "/") { $UrlPath = "/index.html" }
    try {
        $rel = $UrlPath.TrimStart("/").Replace("/", "\")
        $full = [System.IO.Path]::GetFullPath([System.IO.Path]::Combine($RootDir, $rel))
    } catch {
        return
    }
    # Check the normalized path (".." already resolved), not the raw text of the request
    if (-not $full.StartsWith($RootDir, [System.StringComparison]::OrdinalIgnoreCase)) { return }
    if (-not [System.IO.File]::Exists($full)) { return }
    return $full
}

$listener = New-Object System.Net.HttpListener
$boundAll = $true
$allError = ""
$allCode = 0
try {
    $listener.Prefixes.Add("http://+:$Port/")
    $listener.Start()
} catch {
    # All-interface binding failed: either no admin rights (access denied) or the port is already taken
    $boundAll = $false
    $allError = $_.Exception.Message
    # Native error code (language independent): 5 = access denied (not admin), 183 = already registered
    $ex = $_.Exception
    if ($ex.InnerException) { $ex = $ex.InnerException }
    $allCode = 0
    if ($ex.PSObject.Properties["ErrorCode"]) { $allCode = $ex.ErrorCode }
    # Only fall back to localhost when the failure is "not admin". If another program holds http://+:port/,
    # it takes precedence over localhost, so a localhost-only server would never receive requests.
    $listener = New-Object System.Net.HttpListener
    $listener.Prefixes.Add("http://localhost:$Port/")
    try {
        if ($allCode -ne 5) { throw $allError }
        $listener.Start()
    } catch {
        # Localhost fallback failed too: report clearly and stop (do NOT claim the server started)
        Write-Host ""
        Write-Host "=== ERROR: Doudizhu game server could NOT start on port $Port ===" -ForegroundColor Red
        Write-Host ("Reason: " + $_.Exception.Message + " (code " + $allCode + ")") -ForegroundColor Red
        Write-Host "Port $Port is probably in use (an earlier server window may still be open)."
        Write-Host "Fix: close that window, or start on another port, e.g.:"
        Write-Host "  powershell -NoProfile -ExecutionPolicy Bypass -File serve.ps1 -Port 8897"
        Write-Host ""
        exit 1
    }
}

Write-Host ""
Write-Host "=== Doudizhu game server started on port $Port ==="
Write-Host "PC:    http://localhost:$Port/"
if ($boundAll) {
    try {
        $ips = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction Stop |
            Where-Object { $_.IPAddress -notlike "169.254.*" -and $_.IPAddress -ne "127.0.0.1" }
        foreach ($ip in $ips) {
            Write-Host ("Phone: http://" + $ip.IPAddress + ":$Port/   (same Wi-Fi)")
        }
    } catch {}
    # Allow inbound connections (every admin start adds one more rule with this name; errors are ignored)
    try { netsh advfirewall firewall add rule name="DoudizhuGame$Port" dir=in action=allow protocol=TCP localport=$Port | Out-Null } catch {}
} else {
    Write-Host "(localhost only - run as Administrator to allow phone access)"
}
Write-Host "Press Ctrl+C to stop."
Write-Host ""

while ($listener.IsListening) {
    try { $ctx = $listener.GetContext() } catch { break }
    $res = $ctx.Response
    try {
        $file = Resolve-GameFile $rootFull $ctx.Request.Url.AbsolutePath
        if ($file) {
            $bytes = [System.IO.File]::ReadAllBytes($file)
            $ext = [System.IO.Path]::GetExtension($file).ToLower()
            switch ($ext) {
                ".html" { $res.ContentType = "text/html; charset=utf-8" }
                ".js"   { $res.ContentType = "application/javascript; charset=utf-8" }
                ".css"  { $res.ContentType = "text/css; charset=utf-8" }
                ".png"  { $res.ContentType = "image/png" }
                ".svg"  { $res.ContentType = "image/svg+xml" }
                default { $res.ContentType = "application/octet-stream" }
            }
            $res.ContentLength64 = $bytes.Length
            $res.OutputStream.Write($bytes, 0, $bytes.Length)
        } else {
            $res.StatusCode = 404
            $msg = [System.Text.Encoding]::UTF8.GetBytes("404 Not Found")
            $res.OutputStream.Write($msg, 0, $msg.Length)
        }
        $res.Close()
    } catch {
        # One bad or aborted request must not stop the server
        $res.Abort()
    }
}
