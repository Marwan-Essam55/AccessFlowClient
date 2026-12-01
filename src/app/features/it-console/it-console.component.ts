import { DatePipe } from '@angular/common';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { forkJoin } from 'rxjs';
import {
  AUDIT_EVENT_TYPES,
  AccessGrantResponseDto,
  AccessRequestResponseDto,
  AuditEventsPageDto,
} from '../../core/models/access-flow.models';
import { AccessApiService } from '../../core/services/access-api.service';
import { SignalRService } from '../../core/services/signalr.service';
import { ToastService } from '../../core/services/toast.service';
import { extractApiErrorMessage } from '../../core/utils/http-error.util';
import { StageBadgeComponent } from '../../shared/components/stage-badge.component';

type ConsoleTab = 'queue' | 'grants' | 'audit';

@Component({
  selector: 'app-it-console',
  standalone: true,
  imports: [DatePipe, FormsModule, StageBadgeComponent],
  template: `
    <div class="space-y-6">
      <!-- Page Header -->
      <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 class="text-2xl font-bold tracking-tight text-slate-900">IT Admin Console</h1>
          <p class="mt-1 text-sm text-slate-500">
            Provision manager-approved requests, revoke active grants, and inspect the audit trail.
          </p>
        </div>

        <button
          type="button"
          (click)="refreshAll()"
          [disabled]="loadingOverview()"
          class="inline-flex items-center gap-2 self-start rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50 disabled:opacity-60"
        >
          <svg
            class="h-4 w-4"
            [class.animate-spin]="loadingOverview()"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
          >
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0 3.181 3.183a8.25 8.25 0 0 0 13.803-3.7M4.031 9.865a8.25 8.25 0 0 1 13.803-3.7l3.181 3.182m0-4.991v4.99"
            />
          </svg>
          Refresh Console
        </button>
      </div>

      <!-- Summary Stat Cards -->
      <div class="grid gap-4 sm:grid-cols-3">
        <button
          type="button"
          (click)="activeTab.set('queue')"
          class="rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-xs transition hover:border-sky-300"
        >
          <p class="text-xs font-semibold tracking-wide text-slate-500 uppercase">
            Pending IT Requests
          </p>
          <div class="mt-2 flex items-baseline justify-between">
            <span class="text-3xl font-bold text-slate-900">{{ pendingRequests().length }}</span>
            <span class="rounded-full bg-sky-50 px-2.5 py-0.5 text-xs font-semibold text-sky-700">
              Queue
            </span>
          </div>
        </button>

        <button
          type="button"
          (click)="activeTab.set('grants')"
          class="rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-xs transition hover:border-emerald-300"
        >
          <p class="text-xs font-semibold tracking-wide text-slate-500 uppercase">
            Active Grants
          </p>
          <div class="mt-2 flex items-baseline justify-between">
            <span class="text-3xl font-bold text-slate-900">{{ activeGrants().length }}</span>
            <span
              class="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700"
            >
              <span class="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500"></span>
              Live
            </span>
          </div>
        </button>

        <button
          type="button"
          (click)="activeTab.set('audit')"
          class="rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-xs transition hover:border-indigo-300"
        >
          <p class="text-xs font-semibold tracking-wide text-slate-500 uppercase">
            Total Audit Events
          </p>
          <div class="mt-2 flex items-baseline justify-between">
            <span class="text-3xl font-bold text-slate-900">{{ totalAuditEvents() }}</span>
            <span
              class="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700"
            >
              Immutable Log
            </span>
          </div>
        </button>
      </div>

      <!-- Tabs -->
      <div class="flex flex-wrap items-center gap-2 border-b border-slate-200">
        <button
          type="button"
          (click)="activeTab.set('queue')"
          class="inline-flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold transition"
          [class]="
            activeTab() === 'queue'
              ? 'border-indigo-600 text-indigo-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          "
        >
          <span>Provisioning Queue</span>
          <span class="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-700">
            {{ pendingRequests().length }}
          </span>
        </button>

        <button
          type="button"
          (click)="activeTab.set('grants')"
          class="inline-flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold transition"
          [class]="
            activeTab() === 'grants'
              ? 'border-indigo-600 text-indigo-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          "
        >
          <span>Active Grants Monitor</span>
          <span class="rounded-full bg-emerald-50 px-2 py-0.5 text-xs text-emerald-700">
            {{ activeGrants().length }}
          </span>
        </button>

        <button
          type="button"
          (click)="activeTab.set('audit')"
          class="inline-flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold transition"
          [class]="
            activeTab() === 'audit'
              ? 'border-indigo-600 text-indigo-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          "
        >
          <span>Audit Trail</span>
          <span class="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-700">
            {{ totalAuditEvents() }}
          </span>
        </button>
      </div>

      <!-- TAB 1: Provisioning Queue -->
      @if (activeTab() === 'queue') {
        <div class="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          @if (queueError()) {
            <div class="p-8 text-center">
              <p class="text-sm font-semibold text-rose-700">{{ queueError() }}</p>
              <button
                type="button"
                (click)="refreshAll()"
                class="mt-3 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white"
              >
                Retry
              </button>
            </div>
          } @else if (pendingRequests().length === 0) {
            <div class="p-12 text-center">
              <p class="text-base font-semibold text-slate-800">Provisioning queue is clear</p>
              <p class="mt-1 text-sm text-slate-500">
                Manager-approved requests waiting for IT activation will appear here automatically.
              </p>
            </div>
          } @else {
            <div class="divide-y divide-slate-100">
              @for (req of pendingRequests(); track req.requestId) {
                <div class="p-5 transition hover:bg-slate-50/60">
                  <div class="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                    <div class="space-y-2">
                      <div class="flex flex-wrap items-center gap-2">
                        <span class="font-mono text-xs font-semibold text-slate-500">
                          #{{ req.requestId }}
                        </span>
                        <span class="text-sm font-bold text-slate-900">
                          {{ req.requesterName }}
                        </span>
                        <app-stage-badge [value]="req.stage" />
                      </div>

                      <div class="flex flex-wrap items-center gap-2 text-xs">
                        <span class="font-semibold text-slate-800">{{ req.resourceName }}</span>
                        <span
                          class="rounded-md bg-indigo-50 px-2 py-0.5 font-semibold text-indigo-700"
                        >
                          {{ req.operation }}
                        </span>
                        <span class="text-slate-400">•</span>
                        <span class="font-medium text-slate-700">
                          {{ req.requestedDurationDays }} days
                        </span>
                        @if (req.decidedByName) {
                          <span class="text-slate-400">•</span>
                          <span class="text-slate-500">
                            Approved by <strong>{{ req.decidedByName }}</strong>
                          </span>
                        }
                      </div>

                      <p class="rounded-xl bg-slate-50 px-3.5 py-2 text-xs text-slate-700 ring-1 ring-slate-200/70">
                        "{{ req.reason }}"
                      </p>
                    </div>

                    <div class="flex shrink-0 items-center gap-2.5">
                      <button
                        type="button"
                        [disabled]="isRequestProcessing(req.requestId)"
                        (click)="decideItRequest(req, true)"
                        class="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-700 disabled:opacity-60"
                      >
                        @if (isRequestProcessing(req.requestId, 'provision')) {
                          <span
                            class="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent"
                          ></span>
                        }
                        <span>Provision Grant</span>
                      </button>

                      <button
                        type="button"
                        [disabled]="isRequestProcessing(req.requestId)"
                        (click)="decideItRequest(req, false)"
                        class="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-rose-700 disabled:opacity-60"
                      >
                        @if (isRequestProcessing(req.requestId, 'reject')) {
                          <span
                            class="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent"
                          ></span>
                        }
                        <span>Reject</span>
                      </button>
                    </div>
                  </div>
                </div>
              }
            </div>
          }
        </div>
      }

      <!-- TAB 2: Active Grants Monitor -->
      @if (activeTab() === 'grants') {
        <div class="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          @if (activeGrants().length === 0) {
            <div class="p-12 text-center">
              <p class="text-base font-semibold text-slate-800">No active grants right now</p>
              <p class="mt-1 text-sm text-slate-500">
                Active time-bound grants across the organization are monitored here.
              </p>
            </div>
          } @else {
            <div class="overflow-x-auto">
              <table class="min-w-full divide-y divide-slate-200 text-left text-sm">
                <thead class="bg-slate-50 text-xs font-semibold tracking-wide text-slate-500 uppercase">
                  <tr>
                    <th class="px-5 py-3.5">Grant</th>
                    <th class="px-5 py-3.5">User</th>
                    <th class="px-5 py-3.5">Resource & Permission</th>
                    <th class="px-5 py-3.5">Activated By</th>
                    <th class="px-5 py-3.5">Expires At</th>
                    <th class="px-5 py-3.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100">
                  @for (grant of activeGrants(); track grant.grantId) {
                    <tr class="hover:bg-slate-50/80">
                      <td class="px-5 py-4 whitespace-nowrap">
                        <div class="flex items-center gap-2">
                          <span class="font-mono text-xs font-bold text-slate-800">
                            #{{ grant.grantId }}
                          </span>
                          <app-stage-badge value="Active" />
                        </div>
                        <span class="mt-1 block font-mono text-[11px] text-slate-400">
                          Req #{{ grant.requestId }}
                        </span>
                      </td>
                      <td class="px-5 py-4">
                        <p class="font-semibold text-slate-900">{{ grant.userName }}</p>
                        <p class="font-mono text-[11px] text-slate-400">User #{{ grant.userId }}</p>
                      </td>
                      <td class="px-5 py-4">
                        <p class="font-semibold text-slate-900">{{ grant.resourceName }}</p>
                        <div class="mt-1 flex items-center gap-1.5">
                          <span
                            class="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-600"
                          >
                            {{ grant.resourceCode }}
                          </span>
                          <span
                            class="rounded bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700"
                          >
                            {{ grant.operation }}
                          </span>
                        </div>
                      </td>
                      <td class="px-5 py-4 text-xs text-slate-600">
                        <p class="font-medium text-slate-800">{{ grant.activatedByName }}</p>
                        <p class="text-slate-400">{{ grant.startsAtUtc | date: 'short' }}</p>
                      </td>
                      <td class="px-5 py-4 text-xs font-medium whitespace-nowrap text-slate-700">
                        {{ grant.expiresAtUtc | date: 'MMM d, y · h:mm a' }}
                      </td>
                      <td class="px-5 py-4 text-right whitespace-nowrap">
                        @if (confirmingRevokeGrantId() === grant.grantId) {
                          <div class="inline-flex items-center gap-2">
                            <button
                              type="button"
                              [disabled]="revokingGrantId() === grant.grantId"
                              (click)="revokeActiveGrant(grant)"
                              class="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
                            >
                              @if (revokingGrantId() === grant.grantId) {
                                <span
                                  class="h-3 w-3 animate-spin rounded-full border-2 border-white border-t-transparent"
                                ></span>
                              }
                              Confirm Revoke
                            </button>
                            <button
                              type="button"
                              [disabled]="revokingGrantId() === grant.grantId"
                              (click)="confirmingRevokeGrantId.set(null)"
                              class="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                            >
                              Cancel
                            </button>
                          </div>
                        } @else {
                          <button
                            type="button"
                            (click)="confirmingRevokeGrantId.set(grant.grantId)"
                            class="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-600 hover:text-white"
                          >
                            Revoke Now
                          </button>
                        }
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
        </div>
      }

      <!-- TAB 3: Audit Trail -->
      @if (activeTab() === 'audit') {
        <div class="space-y-4">
          <!-- Filter Bar -->
          <div class="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div class="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div class="flex-1">
                <label for="auditEventType" class="block text-xs font-semibold text-slate-700">
                  Event Type
                </label>
                <select
                  id="auditEventType"
                  [ngModel]="filterEventType()"
                  (ngModelChange)="filterEventType.set($event)"
                  class="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
                >
                  <option value="">All Event Types</option>
                  @for (eventType of auditEventTypes; track eventType) {
                    <option [value]="eventType">{{ eventType }}</option>
                  }
                </select>
              </div>

              <div class="w-full sm:w-44">
                <label for="auditRequestId" class="block text-xs font-semibold text-slate-700">
                  Request ID
                </label>
                <input
                  id="auditRequestId"
                  type="number"
                  min="1"
                  [ngModel]="filterRequestIdInput()"
                  (ngModelChange)="filterRequestIdInput.set($event)"
                  placeholder="e.g. 42"
                  class="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
                />
              </div>

              <div class="flex items-center gap-2">
                <button
                  type="button"
                  (click)="applyAuditFilter()"
                  [disabled]="loadingAudit()"
                  class="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-600 disabled:opacity-60"
                >
                  Apply
                </button>
                <button
                  type="button"
                  (click)="clearAuditFilter()"
                  [disabled]="loadingAudit()"
                  class="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
                >
                  Clear
                </button>
              </div>
            </div>
          </div>

          <!-- Audit Events Table -->
          <div class="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            @if (loadingAudit()) {
              <div class="animate-pulse space-y-3 p-6">
                <div class="h-10 rounded-xl bg-slate-100"></div>
                <div class="h-10 rounded-xl bg-slate-100"></div>
                <div class="h-10 rounded-xl bg-slate-100"></div>
              </div>
            } @else if (auditItems().length === 0) {
              <div class="p-12 text-center">
                <p class="text-base font-semibold text-slate-800">No audit events match filter</p>
                <p class="mt-1 text-sm text-slate-500">
                  Adjust the event type or Request ID filter to inspect other activity.
                </p>
              </div>
            } @else {
              <div class="overflow-x-auto">
                <table class="min-w-full divide-y divide-slate-200 text-left text-sm">
                  <thead class="bg-slate-50 text-xs font-semibold tracking-wide text-slate-500 uppercase">
                    <tr>
                      <th class="px-5 py-3.5">Event ID</th>
                      <th class="px-5 py-3.5">Timestamp (UTC/Local)</th>
                      <th class="px-5 py-3.5">Event Type</th>
                      <th class="px-5 py-3.5">Request</th>
                      <th class="px-5 py-3.5">Actor</th>
                      <th class="px-5 py-3.5">Requester</th>
                      <th class="px-5 py-3.5">Resource & Operation</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-slate-100">
                    @for (ev of auditItems(); track ev.auditEventId) {
                      <tr class="hover:bg-slate-50/80">
                        <td class="px-5 py-3.5 font-mono text-xs text-slate-500">
                          #{{ ev.auditEventId }}
                        </td>
                        <td class="px-5 py-3.5 text-xs whitespace-nowrap text-slate-600">
                          {{ ev.occurredAtUtc | date: 'MMM d, y · h:mm:ss a' }}
                        </td>
                        <td class="px-5 py-3.5 whitespace-nowrap">
                          <app-stage-badge [value]="ev.eventType" />
                        </td>
                        <td class="px-5 py-3.5 whitespace-nowrap">
                          <button
                            type="button"
                            (click)="quickFilterByRequestId(ev.requestId)"
                            title="Filter by Request ID"
                            class="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-700 hover:bg-indigo-100 hover:text-indigo-700"
                          >
                            Req #{{ ev.requestId }}
                          </button>
                        </td>
                        <td class="px-5 py-3.5 text-xs font-semibold text-slate-800">
                          {{ ev.actorName }}
                        </td>
                        <td class="px-5 py-3.5 text-xs text-slate-700">
                          {{ ev.requesterName }}
                        </td>
                        <td class="px-5 py-3.5 text-xs">
                          <span class="font-semibold text-slate-900">{{ ev.resourceName }}</span>
                          <span
                            class="ml-1.5 rounded bg-indigo-50 px-1.5 py-0.5 text-[11px] font-semibold text-indigo-700"
                          >
                            {{ ev.operation }}
                          </span>
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            }

            <!-- Pagination Footer -->
            @if (auditPage(); as pageDto) {
              <div
                class="flex flex-col items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/60 px-5 py-3.5 text-xs text-slate-600 sm:flex-row"
              >
                <p>
                  Page <strong>{{ pageDto.page }}</strong> of
                  <strong>{{ pageDto.totalPages > 0 ? pageDto.totalPages : 1 }}</strong>
                  · {{ pageDto.totalCount }} total events
                </p>

                <div class="flex items-center gap-2">
                  <button
                    type="button"
                    (click)="goToAuditPage(pageDto.page - 1)"
                    [disabled]="loadingAudit() || pageDto.page <= 1"
                    class="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    ← Previous
                  </button>
                  <button
                    type="button"
                    (click)="goToAuditPage(pageDto.page + 1)"
                    [disabled]="loadingAudit() || pageDto.totalPages <= 0 || pageDto.page >= pageDto.totalPages"
                    class="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Next →
                  </button>
                </div>
              </div>
            }
          </div>
        </div>
      }
    </div>
  `,
})
export class ItConsoleComponent implements OnInit {
  private readonly api = inject(AccessApiService);
  private readonly signalr = inject(SignalRService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  readonly auditEventTypes = AUDIT_EVENT_TYPES;
  readonly activeTab = signal<ConsoleTab>('queue');

  readonly pendingRequests = signal<AccessRequestResponseDto[]>([]);
  readonly activeGrants = signal<AccessGrantResponseDto[]>([]);
  readonly auditPage = signal<AuditEventsPageDto | null>(null);

  readonly loadingOverview = signal(true);
  readonly loadingAudit = signal(false);
  readonly queueError = signal<string | null>(null);

  readonly processingRequestMap = signal<Record<number, 'provision' | 'reject'>>({});
  readonly confirmingRevokeGrantId = signal<number | null>(null);
  readonly revokingGrantId = signal<number | null>(null);

  readonly filterEventType = signal<string>('');
  readonly filterRequestIdInput = signal<string | number | null>(null);
  readonly currentAuditPage = signal<number>(1);
  readonly pageSize = 20;

  readonly totalAuditEvents = computed(() => this.auditPage()?.totalCount ?? 0);
  readonly auditItems = computed(() => this.auditPage()?.items ?? []);

  ngOnInit(): void {
    this.refreshAll();

    this.signalr.liveEvent$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      // Keep provisioning queue, active grants, and audit trail in sync on live workflow events.
      this.refreshAll(true);
    });
  }

  refreshAll(silent = false): void {
    if (!silent) {
      this.loadingOverview.set(true);
    }
    this.queueError.set(null);

    forkJoin({
      pending: this.api.getPendingItRequests(),
      grants: this.api.getActiveGrants(),
      audit: this.api.getAuditEvents({
        eventType: this.filterEventType(),
        requestId: this.parsedRequestIdFilter(),
        page: this.currentAuditPage(),
        pageSize: this.pageSize,
      }),
    }).subscribe({
      next: ({ pending, grants, audit }) => {
        this.pendingRequests.set(pending);
        this.activeGrants.set(grants);
        this.auditPage.set(audit);
        this.loadingOverview.set(false);
      },
      error: (err: unknown) => {
        this.loadingOverview.set(false);
        this.queueError.set(extractApiErrorMessage(err, 'Failed to load IT console data.'));
      },
    });
  }

  isRequestProcessing(requestId: number, action?: 'provision' | 'reject'): boolean {
    const active = this.processingRequestMap()[requestId];
    return action ? active === action : Boolean(active);
  }

  decideItRequest(req: AccessRequestResponseDto, approve: boolean): void {
    const action: 'provision' | 'reject' = approve ? 'provision' : 'reject';
    this.processingRequestMap.update((map) => ({ ...map, [req.requestId]: action }));

    this.api.submitItDecision(req.requestId, approve).subscribe({
      next: () => {
        this.clearRequestProcessing(req.requestId);
        this.toast.success(
          approve
            ? `Provisioned grant for ${req.requesterName} (${req.resourceName} · ${req.operation}).`
            : `Rejected request #${req.requestId}.`,
          approve ? 'Grant Provisioned' : 'Request Rejected'
        );
        this.refreshAll(true);
      },
      error: (err: unknown) => {
        this.clearRequestProcessing(req.requestId);
        this.toast.error(extractApiErrorMessage(err, 'IT decision failed.'));
      },
    });
  }

  revokeActiveGrant(grant: AccessGrantResponseDto): void {
    this.revokingGrantId.set(grant.grantId);

    this.api.revokeGrant(grant.grantId).subscribe({
      next: () => {
        this.revokingGrantId.set(null);
        this.confirmingRevokeGrantId.set(null);
        this.toast.warning(
          `Grant #${grant.grantId} for ${grant.userName} (${grant.resourceName}) has been revoked.`,
          'Grant Revoked'
        );
        this.refreshAll(true);
      },
      error: (err: unknown) => {
        this.revokingGrantId.set(null);
        this.toast.error(extractApiErrorMessage(err, 'Failed to revoke grant.'));
      },
    });
  }

  applyAuditFilter(): void {
    this.currentAuditPage.set(1);
    this.loadAuditEvents();
  }

  clearAuditFilter(): void {
    this.filterEventType.set('');
    this.filterRequestIdInput.set(null);
    this.currentAuditPage.set(1);
    this.loadAuditEvents();
  }

  quickFilterByRequestId(requestId: number): void {
    this.filterRequestIdInput.set(requestId);
    this.currentAuditPage.set(1);
    this.loadAuditEvents();
  }

  goToAuditPage(page: number): void {
    const totalPages = this.auditPage()?.totalPages ?? 1;
    if (page < 1 || (totalPages > 0 && page > totalPages)) {
      return;
    }
    this.currentAuditPage.set(page);
    this.loadAuditEvents();
  }

  private loadAuditEvents(): void {
    this.loadingAudit.set(true);

    this.api
      .getAuditEvents({
        eventType: this.filterEventType(),
        requestId: this.parsedRequestIdFilter(),
        page: this.currentAuditPage(),
        pageSize: this.pageSize,
      })
      .subscribe({
        next: (pageDto) => {
          this.auditPage.set(pageDto);
          this.loadingAudit.set(false);
        },
        error: (err: unknown) => {
          this.loadingAudit.set(false);
          this.toast.error(extractApiErrorMessage(err, 'Failed to load audit events.'));
        },
      });
  }

  private parsedRequestIdFilter(): number | null {
    const raw = this.filterRequestIdInput();
    if (raw === null || raw === '') {
      return null;
    }
    const parsed = Number(raw);
    return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
  }

  private clearRequestProcessing(requestId: number): void {
    this.processingRequestMap.update((map) => {
      const next = { ...map };
      delete next[requestId];
      return next;
    });
  }
}
