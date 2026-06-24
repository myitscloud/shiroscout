// src/features/entra-intune/types.ts

export interface EntraDeviceState {
  azureAdJoined: boolean;
  enterpriseJoined: boolean;
  domainJoined: boolean;
  deviceId: string;
  tenantId: string;
  tenantName: string;
  joinType: string;
  deviceDisplayName: string;
}

export interface EntraUserState {
  userPrincipalName: string;
  azureAdPrt: boolean;
  userWorkplaceJoined: boolean;
  workplaceJoinedAccount: string;
}

export interface IntuneState {
  enrolled: boolean;
  lastSyncTime: string;
  mdmAuthority: string;
  complianceState: "Compliant" | "Not Compliant" | "Unknown";
  certExpiry: string;
  certThumbprint: string;
  isManagedByIntune: boolean;
}

export interface EntraIntuneDiagnostics {
  deviceState: EntraDeviceState;
  userState: EntraUserState;
  intuneState: IntuneState;
  connectionLogs: string[];
}
