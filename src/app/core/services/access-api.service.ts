import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  AccessGrantResponseDto,
  AccessRequestResponseDto,
  AuditEventFilter,
  AuditEventsPageDto,
  CatalogCategoryDto,
  CatalogPermissionDto,
  CatalogResourceDto,
  ComplaintsReportDto,
  CreateAccessRequestDto,
  DecisionRequestDto,
} from '../models/access-flow.models';

@Injectable({
  providedIn: 'root',
})
export class AccessApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiBaseUrl.replace(/\/+$/, '');

  getCatalog(): Observable<CatalogCategoryDto[]> {
    return this.http.get<unknown[]>(`${this.baseUrl}/api/Resources/catalog`).pipe(
      map((categories) => (Array.isArray(categories) ? categories : []).map((c) => this.normalizeCategory(c)))
    );
  }

  createAccessRequest(payload: CreateAccessRequestDto): Observable<AccessRequestResponseDto> {
    return this.http.post<AccessRequestResponseDto>(`${this.baseUrl}/api/access-requests`, payload);
  }

  getMyAccessRequests(): Observable<AccessRequestResponseDto[]> {
    return this.http.get<AccessRequestResponseDto[]>(`${this.baseUrl}/api/access-requests/my`);
  }

  getPendingManagerRequests(): Observable<AccessRequestResponseDto[]> {
    return this.http.get<AccessRequestResponseDto[]>(
      `${this.baseUrl}/api/access-requests/pending-manager`
    );
  }

  submitManagerDecision(requestId: number, approve: boolean): Observable<AccessRequestResponseDto> {
    const body: DecisionRequestDto = { approve };
    return this.http.post<AccessRequestResponseDto>(
      `${this.baseUrl}/api/access-requests/${requestId}/manager-decision`,
      body
    );
  }

  getPendingItRequests(): Observable<AccessRequestResponseDto[]> {
    return this.http.get<AccessRequestResponseDto[]>(
      `${this.baseUrl}/api/access-requests/pending-it`
    );
  }

  submitItDecision(requestId: number, approve: boolean): Observable<AccessRequestResponseDto> {
    const body: DecisionRequestDto = { approve };
    return this.http.post<AccessRequestResponseDto>(
      `${this.baseUrl}/api/access-requests/${requestId}/it-decision`,
      body
    );
  }

  getMyAccessGrants(): Observable<AccessGrantResponseDto[]> {
    return this.http.get<AccessGrantResponseDto[]>(`${this.baseUrl}/api/access-grants/my`);
  }

  getActiveGrants(): Observable<AccessGrantResponseDto[]> {
    return this.http.get<AccessGrantResponseDto[]>(`${this.baseUrl}/api/access-grants/active`);
  }

  revokeGrant(grantId: number): Observable<AccessGrantResponseDto> {
    return this.http.post<AccessGrantResponseDto>(
      `${this.baseUrl}/api/access-grants/${grantId}/revoke`,
      {}
    );
  }

  getComplaintsReport(): Observable<ComplaintsReportDto> {
    return this.http.get<ComplaintsReportDto>(`${this.baseUrl}/api/reports/complaints`);
  }

  getAuditEvents(filter: AuditEventFilter = {}): Observable<AuditEventsPageDto> {
    let params = new HttpParams()
      .set('page', String(filter.page ?? 1))
      .set('pageSize', String(filter.pageSize ?? 20));

    if (filter.requestId != null && !Number.isNaN(filter.requestId)) {
      params = params.set('requestId', String(filter.requestId));
    }

    if (filter.eventType && filter.eventType.trim().length > 0) {
      params = params.set('eventType', filter.eventType.trim());
    }

    return this.http.get<AuditEventsPageDto>(`${this.baseUrl}/api/audit-events`, { params });
  }

  private normalizeCategory(raw: unknown): CatalogCategoryDto {
    const rec = this.asRecord(raw);
    const rawResources = rec['resources'];
    const resources = Array.isArray(rawResources)
      ? rawResources.map((r) => this.normalizeResource(r))
      : [];

    return {
      categoryId: this.readNumber(rec['categoryId'] ?? rec['id']),
      name: this.readString(rec['name'] ?? rec['categoryName'], 'General'),
      resources,
    };
  }

  private normalizeResource(raw: unknown): CatalogResourceDto {
    const rec = this.asRecord(raw);
    const rawPermissions = rec['permissions'];
    const permissions = Array.isArray(rawPermissions)
      ? rawPermissions.map((p) => this.normalizePermission(p))
      : [];

    return {
      resourceId: this.readNumber(rec['resourceId'] ?? rec['id']),
      code: this.readString(rec['code'] ?? rec['resourceCode'], 'unknown-resource'),
      name: this.readString(rec['name'] ?? rec['resourceName'], 'Unnamed Resource'),
      permissions,
    };
  }

  private normalizePermission(raw: unknown): CatalogPermissionDto {
    const rec = this.asRecord(raw);
    return {
      permissionId: this.readNumber(rec['permissionId'] ?? rec['id']),
      operation: this.readString(rec['operation'] ?? rec['name'], 'Access'),
    };
  }

  private asRecord(value: unknown): Record<string, unknown> {
    return value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  }

  private readNumber(value: unknown): number {
    if (typeof value === 'number' && !Number.isNaN(value)) {
      return value;
    }
    if (typeof value === 'string' && value.trim().length > 0 && !Number.isNaN(Number(value))) {
      return Number(value);
    }
    return 0;
  }

  private readString(value: unknown, fallback: string): string {
    return typeof value === 'string' && value.trim().length > 0 ? value.trim() : fallback;
  }
}
