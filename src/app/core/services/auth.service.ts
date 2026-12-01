import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, catchError, map, of, switchMap, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  AccessFlowRole,
  CurrentUser,
  LoginRequest,
  LoginResponse,
} from '../models/access-flow.models';
import { SignalRService } from './signalr.service';
import { ToastService } from './toast.service';

const TOKEN_STORAGE_KEY = 'accessflow_token';
const EXPIRES_STORAGE_KEY = 'accessflow_expires_at';

const CLAIM_NAME_ID = 'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier';
const CLAIM_EMAIL = 'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/emailaddress';
const CLAIM_NAME = 'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/name';
const CLAIM_ROLE = 'http://schemas.microsoft.com/ws/2008/06/identity/claims/role';

@Injectable({
  providedIn: 'root',
})
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly signalrService = inject(SignalRService);
  private readonly toastService = inject(ToastService);

  private readonly baseUrl = environment.apiBaseUrl.replace(/\/+$/, '');

  private readonly _token = signal<string | null>(null);
  private readonly _currentUser = signal<CurrentUser | null>(null);

  readonly token = this._token.asReadonly();
  readonly currentUser = this._currentUser.asReadonly();
  readonly userRoles = computed(() => this._currentUser()?.roles ?? []);
  readonly primaryRole = computed<AccessFlowRole | null>(() => this.userRoles()[0] ?? null);
  readonly isAuthenticated = computed(
    () => Boolean(this._token()) && Boolean(this._currentUser()) && !this.isSessionExpired()
  );

  constructor() {
    this.restoreSession();
  }

  getToken(): string | null {
    return this._token();
  }

  hasRole(role: string): boolean {
    const target = role.toLowerCase();
    return this.userRoles().some((r) => r.toLowerCase() === target);
  }

  hasAnyRole(allowedRoles: string[]): boolean {
    if (allowedRoles.length === 0) {
      return true;
    }
    return allowedRoles.some((role) => this.hasRole(role));
  }

  getDefaultRoute(): string {
    if (this.hasRole('IT')) {
      return '/it/console';
    }
    if (this.hasRole('Manager')) {
      return '/manager/approvals';
    }
    return '/catalog';
  }

  login(credentials: LoginRequest): Observable<CurrentUser> {
    return this.http.post<LoginResponse>(`${this.baseUrl}/api/Auth/login`, credentials).pipe(
      switchMap((res) => {
        const token = res.token ?? res.accessToken;
        if (!token) {
          throw new Error('Authentication response did not contain a bearer token.');
        }

        // Clear any prior user's notifications before establishing the new session.
        this.signalrService.clearNotifications();
        this.persistToken(token, res.expiresAtUtc);

        const decodedUser = this.buildUserFromJwt(token, res.expiresAtUtc, credentials.email);
        this._currentUser.set(decodedUser);

        return this.fetchMe(decodedUser).pipe(
          tap((resolvedUser) => {
            this._currentUser.set(resolvedUser);
            void this.signalrService.start(() => this.getToken());
          })
        );
      })
    );
  }

  fetchMe(fallbackUser?: CurrentUser | null): Observable<CurrentUser> {
    return this.http.get<unknown>(`${this.baseUrl}/api/Auth/me`).pipe(
      map((raw) => {
        const baseFallback =
          fallbackUser ??
          this._currentUser() ??
          (this._token() ? this.buildUserFromJwt(this._token()!, undefined) : null);
        const merged = this.normalizeUserPayload(raw, baseFallback);
        this._currentUser.set(merged);
        return merged;
      }),
      catchError(() => {
        const existing = fallbackUser ?? this._currentUser();
        if (existing) {
          return of(existing);
        }
        return of({
          userId: 0,
          email: '',
          displayName: 'Authenticated User',
          roles: [],
        });
      })
    );
  }

  logout(expired = false): void {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    localStorage.removeItem(EXPIRES_STORAGE_KEY);
    this._token.set(null);
    this._currentUser.set(null);
    void this.signalrService.stop(true);

    if (expired) {
      this.toastService.warning('Your session expired. Please sign in again.', 'Session Expired');
    }

    void this.router.navigate(['/login']);
  }

  private restoreSession(): void {
    const storedToken = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (!storedToken) {
      return;
    }

    const storedExpires = localStorage.getItem(EXPIRES_STORAGE_KEY) ?? undefined;
    if (this.isTokenExpired(storedToken, storedExpires)) {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
      localStorage.removeItem(EXPIRES_STORAGE_KEY);
      return;
    }

    this._token.set(storedToken);
    const decodedUser = this.buildUserFromJwt(storedToken, storedExpires);
    this._currentUser.set(decodedUser);

    // Defer HTTP / SignalR calls until after DI finishes constructing AuthService.
    queueMicrotask(() => {
      if (!this._token()) {
        return;
      }
      this.fetchMe(decodedUser).subscribe();
      void this.signalrService.start(() => this.getToken());
    });
  }

  private persistToken(token: string, expiresAtUtc?: string): void {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
    if (expiresAtUtc) {
      localStorage.setItem(EXPIRES_STORAGE_KEY, expiresAtUtc);
    } else {
      localStorage.removeItem(EXPIRES_STORAGE_KEY);
    }
    this._token.set(token);
  }

  private isSessionExpired(): boolean {
    const token = this._token();
    if (!token) {
      return true;
    }
    return this.isTokenExpired(token, this._currentUser()?.expiresAtUtc);
  }

  private isTokenExpired(token: string, expiresAtUtc?: string): boolean {
    const payload = this.decodeJwtPayload(token);
    const expClaim = payload ? payload['exp'] : undefined;
    if (typeof expClaim === 'number') {
      return Date.now() >= expClaim * 1000;
    }

    if (expiresAtUtc) {
      const parsed = Date.parse(expiresAtUtc);
      if (!Number.isNaN(parsed)) {
        return Date.now() >= parsed;
      }
    }

    return false;
  }

  private buildUserFromJwt(
    token: string,
    expiresAtUtc?: string,
    fallbackEmail = ''
  ): CurrentUser {
    const payload = this.decodeJwtPayload(token) ?? {};
    const expClaim = payload['exp'];
    const resolvedExpires =
      expiresAtUtc ??
      (typeof expClaim === 'number' ? new Date(expClaim * 1000).toISOString() : undefined);

    return this.normalizeUserPayload(payload, {
      userId: 0,
      email: fallbackEmail,
      displayName: fallbackEmail ? fallbackEmail.split('@')[0] : 'User',
      roles: [],
      expiresAtUtc: resolvedExpires,
    });
  }

  private normalizeUserPayload(raw: unknown, fallback: CurrentUser | null): CurrentUser {
    const rec = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};

    const rawId =
      rec['userId'] ??
      rec['id'] ??
      rec['sub'] ??
      rec['nameid'] ??
      rec[CLAIM_NAME_ID];
    const parsedId =
      typeof rawId === 'number'
        ? rawId
        : typeof rawId === 'string' && rawId.trim().length > 0 && !Number.isNaN(Number(rawId))
          ? Number(rawId)
          : (fallback?.userId ?? 0);

    const email =
      this.pickString(rec['email'], rec[CLAIM_EMAIL], rec['unique_name']) ??
      fallback?.email ??
      '';

    const displayName =
      this.pickString(
        rec['displayName'],
        rec['name'],
        rec[CLAIM_NAME],
        rec['fullName'],
        rec['given_name']
      ) ??
      (email ? email.split('@')[0] : fallback?.displayName ?? 'User');

    const extractedRoles = this.extractRoles(rec);
    const roles = extractedRoles.length > 0 ? extractedRoles : (fallback?.roles ?? []);

    const expiresAtUtc =
      this.pickString(rec['expiresAtUtc']) ?? fallback?.expiresAtUtc;

    return {
      userId: parsedId,
      email,
      displayName,
      roles,
      expiresAtUtc,
    };
  }

  private extractRoles(rec: Record<string, unknown>): AccessFlowRole[] {
    const candidates = [rec['roles'], rec['role'], rec[CLAIM_ROLE]];
    const roles: AccessFlowRole[] = [];

    for (const candidate of candidates) {
      if (Array.isArray(candidate)) {
        for (const item of candidate) {
          if (typeof item === 'string' && item.trim().length > 0) {
            roles.push(item.trim());
          }
        }
      } else if (typeof candidate === 'string' && candidate.trim().length > 0) {
        roles.push(candidate.trim());
      }
    }

    return Array.from(new Set(roles));
  }

  private pickString(...values: unknown[]): string | undefined {
    for (const val of values) {
      if (typeof val === 'string' && val.trim().length > 0) {
        return val.trim();
      }
    }
    return undefined;
  }

  private decodeJwtPayload(token: string): Record<string, unknown> | null {
    try {
      const parts = token.split('.');
      if (parts.length < 2) {
        return null;
      }

      const base64Url = parts[1];
      const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
      const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');

      const binary = atob(padded);
      const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
      const json = new TextDecoder().decode(bytes);
      const parsed: unknown = JSON.parse(json);

      return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
    } catch {
      return null;
    }
  }
}
