import { DatePipe } from '@angular/common';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { forkJoin, interval } from 'rxjs';
import {
  AccessGrantResponseDto,
  AccessRequestResponseDto,
} from '../../core/models/access-flow.models';
import { AccessApiService } from '../../core/services/access-api.service';
import { SignalRService } from '../../core/services/signalr.service';
import { formatRemainingDuration } from '../../core/utils/duration.util';
import { extractApiErrorMessage } from '../../core/utils/http-error.util';
import { ActivePermissionsBannerComponent } from '../../shared/components/active-permissions-banner.component';
import { GrantVerifyButtonComponent } from '../../shared/components/grant-verify-button.component';
import { StageBadgeComponent } from '../../shared/components/stage-badge.component';

@Component({
  selector: 'app-my-access',
  standalone: true,
  imports: [
    DatePipe,
    RouterLink,
    StageBadgeComponent,
    ActivePermissionsBannerComponent,
    GrantVerifyButtonComponent,
  ],
  template: `
    <div class="space-y-6">
      <!-- Page Header -->
      <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 class="text-2xl font-bold tracking-tight text-slate-900">My Access</h1>
          <p class="mt-1 text-sm text-slate-500">
            Track your permission requests across approvals and monitor active time-bound grants.
          </p>
        </div>

        <div class="flex items-center gap-2.5">
          <a
            routerLink="/catalog"
            class="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-indigo-600"
          >
            + Request Access
          </a>
          <button
            type="button"
            (click)="loadData()"
            [disabled]="loading()"
            class="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50 disabled:opacity-60"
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
            Refresh
          </button>
        </div>
      </div>

      <!-- Active Permissions Banner -->
      <app-active-permissions-banner [grants]="grants()" />

      <!-- Tabs -->
      <div class="flex items-center gap-2 border-b border-slate-200">
        <button
          type="button"
          (click)="activeTab.set('requests')"
          class="inline-flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold transition"
          [class]="
            activeTab() === 'requests'
              ? 'border-indigo-600 text-indigo-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          "
        >
          <span>My Requests</span>
          <span class="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-700">
            {{ requests().length }}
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
          <span>My Grants</span>
          <span
            class="rounded-full px-2 py-0.5 text-xs"
            [class]="
              activeGrantsCount() > 0
                ? 'bg-emerald-50 text-emerald-700'
                : 'bg-slate-100 text-slate-700'
            "
          >
            {{ activeGrantsCount() }} active / {{ grants().length }}
          </span>
        </button>
      </div>

      @if (errorMessage()) {
        <div class="rounded-2xl border border-rose-200 bg-white p-6 text-center shadow-xs">
          <p class="text-sm font-semibold text-rose-800">{{ errorMessage() }}</p>
          <button
            type="button"
            (click)="loadData()"
            class="mt-3 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-600"
          >
            Retry
          </button>
        </div>
      } @else if (loading() && requests().length === 0 && grants().length === 0) {
        <div class="animate-pulse space-y-3 rounded-2xl border border-slate-200 bg-white p-6">
          <div class="h-10 rounded-xl bg-slate-100"></div>
          <div class="h-12 rounded-xl bg-slate-100"></div>
          <div class="h-12 rounded-xl bg-slate-100"></div>
        </div>
      } @else if (activeTab() === 'requests') {
        <!-- My Requests Table -->
        <div class="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          @if (requests().length === 0) {
            <div class="p-12 text-center">
              <p class="text-base font-semibold text-slate-800">No access requests yet</p>
              <p class="mt-1 text-sm text-slate-500">
                Browse the Resource Catalog to request temporary permissions.
              </p>
              <a
                routerLink="/catalog"
                class="mt-4 inline-flex rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-600"
              >
                Open Catalog
              </a>
            </div>
          } @else {
            <div class="overflow-x-auto">
              <table class="min-w-full divide-y divide-slate-200 text-left text-sm">
                <thead class="bg-slate-50 text-xs font-semibold tracking-wide text-slate-500 uppercase">
                  <tr>
                    <th class="px-5 py-3.5">Request ID</th>
                    <th class="px-5 py-3.5">Resource & Operation</th>
                    <th class="px-5 py-3.5">Duration</th>
                    <th class="px-5 py-3.5">Reason</th>
                    <th class="px-5 py-3.5">Stage</th>
                    <th class="px-5 py-3.5">Decided By</th>
                    <th class="px-5 py-3.5">Grant Expiration</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100">
                  @for (req of requests(); track req.requestId) {
                    <tr class="transition hover:bg-slate-50/80">
                      <td class="px-5 py-4 font-mono text-xs font-semibold text-slate-700">
                        #{{ req.requestId }}
                      </td>
                      <td class="px-5 py-4">
                        <p class="font-semibold text-slate-900">{{ req.resourceName }}</p>
                        <span
                          class="mt-1 inline-flex rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700"
                        >
                          {{ req.operation }}
                        </span>
                      </td>
                      <td class="px-5 py-4 whitespace-nowrap text-slate-700">
                        <span class="font-medium">{{ req.requestedDurationDays }} days</span>
                        <span class="block text-xs text-slate-400">
                          {{ req.requestedAtUtc | date: 'MMM d, y · h:mm a' }}
                        </span>
                      </td>
                      <td class="max-w-xs px-5 py-4 text-xs leading-relaxed text-slate-600">
                        {{ req.reason }}
                      </td>
                      <td class="px-5 py-4 whitespace-nowrap">
                        <app-stage-badge [value]="req.stage" />
                      </td>
                      <td class="px-5 py-4 text-xs text-slate-600">
                        @if (req.decidedByName) {
                          <p class="font-medium text-slate-800">{{ req.decidedByName }}</p>
                          @if (req.decidedAtUtc) {
                            <p class="text-slate-400">{{ req.decidedAtUtc | date: 'short' }}</p>
                          }
                        } @else {
                          <span class="text-slate-400">—</span>
                        }
                      </td>
                      <td class="px-5 py-4 text-xs whitespace-nowrap">
                        @if (req.grantExpiresAtUtc) {
                          <p class="font-medium text-slate-800">
                            {{ req.grantExpiresAtUtc | date: 'MMM d, y · h:mm a' }}
                          </p>
                          @if (req.grantId) {
                            <p class="font-mono text-[11px] text-slate-400">
                              Grant #{{ req.grantId }}
                            </p>
                          }
                        } @else {
                          <span class="text-slate-400">—</span>
                        }
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
        </div>
      } @else {
        <!-- My Grants Cards -->
        @if (grants().length === 0) {
          <div class="rounded-2xl border border-slate-200 bg-white p-12 text-center shadow-xs">
            <p class="text-base font-semibold text-slate-800">No grants provisioned yet</p>
            <p class="mt-1 text-sm text-slate-500">
              Once IT provisions an approved request, your time-bound grant will appear here.
            </p>
          </div>
        } @else {
          <div class="grid gap-4 md:grid-cols-2">
            @for (grant of grants(); track grant.grantId) {
              <div
                class="flex flex-col justify-between rounded-2xl border bg-white p-5 shadow-xs transition"
                [class]="
                  grant.isActive
                    ? 'border-emerald-200 ring-1 ring-emerald-500/10'
                    : 'border-slate-200 bg-slate-50/40'
                "
              >
                <div>
                  <!-- Prominent Status / Duration Remaining Pill -->
                  <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
                    @if (grant.isActive) {
                      <span
                        class="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 ring-1 ring-emerald-600/20 ring-inset"
                      >
                        <span class="relative flex h-2 w-2">
                          <span
                            class="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75"
                          ></span>
                          <span class="relative inline-flex h-2 w-2 rounded-full bg-emerald-500"></span>
                        </span>
                        Active • {{ remainingLabel(grant) }}
                      </span>
                    } @else {
                      <app-stage-badge [value]="resolveGrantBadge(grant)" />
                    }

                    <div class="flex items-center gap-1.5 font-mono text-xs text-slate-400">
                      <span class="font-semibold text-slate-500">Grant #{{ grant.grantId }}</span>
                      <span>•</span>
                      <span>Req #{{ grant.requestId }}</span>
                    </div>
                  </div>

                  <h3 class="text-base font-bold text-slate-900">
                    {{ grant.resourceName }}
                  </h3>

                  <div class="mt-2.5 flex flex-wrap items-center gap-2">
                    <span
                      class="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-600"
                    >
                      {{ grant.resourceCode }}
                    </span>
                    <span
                      class="rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-semibold text-indigo-700"
                    >
                      {{ grant.operation }}
                    </span>
                  </div>

                  <dl class="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3.5 text-xs">
                    <div>
                      <dt class="text-slate-400">Activated By</dt>
                      <dd class="mt-0.5 font-semibold text-slate-800">
                        {{ grant.activatedByName }}
                      </dd>
                    </div>
                    <div>
                      <dt class="text-slate-400">Starts At</dt>
                      <dd class="mt-0.5 font-medium text-slate-700">
                        {{ grant.startsAtUtc | date: 'MMM d, h:mm a' }}
                      </dd>
                    </div>
                    <div class="col-span-2">
                      <dt class="text-slate-400">
                        {{ grant.isActive ? 'Expires At' : 'Ended / Expiration' }}
                      </dt>
                      <dd class="mt-0.5 font-semibold text-slate-800">
                        {{ grant.expiresAtUtc | date: 'MMM d, y · h:mm a' }}
                      </dd>
                    </div>
                  </dl>
                </div>

                @if (grant.resourceCode === 'complaints-report') {
                  <div class="mt-4 border-t border-slate-100 pt-3">
                    <app-grant-verify-button [grant]="grant" />
                  </div>
                }
              </div>
            }
          </div>
        }
      }
    </div>
  `,
})
export class MyAccessComponent implements OnInit {
  private readonly api = inject(AccessApiService);
  private readonly signalr = inject(SignalRService);
  private readonly destroyRef = inject(DestroyRef);

