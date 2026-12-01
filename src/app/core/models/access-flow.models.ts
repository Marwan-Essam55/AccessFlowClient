export type AccessFlowRole = 'Employee' | 'Manager' | 'IT' | (string & {});

export interface LoginRequest {
  email: string;
  password: string;
}

export interface LoginResponse {
  token?: string;
  accessToken?: string;
  expiresAtUtc?: string;
}

export interface CurrentUser {
  userId: number;
  email: string;
  displayName: string;
  roles: AccessFlowRole[];
  expiresAtUtc?: string;
}

export interface CatalogPermissionDto {
  permissionId: number;
  operation: string;
}

export interface CatalogResourceDto {
  resourceId: number;
  code: string;
  name: string;
  permissions: CatalogPermissionDto[];
}

export interface CatalogCategoryDto {
  categoryId: number;
  name: string;
  resources: CatalogResourceDto[];
}

export interface CreateAccessRequestDto {
  permissionId: number;
  reason: string;
  requestedDurationDays: number;
}

export interface DecisionRequestDto {
  approve: boolean;
}

export type AccessRequestStatus = 'Pending' | 'Approved' | 'Rejected' | (string & {});

export type AccessRequestStage =
  | 'PendingManager'
  | 'PendingIT'
  | 'Provisioned'
  | 'Rejected'
  | (string & {});

export interface AccessRequestResponseDto {
  requestId: number;
  status: AccessRequestStatus;
  stage: AccessRequestStage;
  reason: string;
  requestedDurationDays: number;
  requestedAtUtc: string;
  requesterId: number;
  requesterName: string;
  permissionId: number;
  resourceName: string;
  operation: string;
  decidedByName?: string | null;
  decidedAtUtc?: string | null;
  isActivated: boolean;
  grantId?: number | null;
  grantStartsAtUtc?: string | null;
  grantExpiresAtUtc?: string | null;
}

export interface AccessGrantResponseDto {
  grantId: number;
  requestId: number;
  userId: number;
  userName: string;
  permissionId: number;
  resourceCode: string;
  resourceName: string;
  operation: string;
  activatedByName: string;
  startsAtUtc: string;
  expiresAtUtc: string;
  isActive: boolean;
}

export interface ComplaintRecordDto {
  ticketId: string;
  customer: string;
  status: string;
}

export interface ComplaintsReportDto {
  report: string;
  generatedAtUtc: string;
  records: ComplaintRecordDto[];
}

export const AUDIT_EVENT_TYPES = [
  'RequestCreated',
  'ManagerApproved',
  'ManagerRejected',
  'ItProvisioned',
  'ItRejected',
  'GrantRevoked',
] as const;

export type AuditEventType = (typeof AUDIT_EVENT_TYPES)[number];

export interface AuditEventDto {
  auditEventId: number;
  requestId: number;
  eventType: AuditEventType | (string & {});
  occurredAtUtc: string;
  actorUserId: number;
  actorName: string;
  requesterName: string;
  resourceName: string;
  operation: string;
}

export interface AuditEventsPageDto {
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
  items: AuditEventDto[];
}

export interface AuditEventFilter {
  requestId?: number | null;
  eventType?: string;
  page?: number;
  pageSize?: number;
}

export interface SignalRNotification<T = unknown> {
  type: string;
  message: string;
  data?: T;
  timestampUtc: string;
}

export interface NotificationItem extends SignalRNotification {
  id: string;
  read: boolean;
  route?: string;
  requestId?: number;
  grantId?: number;
  source?: 'live' | 'hydrated';
}
