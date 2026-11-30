<#
.SYNOPSIS
    Names the process (or processes) holding a Windows file or directory open.

.DESCRIPTION
    Walks the handle table of every process it can open and reports the handles
    whose object name matches -Path exactly. It is the second half of diagnosing a
    "delete pending" ghost entry: scripts/find-locked-paths.cjs proves the entry
    cannot be opened, and this script names the handle that keeps the queued delete
    from completing.

    A match means the object still has an open handle. No match means the holder
    has already exited (the queued delete completes as soon as the last handle
    closes) or a filesystem filter, not a handle, is denying the open.

    IMPORTANT: run this from an unrestricted shell, not from the agent sandbox.
    A confined DSH shell cannot open other processes' handles (they report
    OPEN_FAILED err=5) and would find nothing; DSH's danger-full-access file policy
    runs commands outside that confinement. Elevation is not required for processes
    owned by the signed-in user.

.PARAMETER Path
    The file or directory to look for. Must be an absolute drive path, e.g.
    'E:\projects\demo\.agents\skills'.

.PARAMETER ProcessName
    Only inspect processes whose name matches this wildcard. Default '*' (all).
    Narrowing it (e.g. 'DeepSeek Harness') makes a full-system scan much faster.

.PARAMETER TimeoutMs
    Per-handle budget for the object-name query. Some handles (synchronous pipes,
    devices) can block that query; a handle that misses the budget is skipped and
    counted, never waited on. Default 200.

.PARAMETER MaxSeconds
    Wall-clock budget for the whole scan. Default 300.

.EXAMPLE
    pwsh -NoProfile -File scripts/find-handle-holder.ps1 -Path 'E:\work\demo\.agents\skills'

.EXAMPLE
    pwsh -NoProfile -File scripts/find-handle-holder.ps1 -Path 'E:\work\demo' -ProcessName 'DeepSeek Harness'

.NOTES
    Read-only: it duplicates handles for naming only and closes every duplicate.
    Handle values and object names are exact; the reported access mask is printed
    raw because the entry layout differs between Windows builds.
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true, Position = 0)]
    [string]$Path,

    [string]$ProcessName = '*',

    [int]$TimeoutMs = 200,

    [int]$MaxSeconds = 300
)

$ErrorActionPreference = 'Stop'

