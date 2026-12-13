# 위젯 실제 Windows 화면 캡처 도우미 (가상 데이터 시험 서버 전용)
# 사용: . .\win-capture.ps1  (dot-source 후 함수 사용)
Add-Type -AssemblyName System.Drawing, System.Windows.Forms
Add-Type @"
using System; using System.Runtime.InteropServices; using System.Text;
public static class W {
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern IntPtr FindWindow(string c, string t);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern uint GetDpiForWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] public static extern void mouse_event(uint f, uint x, uint y, uint d, UIntPtr e);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  public struct RECT { public int L, T, R, B; }
}
"@
[W]::SetProcessDPIAware() | Out-Null
$Global:C10 = @{
  Title = 'CLUSTER 10 매장 알림'
  Exe   = "$env:LOCALAPPDATA\CLUSTER 10 매장 알림\cluster10-store-alert.exe"
  Api   = 'http://localhost:8790'
  Out   = "$env:USERPROFILE\Documents\CLUSTER10\widget-trial\shots"
}
New-Item -ItemType Directory -Force $C10.Out | Out-Null
function Get-WidgetRect { $pr=Get-Process cluster10-store-alert -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne [IntPtr]::Zero } | Select-Object -First 1; if(-not $pr){return $null}; $h=$pr.MainWindowHandle; $r=New-Object W+RECT; [W]::GetWindowRect($h,[ref]$r)|Out-Null; $dpi=[W]::GetDpiForWindow($h); [pscustomobject]@{L=$r.L;T=$r.T;R=$r.R;B=$r.B;W=$r.R-$r.L;H=$r.B-$r.T;Scale=$dpi/96} }
function Save-Shot([string]$name){ $b=[System.Windows.Forms.SystemInformation]::VirtualScreen; $bmp=New-Object System.Drawing.Bitmap $b.Width,$b.Height; $g=[System.Drawing.Graphics]::FromImage($bmp); $g.CopyFromScreen($b.Left,$b.Top,0,0,$bmp.Size); $p=Join-Path $C10.Out ($name+'.png'); $bmp.Save($p,[System.Drawing.Imaging.ImageFormat]::Png); $g.Dispose(); $bmp.Dispose(); $p }
function Click-At([int]$x,[int]$y){ [W]::SetCursorPos($x,$y)|Out-Null; Start-Sleep -Milliseconds 80; [W]::mouse_event(2,0,0,0,[UIntPtr]::Zero); [W]::mouse_event(4,0,0,0,[UIntPtr]::Zero); Start-Sleep -Milliseconds 500 }
# 위젯 창 기준 CSS 좌표(창 왼쪽 위 기준)를 클릭
function Click-Widget([double]$cssX,[double]$cssY){ $r=Get-WidgetRect; Click-At ([int]($r.L+$cssX*$r.Scale)) ([int]($r.T+$cssY*$r.Scale)) }
# 접힌 알약 = 창 가운데. 펼침 패널 머리글 버튼: 오른쪽 끝에서 CSS 38(접기)·76(설정)·114(새로고침), 위에서 CSS 43
function Click-Pill { $r=Get-WidgetRect; Click-At ([int](($r.L+$r.R)/2)) ([int](($r.T+$r.B)/2)) }
function Click-Header([int]$fromRight){ $r=Get-WidgetRect; Click-At ([int]($r.R-$fromRight*$r.Scale)) ([int]($r.T+43*$r.Scale)) }
function Collapse-Widget { Click-Header 38 }
function Refresh-Widget { Click-Header 114 }
function Restart-Widget { Get-Process cluster10-store-alert -ErrorAction SilentlyContinue | Stop-Process; Start-Sleep 1; Start-Process $C10.Exe; Start-Sleep 6 }
function Set-Scenario([string]$n){ Invoke-RestMethod "$($C10.Api)/__dev/scenario?name=$n" | Out-Null }
function Set-Net([bool]$down){ Invoke-RestMethod "$($C10.Api)/__dev/net?down=$([int]$down)" | Out-Null }
function Get-Pair([string]$code='TST001'){ (Invoke-RestMethod "$($C10.Api)/__dev/pair?code=$code").pair }
function Get-Foreground { $sb=New-Object System.Text.StringBuilder 256; [W]::GetWindowText([W]::GetForegroundWindow(),$sb,256)|Out-Null; $sb.ToString() }
