import { Injectable, computed, inject, signal } from '@angular/core';
import {
  HubConnection,
  HubConnectionBuilder,
  HubConnectionState,
  LogLevel,
} from '@microsoft/signalr';
import { Subject } from 'rxjs';
import { environment } from '../../../environments/environment';
import { NotificationItem, SignalRNotification } from '../models/access-flow.models';
import { ToastService, ToastType } from './toast.service';

export type SignalRConnectionState = 'Disconnected' | 'Connecting' | 'Connected' | 'Reconnecting';

export type HydratedAlertInput = Omit<NotificationItem, 'id' | 'read'>;

@Injectable({
  providedIn: 'root',
})
export class SignalRService {
  private readonly toastService = inject(ToastService);

  private connection: HubConnection | null = null;
  private tokenProvider: (() => string | null) | null = null;
  private generation = 0;

  readonly connectionState = signal<SignalRConnectionState>('Disconnected');
  readonly notifications = signal<NotificationItem[]>([]);
  readonly unreadCount = computed(() => this.notifications().filter((n) => !n.read).length);

  /** Emits each incoming SignalR notification so feature views can reactively refresh data. */
  readonly liveEvent$ = new Subject<SignalRNotification>();

  async start(tokenProvider: () => string | null): Promise<void> {
    this.tokenProvider = tokenProvider;
    const token = tokenProvider();
    if (!token) {
      await this.stop();
      return;
    }

    const currentGen = ++this.generation;

    if (this.connection) {
      await this.disposeConnection(this.connection);
      this.connection = null;
    }

    if (currentGen !== this.generation) {
      return;
    }

    this.connectionState.set('Connecting');

    const hubUrl = `${environment.apiBaseUrl.replace(/\/+$/, '')}/hubs/notifications`;
    const connection = new HubConnectionBuilder()
      .withUrl(hubUrl, {
        accessTokenFactory: () => this.tokenProvider?.() ?? '',
      })
      .withAutomaticReconnect()
      .configureLogging(environment.production ? LogLevel.Warning : LogLevel.Information)
      .build();

    connection.on('ReceiveNotification', (rawPayload: unknown) => {
      if (currentGen !== this.generation) {
        return;
      }
      this.handleIncomingNotification(rawPayload);
    });

    connection.onreconnecting(() => {
      if (currentGen === this.generation) {
        this.connectionState.set('Reconnecting');
      }
    });

    connection.onreconnected(() => {
      if (currentGen === this.generation) {
        this.connectionState.set('Connected');
      }
    });

    connection.onclose(() => {
      if (currentGen === this.generation) {
        this.connectionState.set('Disconnected');
      }
    });

    this.connection = connection;

    try {
      await connection.start();
      if (currentGen === this.generation && connection.state === HubConnectionState.Connected) {
        this.connectionState.set('Connected');
      }
    } catch (err) {
      if (currentGen === this.generation) {
        this.connectionState.set('Disconnected');
        console.warn('[SignalR] Failed to connect to notifications hub:', err);
      }
    }
  }

  async reconnect(): Promise<void> {
    if (this.tokenProvider) {
      await this.start(this.tokenProvider);
    }
  }

  async stop(clearHistory = false): Promise<void> {
    this.generation++;
    this.tokenProvider = null;

    const existing = this.connection;
    this.connection = null;
    this.connectionState.set('Disconnected');

    if (clearHistory) {
      this.notifications.set([]);
    }

    if (existing) {
      await this.disposeConnection(existing);
    }
  }

  /**
   * Replaces hydrated initial status alerts while preserving live SignalR events
   * and preventing duplicate entries for the same request or grant.
   */
  hydrateAlerts(alerts: HydratedAlertInput[]): void {
    this.notifications.update((current) => {
      const liveItems = current.filter((item) => item.source !== 'hydrated');
      const existingHydratedReadMap = new Map<string, boolean>();
      for (const item of current) {
        if (item.source === 'hydrated') {
          existingHydratedReadMap.set(this.buildIdentityKey(item), item.read);
        }
      }

      const hydratedItems: NotificationItem[] = [];
      for (const alert of alerts) {
        const candidate: NotificationItem = {
          ...alert,
          source: 'hydrated',
          id: this.buildStableId(alert),
          read: existingHydratedReadMap.get(this.buildIdentityKey(alert)) ?? false,
        };

        const coveredByLive = liveItems.some((live) => this.isEquivalentAlert(live, candidate));
        const alreadyInHydrated = hydratedItems.some((existing) =>
          this.isEquivalentAlert(existing, candidate)
        );
        if (!coveredByLive && !alreadyInHydrated) {
          hydratedItems.push(candidate);
        }
      }

      return [...liveItems, ...hydratedItems].slice(0, 50);
    });
  }

  markAllAsRead(): void {
    this.notifications.update((items) => items.map((item) => ({ ...item, read: true })));
  }

  markAsRead(id: string): void {
    this.notifications.update((items) =>
      items.map((item) => (item.id === id ? { ...item, read: true } : item))
    );
  }

