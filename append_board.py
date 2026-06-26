import sys
bt = chr(96)
dollar = chr(36)
content = ""
content += "// ─── Ticket Card ────────────────────────────────────────────────\n"
content += "function TicketCard({\n"
content += "  ticket,\n"
content += "  onUpdated,\n"
content += "}: {
  ticket: EscalationTicket;
  onUpdated: () =;
}) {
"
print("base")
