param([int]$Port = 8899)
# Simple static file server for the Gilded Table (Texas Hold'em) game (PowerShell 5.1 compatible).
$root = Split-Path -Parent $MyInvocation.MyCommand.Path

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
        Write-Host "=== ERROR: Dezhou game server could NOT start on port $Port ===" -ForegroundColor Red
        Write-Host ("Reason: " + $_.Exception.Message + " (code " + $allCode + ")") -ForegroundColor Red
        Write-Host "Port $Port is probably in use (an earlier server window may still be open)."
        Write-Host "Fix: close that window, or start on another port, e.g.:"
        Write-Host "  powershell -NoProfile -ExecutionPolicy Bypass -File serve.ps1 -Port 8900"
        Write-Host ""
        exit 1
    }
}

Write-Host ""
Write-Host "=== Dezhou game server started on port $Port ==="
Write-Host "PC:    http://localhost:$Port/"
if ($boundAll) {
    try {
        $ips = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction Stop |
            Where-Object { $_.IPAddress -notlike "169.254.*" -and $_.IPAddress -ne "127.0.0.1" }
        foreach ($ip in $ips) {
            Write-Host ("Phone: http://" + $ip.IPAddress + ":$Port/   (same Wi-Fi)")
        }
    } catch {}
    # Allow inbound connections (ignore errors if rule exists / no permission)
    try { netsh advfirewall firewall add rule name="DezhouGame$Port" dir=in action=allow protocol=TCP localport=$Port | Out-Null } catch {}
} else {
    Write-Host "(localhost only - run as Administrator to allow phone access)"
}
Write-Host "Press Ctrl+C to stop."
Write-Host ""

while ($listener.IsListening) {
    try { $ctx = $listener.GetContext() } catch { break }
    $req = $ctx.Request
    $res = $ctx.Response
    $path = $req.Url.AbsolutePath
    if ($path -eq "/") { $path = "/index.html" }
    $file = Join-Path $root ($path.TrimStart("/") -replace "/", "\")
    if ((Test-Path $file -PathType Leaf) -and $file.StartsWith($root)) {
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
}