  clearNotifications(): void {
    this.notifications.set([]);
  }

  private async disposeConnection(conn: HubConnection): Promise<void> {
    try {
      conn.off('ReceiveNotification');
      if (conn.state !== HubConnectionState.Disconnected) {
        await conn.stop();
      }
    } catch {
      // Ignore stop errors during teardown
    }
  }

  private handleIncomingNotification(rawPayload: unknown): void {
    const normalized = this.normalizeNotification(rawPayload);
    const ids = this.extractEntityIds(normalized.data, normalized.message);

    const item: NotificationItem = {
      ...normalized,
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      read: false,
      requestId: ids.requestId,
      grantId: ids.grantId,
      source: 'live',
    };

    this.notifications.update((items) => {
      const filtered = items.filter((existing) => !this.isEquivalentAlert(existing, item));
      return [item, ...filtered].slice(0, 50);
    });

    this.liveEvent$.next(normalized);

    const toastType = this.resolveToastType(normalized.type);
    this.toastService.show(toastType, normalized.message, this.formatEventTitle(normalized.type));
  }

  private normalizeNotification(rawPayload: unknown): SignalRNotification {
    if (rawPayload && typeof rawPayload === 'object') {
      const rec = rawPayload as Record<string, unknown>;
      const type =
        this.readString(rec['type']) ??
        this.readString(rec['Type']) ??
        'Notification';
      const message =
        this.readString(rec['message']) ??
        this.readString(rec['Message']) ??
        'You have a new real-time update.';
      const timestampUtc =
        this.readString(rec['timestampUtc']) ??
        this.readString(rec['TimestampUtc']) ??
        new Date().toISOString();
      const data = rec['data'] ?? rec['Data'];

      return { type, message, data, timestampUtc };
    }

    return {
      type: 'Notification',
      message: typeof rawPayload === 'string' ? rawPayload : 'New live update received.',
      timestampUtc: new Date().toISOString(),
    };
  }

  private extractEntityIds(
    data: unknown,
    message: string
  ): { requestId?: number; grantId?: number } {
    let requestId: number | undefined;
    let grantId: number | undefined;

    if (data && typeof data === 'object') {
      const rec = data as Record<string, unknown>;
      requestId = this.readPositiveInt(rec['requestId'] ?? rec['RequestId']);
      grantId = this.readPositiveInt(rec['grantId'] ?? rec['GrantId']);
    }

    if (requestId === undefined) {
      const reqMatch = message.match(/\b(?:request|req)\s*#?(\d+)\b/i);
      if (reqMatch) {
        requestId = this.readPositiveInt(reqMatch[1]);
      }
    }

    if (grantId === undefined) {
      const grantMatch = message.match(/\bgrant\s*#?(\d+)\b/i);
      if (grantMatch) {
        grantId = this.readPositiveInt(grantMatch[1]);
      }
    }

    return { requestId, grantId };
  }

  private isEquivalentAlert(a: NotificationItem, b: NotificationItem): boolean {
    const aIsGrantActive = a.type === 'Active' || a.type === 'ItProvisioned';
    const bIsGrantActive = b.type === 'Active' || b.type === 'ItProvisioned';

    if (a.grantId != null && b.grantId != null && a.grantId === b.grantId) {
      if ((aIsGrantActive && bIsGrantActive) || a.type === b.type) {
        return true;
      }
    }

    if (a.requestId != null && b.requestId != null && a.requestId === b.requestId) {
      if (a.type === b.type || (aIsGrantActive && bIsGrantActive)) {
        return true;
      }
    }

    return a.type === b.type && a.message === b.message && a.source === b.source;
  }

  private buildIdentityKey(item: HydratedAlertInput | NotificationItem): string {
    return `${item.type}:${item.requestId ?? ''}:${item.grantId ?? ''}:${item.message}`;
  }

  private buildStableId(item: HydratedAlertInput): string {
    return `hydrated-${item.type}-${item.requestId ?? 'none'}-${item.grantId ?? 'none'}`;
  }

  private readPositiveInt(value: unknown): number | undefined {
    if (typeof value === 'number' && Number.isInteger(value) && value > 0) {
      return value;
    }
    if (typeof value === 'string' && value.trim().length > 0) {
      const parsed = Number(value.trim());
      if (Number.isInteger(parsed) && parsed > 0) {
        return parsed;
      }
    }
    return undefined;
  }

  private readString(value: unknown): string | undefined {
    return typeof value === 'string' && value.trim().length > 0 ? value : undefined;
  }

  private resolveToastType(eventType: string): ToastType {
    const lower = eventType.toLowerCase();
    if (lower.includes('reject') || lower.includes('revok')) {
      return 'warning';
    }
    if (lower.includes('approv') || lower.includes('provision')) {
      return 'success';
    }
    return 'info';
  }

  private formatEventTitle(eventType: string): string {
    return eventType.replace(/([a-z])([A-Z])/g, '$1 $2');
  }
}
