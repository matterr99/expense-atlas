# Expense Atlas — Local Wi-Fi Server (Windows PowerShell)
# Serves dist/ on your LAN so your phone can send Pago Movil screenshots & receipts offline.
param([int]$Port = 8787)

$DistDir = Join-Path $PSScriptRoot "dist"
if (-not (Test-Path $DistDir)) {
  Write-Host "dist/ folder not found. Run 'npm run build' first." -ForegroundColor Red
  exit 1
}

$LanIp = (Get-NetIPAddress -AddressFamily IPv4 | Where-Object {
  $_.IPAddress -notlike "127.*" -and $_.IPAddress -notlike "169.254.*" -and $_.PrefixOrigin -ne "WellKnown"
} | Select-Object -First 1 -ExpandProperty IPAddress)
if (-not $LanIp) { $LanIp = "127.0.0.1" }

$Inbox = New-Object System.Collections.ArrayList
$Listener = New-Object System.Net.HttpListener
$Listener.Prefixes.Add("http://+:$Port/")
try {
  $Listener.Start()
} catch {
  $Listener = New-Object System.Net.HttpListener
  $Listener.Prefixes.Add("http://localhost:$Port/")
  $Listener.Start()
}

Write-Host "`n  Expense Atlas Local Wi-Fi Server" -ForegroundColor Cyan
Write-Host "  Desktop: http://localhost:$Port"
Write-Host "  Phone:   http://$LanIp`:$Port/?mobileLocal=1`n"
Start-Process "http://localhost:$Port"

$MimeTypes = @{
  ".html" = "text/html; charset=utf-8"
  ".js"   = "application/javascript; charset=utf-8"
  ".css"  = "text/css; charset=utf-8"
  ".json" = "application/json; charset=utf-8"
  ".svg"  = "image/svg+xml"
  ".png"  = "image/png"
  ".jpg"  = "image/jpeg"
}

try {
  while ($Listener.IsListening) {
    $Ctx = $Listener.GetContext()
    $Req = $Ctx.Request
    $Res = $Ctx.Response
    $Path = $Req.Url.AbsolutePath

    if ($Path -eq "/api/server-info") {
      $Json = @{ ip = $LanIp; port = $Port; mobileUrl = "http://$LanIp`:$Port/?mobileLocal=1" } | ConvertTo-Json -Compress
      $Buf = [System.Text.Encoding]::UTF8.GetBytes($Json)
      $Res.ContentType = "application/json; charset=utf-8"
      $Res.OutputStream.Write($Buf, 0, $Buf.Length)
      $Res.Close()
      continue
    }

    if ($Path -eq "/api/inbox") {
      $Json = @{ items = @($Inbox) } | ConvertTo-Json -Compress -Depth 4
      $Buf = [System.Text.Encoding]::UTF8.GetBytes($Json)
      $Res.ContentType = "application/json; charset=utf-8"
      $Res.OutputStream.Write($Buf, 0, $Buf.Length)
      $Res.Close()
      continue
    }

    if ($Path -eq "/api/upload" -and $Req.HttpMethod -eq "POST") {
      try {
        $Reader = New-Object System.IO.StreamReader($Req.InputStream, [System.Text.Encoding]::UTF8)
        $Body = $Reader.ReadToEnd() | ConvertFrom-Json
        $Item = @{
          id      = "wifi-$([DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds())"
          name    = if ($Body.name) { $Body.name } else { "Phone Screenshot" }
          dataUrl = $Body.dataUrl
        }
        [void]$Inbox.Add($Item)
        if ($Inbox.Count -gt 30) { $Inbox.RemoveAt(0) }
        $Json = @{ ok = $true; id = $Item.id } | ConvertTo-Json -Compress
        $Buf = [System.Text.Encoding]::UTF8.GetBytes($Json)
        $Res.ContentType = "application/json; charset=utf-8"
        $Res.OutputStream.Write($Buf, 0, $Buf.Length)
      } catch {
        $Res.StatusCode = 400
      }
      $Res.Close()
      continue
    }

    $RelPath = if ($Path -eq "/" -or $Path -eq "") { "index.html" } else { $Path.TrimStart("/") }
    $FullPath = Join-Path $DistDir $RelPath
    if (Test-Path $FullPath -PathType Leaf) {
      $Ext = [System.IO.Path]::GetExtension($FullPath).ToLower()
      $Res.ContentType = if ($MimeTypes.ContainsKey($Ext)) { $MimeTypes[$Ext] } else { "application/octet-stream" }
      $Bytes = [System.IO.File]::ReadAllBytes($FullPath)
      $Res.OutputStream.Write($Bytes, 0, $Bytes.Length)
    } else {
      $Res.StatusCode = 404
    }
    $Res.Close()
  }
} finally {
  $Listener.Stop()
}
