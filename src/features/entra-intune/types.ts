// src/features/entra-intune/types.ts

export interface EntraDeviceState {
  azureAdJoined: boolean;
  deviceDisplayName: string;
  deviceId: string;
  domainJoined: boolean;
  enterpriseJoined: boolean;
  joinType: string;
  tenantId: string;
  tenantName: string;
}

export interface EntraUserState {
  azureAdPrt: boolean;
  userPrincipalName: string;
  userWorkplaceJoined: boolean;
  workplaceJoinedAccount: string;
}

export interface IntuneState {
  certExpiry: string;
  certThumbprint: string;
  complianceState: "Compliant" | "Not Compliant" | "Unknown";
  enrolled: boolean;
  isManagedByIntune: boolean;
  lastSyncTime: string;
  mdmAuthority: string;
}

export interface EntraIntuneDiagnostics {
  connectionLogs: string[];
  deviceState: EntraDeviceState;
  intuneState: IntuneState;
  userState: EntraUserState;
}
