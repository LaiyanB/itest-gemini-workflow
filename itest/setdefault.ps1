$code = @"
using System;
using System.Runtime.InteropServices;
[Guid("F8679F50-850A-41CF-9C72-430F290290C8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IPolicyConfig {
  int GetMixFormat(string id, IntPtr f);
  int GetDeviceFormat(string id, int def, IntPtr f);
  int ResetDeviceFormat(string id);
  int SetDeviceFormat(string id, IntPtr a, IntPtr b);
  int GetProcessingPeriod(string id, int def, IntPtr a, IntPtr b);
  int SetProcessingPeriod(string id, IntPtr p);
  int GetShareMode(string id, IntPtr m);
  int SetShareMode(string id, IntPtr m);
  int GetPropertyValue(string id, int store, IntPtr key, IntPtr val);
  int SetPropertyValue(string id, int store, IntPtr key, IntPtr val);
  int SetDefaultEndpoint(string id, int role);
  int SetEndpointVisibility(string id, int vis);
}
[ComImport, Guid("870AF99C-171D-4F9E-AF0D-E63DF40C2BC9")]
class PolicyConfigClient {}
public class AudioDefault {
  public static int Set(string id, int role) {
    var pc = (IPolicyConfig)new PolicyConfigClient();
    return pc.SetDefaultEndpoint(id, role);
  }
}
"@
Add-Type -TypeDefinition $code
$render = "{0.0.0.00000000}.{EB273A8A-1637-4365-B120-B5E0A198B60F}"
$capture = "{0.0.1.00000000}.{01E5E188-4B56-4CEC-B118-3D5189AF5F76}"
foreach ($role in 0,1,2) {
  Write-Output "render role $role -> $([AudioDefault]::Set($render,$role))"
  Write-Output "capture role $role -> $([AudioDefault]::Set($capture,$role))"
}
