param([int]$Port = 8890)
# Simple static file server for the Tiaoqi (Chinese checkers) game (PowerShell 5.1 compatible).
$root = Split-Path -Parent $MyInvocation.MyCommand.Path

$listener = New-Object System.Net.HttpListener
$boundAll = $true
try {
    $listener.Prefixes.Add("http://+:$Port/")
    $listener.Start()
} catch {
    $boundAll = $false
    $listener = New-Object System.Net.HttpListener
    $listener.Prefixes.Add("http://localhost:$Port/")
    $listener.Start()
}

Write-Host ""
Write-Host "=== Tiaoqi game server started on port $Port ==="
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
    try { netsh advfirewall firewall add rule name="TiaoqiGame$Port" dir=in action=allow protocol=TCP localport=$Port | Out-Null } catch {}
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
    if ((Test-Path $file) -and $file.StartsWith($root)) {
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
