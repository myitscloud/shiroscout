# Skill: Network Connectivity Troubleshooting

**Domain**: Windows Network Administration
**Category**: Diagnostics
**Triggers**: "no internet", "can't connect to server", "network down", "DNS not working", "slow network", "can't ping"

## Purpose
Systematically diagnose network connectivity issues on a Windows PC. Follow the OSI model from bottom up — physical → IP → DNS → application.

## Diagnostic Process

### Phase 1: Physical / Adapter Layer

1. **Check network adapter status**
   ```powershell
   Get-NetAdapter | Select-Object Name, Status, LinkSpeed, InterfaceDescription
   ```
   - Status: Up means the link is active; Disabled means adapter is off
   - If LinkSpeed is blank or "0 bps", the cable might be unplugged or the port is dead

2. **Check if adapter has an IP**
   ```powershell
   Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.InterfaceAlias -notlike "*Loopback*" } | Select-Object InterfaceAlias, IPAddress, PrefixLength
   ```
   - APIPA address (169.254.x.x) = DHCP failed, no network connectivity
   - Missing IP = adapter not configured

### Phase 2: IP / Routing Layer

3. **Check default gateway**
   ```powershell
   Get-NetRoute -DestinationPrefix "0.0.0.0/0" | Select-Object NextHop, InterfaceAlias, RouteMetric
   ```
   - No default route = can't reach internet
   - Multiple default routes with similar metrics = routing conflict

4. **Test gateway reachability**
   ```powershell
   Test-Connection -ComputerName <GatewayIP> -Count 2
   ```
   - If gateway is unreachable, issue is local network (cable, switch, VLAN)
   - If gateway IS reachable but internet isn't, issue is upstream

5. **Test internet reachability**
   ```powershell
   Test-Connection -ComputerName 8.8.8.8 -Count 2
   ```
   - 8.8.8.8 = Google DNS, reliable internet test target
   - If ping succeeds but web browsing doesn't work, issue is DNS or HTTP proxy

### Phase 3: DNS Layer

6. **Check DNS server configuration**
   ```powershell
   Get-DnsClientServerAddress -AddressFamily IPv4 | Where-Object { $_.ServerAddresses.Count -gt 0 } | Select-Object InterfaceAlias, ServerAddresses
   ```

7. **Test DNS resolution**
   ```powershell
   Resolve-DnsName google.com -Type A
   ```
   - If resolution fails but ping to 8.8.8.8 works = pure DNS issue
   - Try alternative DNS: `Resolve-DnsName google.com -Server 8.8.8.8`

8. **Clear DNS cache if needed**
   ```powershell
   Clear-DnsClientCache
   ```
   - Only do this if DNS was working and suddenly stopped

### Phase 4: Application / Protocol Layer

9. **Check if a specific port is open**
   ```powershell
   Test-NetConnection -ComputerName <hostname> -Port 443
   ```
   - Use this for specific service connectivity (HTTPS=443, RDP=3389, SMB=445)
   - `TcpTestSucceeded: False` = port is blocked by firewall or service isn't listening

10. **Check Windows Firewall status**
    ```powershell
    Get-NetFirewallProfile | Select-Object Name, Enabled
    ```
    - Profile names: Domain, Private, Public
    - Windows Firewall blocking a port is the #1 cause of "I can ping but can't connect"

11. **Check proxy settings**
    ```powershell
    Get-ItemProperty -Path "HKCU:\Software\Microsoft\Windows\CurrentVersion\Internet Settings" | Select-Object ProxyEnable, ProxyServer
    ```
    - If ProxyEnable=1, the system routes through a proxy — check if the proxy is reachable

### Phase 5: Performance Issues

12. **Check for packet loss**
    ```powershell
    Test-Connection -ComputerName <target> -Count 20 | Select-Object -Property @{N='Loss';E={100 - ($_.Count / 20 * 100)}}
    ```
    - >5% packet loss to gateway = local network issue (bad cable, Wi-Fi interference, switch problem)
    - >5% packet loss to internet but not gateway = ISP issue

13. **Trace route to identify slow hops**
    ```powershell
    Test-NetConnection -ComputerName <target> -TraceRoute
    ```
    - Nodes with `* * *` are routers that don't respond to ICMP (normal)
    - Nodes with >100ms consistently = bottleneck

## Common Issues & Quick Fixes

| Symptom | Diagnosis | Fix |
|---------|-----------|-----|
| Adapter shows "Disabled" | User or policy disabled it | `Enable-NetAdapter -Name "<name>"` |
| IP is 169.254.x.x (APIPA) | DHCP server unreachable | `ipconfig /renew` or check DHCP service |
| Can ping 8.8.8.8 but not google.com | DNS failure | `ipconfig /flushdns` then check DNS servers |
| "Unidentified network" | No gateway or DNS | Check router/DHCP; set static IP as workaround |
| Wi-Fi connects but no internet | Captive portal or ISP issue | Check browser redirect; restart router |
| RDP can't connect (port 3389) | Firewall or RDP disabled | Check firewall; enable RDP in System Properties |
| Slow file transfers (SMB) | Network congestion or SMB version | Force SMB3: `Set-SmbClientConfiguration -EnableSMB2Protocol $false` |

## When to Escalate
- Physical network infrastructure issues (switches, routers, VLANs)
- ISP-reported outages (check ISP status page first)
- VPN connectivity issues requiring firewall rule changes
- Certificate errors on internal sites (PKI infrastructure issue)
- Wireless spectrum interference requiring site survey