import { DatePipe } from '@angular/common';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import {
  AccessGrantResponseDto,
  AccessRequestResponseDto,
} from '../../core/models/access-flow.models';
import { AccessApiService } from '../../core/services/access-api.service';
import { SignalRService } from '../../core/services/signalr.service';
import { ToastService } from '../../core/services/toast.service';
import { extractApiErrorMessage } from '../../core/utils/http-error.util';
import { StageBadgeComponent } from '../../shared/components/stage-badge.component';

@Component({
  selector: 'app-manager-approvals',
  standalone: true,
  imports: [DatePipe, FormsModule, StageBadgeComponent],
  template: `
    <div class="space-y-6">
      <!-- Page Header -->
      <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 class="text-2xl font-bold tracking-tight text-slate-900">Manager Approvals</h1>
          <p class="mt-1 text-sm text-slate-500">
            Review employee access justifications before forwarding requests to IT provisioning.
          </p>
        </div>

        <button
          type="button"
          (click)="loadPendingRequests()"
          [disabled]="loading()"
          class="inline-flex items-center gap-2 self-start rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50 disabled:opacity-60"
        >
          <svg
            class="h-4 w-4"
            [class.animate-spin]="loading()"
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
          Refresh Queue
        </button>
      </div>

      <div class="grid gap-6 lg:grid-cols-12">
        <!-- Pending Approvals Queue (8 cols) -->
        <div class="lg:col-span-8">
          <div class="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div class="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <div class="flex items-center gap-2.5">
                <h2 class="text-base font-bold text-slate-900">Pending Team Requests</h2>
                <span
                  class="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800 ring-1 ring-amber-600/20"
                >
                  {{ pendingRequests().length }}
                </span>
              </div>
              <span class="text-xs text-slate-400">Auto-updates via SignalR</span>
            </div>

            @if (errorMessage()) {
              <div class="p-6 text-center">
                <p class="text-sm font-semibold text-rose-700">{{ errorMessage() }}</p>
                <button
                  type="button"
                  (click)="loadPendingRequests()"
                  class="mt-3 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-600"
                >
                  Retry
                </button>
              </div>
            } @else if (loading() && pendingRequests().length === 0) {
              <div class="animate-pulse space-y-3 p-6">
                <div class="h-24 rounded-xl bg-slate-100"></div>
                <div class="h-24 rounded-xl bg-slate-100"></div>
              </div>
            } @else if (pendingRequests().length === 0) {
              <div class="p-12 text-center">
                <div
                  class="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600"
                >
                  <svg class="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <path stroke-linecap="round" stroke-linejoin="round" d="m4.5 12.75 6 6 9-13.5" />
                  </svg>
                </div>
                <p class="mt-3 text-base font-semibold text-slate-800">All caught up!</p>
                <p class="mt-1 text-sm text-slate-500">
                  No employee access requests are currently awaiting manager approval.
                </p>
              </div>
            } @else {
              <div class="divide-y divide-slate-100">
                @for (req of pendingRequests(); track req.requestId) {
                  <div class="p-5 transition hover:bg-slate-50/60">
                    <div class="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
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
                          <span class="font-medium text-slate-600">
                            {{ req.requestedDurationDays }} days requested
                          </span>
                          <span class="text-slate-400">•</span>
                          <span class="text-slate-400">
                            {{ req.requestedAtUtc | date: 'MMM d, y · h:mm a' }}
                          </span>
                        </div>

                        <p class="rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs leading-relaxed text-slate-700 ring-1 ring-slate-200/70">
                          "{{ req.reason }}"
                        </p>
                      </div>

                      <div class="flex shrink-0 items-center gap-2 sm:flex-col sm:items-stretch">
                        <button
                          type="button"
                          [disabled]="isRowProcessing(req.requestId)"
                          (click)="decide(req, true)"
                          class="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          @if (isRowProcessing(req.requestId, 'approve')) {
                            <span
                              class="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent"
                            ></span>
                          }
                          <span>Approve</span>
                        </button>

                        <button
                          type="button"
                          [disabled]="isRowProcessing(req.requestId)"
                          (click)="decide(req, false)"
                          class="inline-flex items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          @if (isRowProcessing(req.requestId, 'reject')) {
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
        </div>

        <!-- Secondary Card: Emergency Grant Revocation (4 cols) -->
        <div class="lg:col-span-4">
          <div class="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div class="flex items-center gap-2.5">
              <div
                class="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-50 text-rose-600"
              >
                <svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126ZM12 15.75h.007v.008H12v-.008Z"
                  />
                </svg>
              </div>
              <div>
                <h2 class="text-sm font-bold text-slate-900">Emergency Grant Revocation</h2>
                <p class="text-xs text-slate-500">Immediately deactivate an active grant</p>
              </div>
            </div>

            <div class="mt-4 space-y-3">
              <div>
                <label for="emergencyGrantId" class="block text-xs font-semibold text-slate-700">
                  Grant ID
                </label>
                <input
                  id="emergencyGrantId"
                  type="number"
                  min="1"
                  [ngModel]="revokeGrantId()"
                  (ngModelChange)="revokeGrantId.set($event)"
                  placeholder="e.g. 12"
                  class="mt-1.5 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-rose-500 focus:ring-2 focus:ring-rose-500/20 focus:outline-none"
                />
              </div>

              @if (revokeError()) {
                <p class="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                  {{ revokeError() }}
                </p>
              }

              @if (lastRevokedGrant(); as revoked) {
                <div class="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
                  <p class="font-semibold">Grant #{{ revoked.grantId }} Revoked</p>
                  <p class="mt-0.5 text-emerald-700">
                    {{ revoked.userName }} · {{ revoked.resourceName }} ({{ revoked.operation }})
                  </p>
                </div>
              }

              <button
                type="button"
                (click)="revokeGrantById()"
                [disabled]="revokingGrant()"
                class="flex w-full items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                @if (revokingGrant()) {
                  <span
                    class="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent"
                  ></span>
                  <span>Revoking Grant...</span>
                } @else {
                  <span>Revoke Grant</span>
                }
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class ManagerApprovalsComponent implements OnInit {
  private readonly api = inject(AccessApiService);
  private readonly signalr = inject(SignalRService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  readonly pendingRequests = signal<AccessRequestResponseDto[]>([]);
  readonly loading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  readonly processingMap = signal<Record<number, 'approve' | 'reject'>>({});

  readonly revokeGrantId = signal<number | null>(null);
  readonly revokingGrant = signal(false);
  readonly revokeError = signal<string | null>(null);
  readonly lastRevokedGrant = signal<AccessGrantResponseDto | null>(null);

  ngOnInit(): void {
    this.loadPendingRequests();

    this.signalr.liveEvent$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((event) => {
      if (event.type === 'RequestCreated' || event.type.toLowerCase().includes('request')) {
        this.loadPendingRequests(true);
      }
    });
  }

  loadPendingRequests(silent = false): void {
    if (!silent) {
      this.loading.set(true);
    }
    this.errorMessage.set(null);

    this.api.getPendingManagerRequests().subscribe({
      next: (items) => {
        this.pendingRequests.set(items);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.loading.set(false);
        this.errorMessage.set(extractApiErrorMessage(err, 'Failed to load pending requests.'));
      },
    });
  }

  isRowProcessing(requestId: number, action?: 'approve' | 'reject'): boolean {
    const active = this.processingMap()[requestId];
    return action ? active === action : Boolean(active);
  }

  decide(req: AccessRequestResponseDto, approve: boolean): void {
    const action: 'approve' | 'reject' = approve ? 'approve' : 'reject';
    this.processingMap.update((map) => ({ ...map, [req.requestId]: action }));

    this.api.submitManagerDecision(req.requestId, approve).subscribe({
      next: () => {
        this.clearProcessing(req.requestId);
        this.pendingRequests.update((list) =>
          list.filter((item) => item.requestId !== req.requestId)
        );
        this.toast.success(
          approve
            ? `Request #${req.requestId} approved and forwarded to IT.`
            : `Request #${req.requestId} rejected.`,
          approve ? 'Request Approved' : 'Request Rejected'
        );
      },
      error: (err: unknown) => {
        this.clearProcessing(req.requestId);
        this.toast.error(extractApiErrorMessage(err, 'Failed to submit decision.'));
      },
    });
  }

  revokeGrantById(): void {
    const id = Number(this.revokeGrantId());
    if (!Number.isInteger(id) || id <= 0) {
      this.revokeError.set('Enter a valid positive Grant ID.');
      return;
    }

    this.revokeError.set(null);
    this.lastRevokedGrant.set(null);
    this.revokingGrant.set(true);

    this.api.revokeGrant(id).subscribe({
      next: (grant) => {
        this.revokingGrant.set(false);
        this.lastRevokedGrant.set(grant);
        this.revokeGrantId.set(null);
        this.toast.warning(
          `Grant #${grant.grantId} for ${grant.userName} (${grant.resourceName}) has been revoked.`,
          'Grant Revoked'
        );
      },
      error: (err: unknown) => {
        this.revokingGrant.set(false);
        const msg = extractApiErrorMessage(err, 'Failed to revoke grant.');
        this.revokeError.set(msg);
        this.toast.error(msg);
      },
    });
  }

  private clearProcessing(requestId: number): void {
    this.processingMap.update((map) => {
      const next = { ...map };
      delete next[requestId];
      return next;
    });
  }
}