  readonly activeTab = signal<'requests' | 'grants'>('requests');
  readonly requests = signal<AccessRequestResponseDto[]>([]);
  readonly grants = signal<AccessGrantResponseDto[]>([]);
  readonly loading = signal(true);
  readonly errorMessage = signal<string | null>(null);

  private readonly nowTick = signal(Date.now());

  readonly activeGrantsCount = computed(() => this.grants().filter((g) => g.isActive).length);

  ngOnInit(): void {
    this.loadData();

    this.signalr.liveEvent$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.loadData(true);
    });

    interval(30_000)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.nowTick.set(Date.now()));
  }

  loadData(silent = false): void {
    if (!silent) {
      this.loading.set(true);
    }
    this.errorMessage.set(null);

    forkJoin({
      requests: this.api.getMyAccessRequests(),
      grants: this.api.getMyAccessGrants(),
    }).subscribe({
      next: ({ requests, grants }) => {
        this.requests.set(requests);
        this.grants.set(grants);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.loading.set(false);
        this.errorMessage.set(extractApiErrorMessage(err, 'Failed to load your access history.'));
      },
    });
  }

  remainingLabel(grant: AccessGrantResponseDto): string {
    this.nowTick();
    return formatRemainingDuration(grant.expiresAtUtc, grant.isActive);
  }

  resolveGrantBadge(grant: AccessGrantResponseDto): string {
    if (grant.isActive) {
      return 'Active';
    }
    const expiresAt = Date.parse(grant.expiresAtUtc);
    if (!Number.isNaN(expiresAt) && expiresAt <= Date.now()) {
      return 'Expired';
    }
    return 'Revoked';
  }
}
