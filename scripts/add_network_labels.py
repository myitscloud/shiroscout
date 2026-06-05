"""Add instructional labels above input fields in network.tsx."""
import os

path = r"c:\Powershell-React-Material-Dashboard\shiroscout\src\features\network\network.tsx"

with open(path, "r", encoding="utf-8") as f:
    c = f.read()

# Label for Ping Target input (above the flex input row with "IP or hostname" placeholder)
old_ping_row = '<div style={{ display: "flex", gap: 6, marginBottom: 5 }}>'
ping_label_html = '<div style={{ marginBottom: 4 }}>\n            <span style={{ fontSize: 10, color: ss.textMuted, fontWeight: 500 }}>Enter IP or hostname to ping:</span>\n          </div>\n          <div style={{ display: "flex", gap: 6, marginBottom: 5 }}>'

# Only replace the FIRST occurrence (the ping section comes first)
if old_ping_row in c:
    c = c.replace(old_ping_row, ping_label_html, 1)
    print("[label] Ping Target input")

# Now find the SECOND occurrence for DNS Lookup (after the ping section was already replaced)
# Find the next occurrence of the original pattern
first_idx = c.find(ping_label_html)
# Skip past that and find the next flex row (which is the DNS lookup input section)
search_from = first_idx + len(ping_label_html)
dns_row_idx = c.find(old_ping_row, search_from)
if dns_row_idx != -1:
    dns_label_html = '<div style={{ marginBottom: 4 }}>\n            <span style={{ fontSize: 10, color: ss.textMuted, fontWeight: 500 }}>Enter website to resolve:</span>\n          </div>\n          <div style={{ display: "flex", gap: 6, marginBottom: 5 }}>'
    c = c[:dns_row_idx] + dns_label_html + c[dns_row_idx + len(old_ping_row):]
    print("[label] DNS Lookup input")

with open(path, "w", encoding="utf-8", newline="\n") as f:
    f.write(c)

print("\nDone. Network page updated with input labels.")