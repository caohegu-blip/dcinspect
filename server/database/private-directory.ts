import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, statSync } from 'node:fs';

// On Windows, POSIX mode bits do not set a DACL. The directory is made
// private before any database, photo, or signing key is written to it.
const WINDOWS_DIRECTORY_CHECK = [
  '$ErrorActionPreference = "Stop"',
  '$directory = $env:DCINSPECT_ACL_CHECK_DIRECTORY',
  '$file = $env:DCINSPECT_ACL_CHECK_FILE',
  '$self = [System.Security.Principal.WindowsIdentity]::GetCurrent().User.Value',
  '$trusted = @($self, "S-1-5-18", "S-1-5-32-544", "S-1-3-0")',
  'if ($env:DCINSPECT_ACL_NEW -eq "1") {',
  '  $acl = Get-Acl -LiteralPath $directory',
  '  $acl.SetAccessRuleProtection($true, $false)',
  '  foreach ($sidText in @($self, "S-1-5-18", "S-1-5-32-544")) {',
  '    $sid = [System.Security.Principal.SecurityIdentifier]::new($sidText)',
  '    $rule = [System.Security.AccessControl.FileSystemAccessRule]::new($sid, [System.Security.AccessControl.FileSystemRights]::FullControl, [System.Security.AccessControl.InheritanceFlags]::ContainerInherit -bor [System.Security.AccessControl.InheritanceFlags]::ObjectInherit, [System.Security.AccessControl.PropagationFlags]::None, [System.Security.AccessControl.AccessControlType]::Allow)',
  '    $acl.AddAccessRule($rule)',
  '  }',
  '  Set-Acl -LiteralPath $directory -AclObject $acl',
  '}',
  '$paths = @($directory)',
  'if ($file -and (Test-Path -LiteralPath $file)) { $paths += $file }',
  'foreach ($path in $paths) {',
  '  $acl = Get-Acl -LiteralPath $path',
  '  foreach ($rule in $acl.Access) {',
  '    if ($rule.AccessControlType -ne "Allow") { continue }',
  '    $sid = $rule.IdentityReference.Translate([System.Security.Principal.SecurityIdentifier]).Value',
  '    if (($trusted -notcontains $sid) -and (($rule.FileSystemRights -band [System.Security.AccessControl.FileSystemRights]::ReadData) -ne 0)) { exit 2 }',
  '  }',
  '}',
  'exit 0',
].join('; ');

export function ensurePrivateDataDirectory(directory: string, additionalFile?: string): void {
  const existed = existsSync(directory);
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  if (process.platform === 'win32') {
    try {
      execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', WINDOWS_DIRECTORY_CHECK], {
        env: {
          ...process.env,
          DCINSPECT_ACL_CHECK_DIRECTORY: directory,
          DCINSPECT_ACL_CHECK_FILE: additionalFile ?? '',
          DCINSPECT_ACL_NEW: existed ? '0' : '1',
        },
        windowsHide: true,
        timeout: 10_000,
        stdio: 'ignore',
      });
    } catch {
      throw new Error('Local data directory or file has unsafe Windows ACL permissions.');
    }
  } else if ((statSync(directory).mode & 0o077) !== 0) {
    throw new Error('Local data directory must be accessible only to its owner.');
  }
}
