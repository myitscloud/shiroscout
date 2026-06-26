import { useCallback, useMemo, useState } from "react";
import { useEnvironment } from "@/features/environment/use-environment";
import { ss } from "@/features/shell/theme";
import { useSortable } from "@/hooks/useSortable";
import { exportToCsv } from "@/lib/export-utils";
import { useConfirm } from "@/components/common/ConfirmDialog";
import {
  adDisableUser,
  adEnableUser,
  adGetUserProperties,
  adResetPassword,
  adSearchUsers,
  adUnlockUser,
} from "@/lib/tauri-commands";
import type { ActionState, ADUser } from "./ad-users-types";
import { AD_USERS, filterUsers, mapADSearchResults } from "./ad-users-utils";
import { AdSearchBar } from "./components/AdSearchBar";
import { UserTable } from "./components/UserTable";

export default function ADUsers() {
  const { env, addLog } = useEnvironment();
  const [users, setUsers] = useState<ADUser[]>(AD_USERS);
  const [actionMap, setActionMap] = useState<
    Record<string, Record<string, ActionState>>
  >({});
  const [search, setSearch] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [adSearch, setAdSearch] = useState("");
  const [searching, setSearching] = useState(false);

  const filtered = useMemo(() => filterUsers(users, search), [users, search]);

  const { sorted, sortBy, toggleSort, indicator } = useSortable(
    filtered,
    "samAccount",
    "asc"
  );
  
  const confirm = useConfirm();

  const setAction = useCallback(
    (sam: string, action: string, state: ActionState) => {
      setActionMap((p) => ({
        ...p,
        [sam]: { ...(p[sam] ?? {}), [action]: state },
      }));
    },
    []
  );

  const runAction = useCallback(
    async (user: ADUser, action: string) => {
      if (["disable", "resetpwd"].includes(action)) {
        const confirmed = await confirm({
          title: "Confirm Action",
          message: `Are you sure you want to ${action === "resetpwd" ? "reset the password for" : "disable"} ${user.samAccount}?`,
          confirmLabel: "Proceed",
          severity: "error",
          destructiveLabel: "Destructive Action",
        });
        if (!confirmed) return;
      }

      setAction(user.samAccount, action, "running");
      addLog("log-info", `[AD] ${action} ${user.samAccount}...`);
      try {
        switch (action) {
          case "unlock":
            await adUnlockUser(user.samAccount);
            setUsers((p) =>
              p.map((u) =>
                u.samAccount === user.samAccount ? { ...u, locked: false } : u
              )
            );
            break;
          case "enable":
            await adEnableUser(user.samAccount);
            setUsers((p) =>
              p.map((u) =>
                u.samAccount === user.samAccount ? { ...u, enabled: true } : u
              )
            );
            break;
          case "disable":
            await adDisableUser(user.samAccount);
            setUsers((p) =>
              p.map((u) =>
                u.samAccount === user.samAccount ? { ...u, enabled: false } : u
              )
            );
            break;
          case "resetpwd":
            await adResetPassword(user.samAccount, "TempPass123!");
            break;
          case "props": {
            const props = await adGetUserProperties(user.samAccount);
            addLog(
              "log-info",
              `[AD] Properties for ${user.samAccount}:\n${props}`
            );
            break;
          }
        }
        setAction(user.samAccount, action, "done");
        addLog("log-ok", `[OK] AD: ${user.samAccount} — ${action} completed`);
      } catch (e) {
        setAction(user.samAccount, action, "error");
        addLog("log-err", `[ERR] AD ${action} failed: ${String(e)}`);
      }
      setTimeout(() => setAction(user.samAccount, action, "idle"), 4000);
    },
    [addLog, setAction]
  );

  async function handleADSearch() {
    if (!adSearch.trim()) {
      return;
    }
    setSearching(true);
    addLog("log-info", `[AD] Searching Active Directory for: ${adSearch}...`);
    try {
      const results = await adSearchUsers(adSearch.trim(), 50);
      const parsed = mapADSearchResults(results);
      setUsers(parsed);
      addLog(
        "log-ok",
        `[OK] AD search: ${parsed.length} user(s) found for "${adSearch}"`
      );
    } catch (e) {
      addLog("log-err", `[ERR] AD search failed: ${String(e)}`);
    }
    setSearching(false);
  }

  return (
    <div style={{ fontFamily: ss.fontUI, color: ss.textPrimary }}>
      <style>{"@keyframes ss-spin { to { transform: rotate(360deg) } }"}</style>

      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: 14,
        }}
      >
        <div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              fontSize: 15,
              fontWeight: 600,
            }}
          >
            <svg
              fill="none"
              height="18"
              stroke={ss.accentBlue}
              strokeWidth="2"
              viewBox="0 0 24 24"
              width="18"
            >
              <path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2" />
              <circle cx="12" cy="7" r="4" />
              <path d="M16 3.13a4 4 0 010 7.75" />
            </svg>
            AD Users — {env.domainName}
            <span
              style={{
                fontSize: 10,
                padding: "2px 7px",
                borderRadius: 10,
                background: ss.accentBlueBg,
                color: ss.accentBlue,
                fontFamily: ss.fontMono,
                fontWeight: 600,
              }}
            >
              AD
            </span>
          </div>
          <div style={{ fontSize: 12, color: ss.textMuted, marginTop: 1 }}>
            Active Directory user management — unlock, disable, reset passwords,
            group membership
          </div>
        </div>
      </div>

      <AdSearchBar
        adSearch={adSearch}
        onAdSearchChange={setAdSearch}
        onSearch={handleADSearch}
        searching={searching}
      />

      <div
        style={{
          display: "flex",
          justifyContent: "flex-end",
          marginBottom: 8,
          gap: 8,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 6,
            background: ss.bgRaised,
            border: `1px solid ${ss.border}`,
            borderRadius: 6,
            padding: "0 10px",
            height: 28,
          }}
        >
          <svg
            fill="none"
            height="11"
            stroke={ss.textMuted}
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="11"
          >
            <circle cx="11" cy="11" r="8" />
            <line x1="21" x2="16.65" y1="21" y2="16.65" />
          </svg>
          <input
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter table..."
            style={{
              background: "none",
              border: "none",
              outline: "none",
              fontFamily: ss.fontUI,
              fontSize: 11,
              color: ss.textPrimary,
              width: 160,
            }}
            value={search}
          />
        </div>
        <button
          onClick={() =>
            exportToCsv(
              filtered.map((u) => ({
                "SAM Account": u.samAccount,
                "Display Name": u.displayName,
                Email: u.email,
                Department: u.department,
                Title: u.title,
                Enabled: u.enabled ? "Yes" : "No",
                Locked: u.locked ? "Yes" : "No",
                "Password Expired": u.passwordExpired ? "Yes" : "No",
                "Last Logon": u.lastLogon,
                Groups: u.groups.join("; "),
                OU: u.ou,
              })),
              "ad-users.csv"
            )
          }
          style={{
            padding: "5px 10px",
            fontSize: 10,
            fontFamily: ss.fontUI,
            background: ss.bgRaised,
            border: `1px solid ${ss.border}`,
            borderRadius: 5,
            color: ss.textSecondary,
            cursor: "pointer",
          }}
          title="Export as CSV"
        >
          Export CSV
        </button>
      </div>

      <UserTable
        actionMap={actionMap}
        expanded={expanded}
        indicator={indicator}
        onExpand={setExpanded}
        onRunAction={runAction}
        sortBy={sortBy}
        toggleSort={toggleSort}
        users={sorted}
      />
    </div>
  );
}