$full = [System.IO.Path]::GetFullPath($Path)
if ($full -notmatch '^[A-Za-z]:\\') {
    throw "Path must be an absolute drive path; got '$Path'"
}
$volumeRelative = $full.Substring(2)
$parentRelative = $volumeRelative.Substring(0, $volumeRelative.LastIndexOf('\'))
if (-not $parentRelative.StartsWith('\')) { $parentRelative = '\' + $parentRelative }

Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Threading;

public static class LockProbe
{
    [DllImport("ntdll.dll")]
    static extern int NtQueryInformationProcess(IntPtr h, int cls, IntPtr buf, int len, out int ret);

    [DllImport("kernel32.dll", SetLastError = true)]
    static extern IntPtr OpenProcess(uint access, bool inherit, int pid);

    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool DuplicateHandle(IntPtr srcProc, IntPtr srcHandle, IntPtr dstProc,
        out IntPtr dstHandle, uint access, bool inherit, uint options);

    [DllImport("kernel32.dll")]
    static extern IntPtr GetCurrentProcess();

    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool CloseHandle(IntPtr h);

    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool GetFileInformationByHandleEx(IntPtr h, int cls, IntPtr buf, int size);

    static string NameOf(IntPtr h)
    {
        IntPtr buf = Marshal.AllocHGlobal(8192);
        try
        {
            if (!GetFileInformationByHandleEx(h, 2, buf, 8192)) return null;
            int len = Marshal.ReadInt32(buf);
            if (len <= 0 || len > 4000) return null;
            return Marshal.PtrToStringUni(new IntPtr(buf.ToInt64() + 4), len / 2);
        }
        finally { Marshal.FreeHGlobal(buf); }
    }

    static string Normalize(string value)
    {
        return value.Replace('/', '\\').TrimEnd('\\');
    }

    // ProcessHandleInformation (51) returns the handle snapshot of one process, so
    // no debug privilege or system-wide handle enumeration is needed.
    public static string[] Find(int[] pids, string want, string parent, int timeoutMs, int totalSeconds, bool verbose)
    {
        var output = new List<string>();
        IntPtr me = GetCurrentProcess();
        var deadline = DateTime.UtcNow.AddSeconds(totalSeconds);
        int opened = 0, denied = 0, named = 0, timeouts = 0, matches = 0;

        foreach (int pid in pids)
        {
            if (DateTime.UtcNow > deadline) { output.Add("BUDGET|exhausted|" + pid); break; }
            IntPtr proc = OpenProcess(0x40 | 0x400 | 0x1000, false, pid);
            if (proc == IntPtr.Zero) { denied++; continue; }
            opened++;

            int size = 1 << 20;
            IntPtr buf = IntPtr.Zero;
            int ret = 0, status = -1;
            for (int attempt = 0; attempt < 5; attempt++)
            {
                buf = Marshal.AllocHGlobal(size);
                status = NtQueryInformationProcess(proc, 51, buf, size, out ret);
                if (status == 0) break;
                Marshal.FreeHGlobal(buf); buf = IntPtr.Zero;
                if (size > (1 << 26)) break;
                size *= 4;
            }
            if (status != 0)
            {
                if (verbose) output.Add(string.Format("QUERY_FAILED|{0}|0x{1:X8}", pid, status));
                CloseHandle(proc);
                continue;
            }

            long count = Marshal.ReadIntPtr(buf).ToInt64();
            int stride = count > 0 ? (int)((ret - 16) / count) : 32;
            if (stride < 16 || stride > 64) stride = 32;
            int localNamed = 0;

            try
            {
                for (long i = 0; i < count; i++)
                {
                    long offset = buf.ToInt64() + 16 + i * stride;
                    long handleValue = Marshal.ReadIntPtr(new IntPtr(offset)).ToInt64();
                    // PROCESS_HANDLE_TABLE_ENTRY_INFO on x64 is
                    // HandleValue, HandleCount, PointerCount, GrantedAccess, ... so the
                    // access mask is the 4-byte field at +24 (verified against a handle
                    // opened for read: +16 reports a pointer count, +24 reports
                    // FILE_GENERIC_READ).
                    uint access = stride >= 28 ? (uint)Marshal.ReadInt32(new IntPtr(offset + 24)) : 0;

                    IntPtr duplicate;
                    if (!DuplicateHandle(proc, new IntPtr(handleValue), me, out duplicate, 0, false, 2)) continue;

                    try
                    {
                        string name = null;
                        IntPtr forThread = duplicate;
                        var thread = new Thread(() => { name = NameOf(forThread); });
                        thread.IsBackground = true;
                        thread.Start();
                        if (!thread.Join(timeoutMs)) { timeouts++; continue; }
                        if (name == null) continue;

                        named++;
                        localNamed++;
                        string normalized = Normalize(name);
                        if (string.Equals(normalized, want, StringComparison.OrdinalIgnoreCase))
                        {
                            matches++;
                            output.Add(string.Format("MATCH|{0}|0x{1:X}|0x{2:X8}|{3}", pid, handleValue, access, name));
                        }
                        else if (parent.Length > 1 && normalized.StartsWith(parent + "\\", StringComparison.OrdinalIgnoreCase))
                        {
                            output.Add(string.Format("NEAR|{0}|0x{1:X}|0x{2:X8}|{3}", pid, handleValue, access, name));
                        }
                    }
                    finally
                    {
                        // Every duplicate is closed here; a query that timed out may still
                        // be running and then fails cleanly on the closed handle.
                        CloseHandle(duplicate);
                    }
                }
            }
            finally
            {
                if (verbose) output.Add(string.Format("PROC|{0}|{1}|{2}", pid, count, localNamed));
                Marshal.FreeHGlobal(buf);
                CloseHandle(proc);
            }
        }

        output.Add(string.Format("SUMMARY|{0}|{1}|{2}|{3}|{4}|{5}", pids.Length, opened, denied, named, timeouts, matches));
        return output.ToArray();
    }
}
'@

$processes = @(Get-Process -ErrorAction SilentlyContinue |
    Where-Object { $_.ProcessName -like $ProcessName } |
    Sort-Object Id)
if ($processes.Count -eq 0) {
    throw "No process matched -ProcessName '$ProcessName'"
}

Write-Host "target   : $full"
Write-Host "volume   : $volumeRelative"
Write-Host "processes: $($processes.Count) matching '$ProcessName'"
Write-Host ''

$pids = @($processes | ForEach-Object { $_.Id })
$lines = [LockProbe]::Find($pids, $volumeRelative, $parentRelative, $TimeoutMs, $MaxSeconds, $VerbosePreference -ne 'SilentlyContinue')

$matchedPids = New-Object System.Collections.Generic.List[int]
foreach ($line in $lines) {
    $parts = $line -split '\|'
    switch ($parts[0]) {
        'MATCH' {
            $holderPid = [int]$parts[1]
            $process = Get-Process -Id $holderPid -ErrorAction SilentlyContinue
            $label = if ($process) { "{0} (started {1})" -f $process.ProcessName, $process.StartTime.ToString('yyyy-MM-dd HH:mm:ss') } else { 'exited' }
            if (-not $matchedPids.Contains($holderPid)) { $matchedPids.Add($holderPid) }
            Write-Host ("HOLDER  pid={0}  {1}" -f $holderPid, $label) -ForegroundColor Yellow
            Write-Host ("        handle={0}  access={1}" -f $parts[2], $parts[3])
            Write-Host ("        {0}" -f $parts[4])
        }
        'NEAR' {
            Write-Host ("near    pid={0}  handle={1}  {2}" -f $parts[1], $parts[2], $parts[4]) -ForegroundColor DarkGray
        }
        'PROC' {
            Write-Host ("scan    pid={0}  handles={1}  named={2}" -f $parts[1], $parts[2], $parts[3]) -ForegroundColor DarkGray
        }
        'QUERY_FAILED' {
            Write-Host ("skip    pid={0}  status={1}" -f $parts[1], $parts[2]) -ForegroundColor DarkGray
        }
        'BUDGET' {
            Write-Warning ("time budget exhausted before pid={0}; raise -MaxSeconds or narrow -ProcessName" -f $parts[2])
        }
        'SUMMARY' {
            Write-Host ''
            Write-Host ("scanned {0} processes ({1} opened, {2} inaccessible), named {3} handles, {4} queries timed out" -f $parts[1], $parts[2], $parts[3], $parts[4], $parts[5])
            if ($parts[6] -eq '0') {
                Write-Host ''
                Write-Host 'No open handle found for this path.'
                Write-Host 'The holder has already exited (the queued delete completes once the last handle'
                Write-Host 'closes), or a filesystem filter rather than a handle is denying the open.'
            } else {
                Write-Host ''
                Write-Host ("Held by {0} process(es): {1}" -f $matchedPids.Count, ($matchedPids -join ', '))
                Write-Host 'An open handle is normal — a file watcher holds one on purpose. It only'
                Write-Host 'becomes a problem when a delete request reaches the object and cannot'
                Write-Host 'complete. If scripts/find-locked-paths.cjs also reports this path as'
                Write-Host 'UNREADABLE, the process above keeps the queued delete pending: close it'
                Write-Host '(for a DSH workspace, quit DeepSeek Harness fully), then restore tracked'
                Write-Host 'content with:  git checkout -- <path>'
            }
        }
    }
}
