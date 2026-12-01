import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, interval, of } from 'rxjs';
import {
  AccessGrantResponseDto,
  AccessRequestResponseDto,
  CatalogCategoryDto,
  CatalogPermissionDto,
  CatalogResourceDto,
} from '../../core/models/access-flow.models';
import { AccessApiService } from '../../core/services/access-api.service';
import { AuthService } from '../../core/services/auth.service';
import { SignalRService } from '../../core/services/signalr.service';
import { ToastService } from '../../core/services/toast.service';
import { formatRemainingDuration } from '../../core/utils/duration.util';
import { extractApiErrorMessage } from '../../core/utils/http-error.util';
import { ActivePermissionsBannerComponent } from '../../shared/components/active-permissions-banner.component';

interface FlattenedResourceItem {
  categoryId: number;
  categoryName: string;
  resource: CatalogResourceDto;
}

interface SelectedPermissionTarget {
  categoryName: string;
  resource: CatalogResourceDto;
  permission: CatalogPermissionDto;
}

@Component({
  selector: 'app-catalog',
  standalone: true,
  imports: [FormsModule, RouterLink, ActivePermissionsBannerComponent],
  template: `
    <div class="space-y-6">
      <!-- Page Header -->
      <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 class="text-2xl font-bold tracking-tight text-slate-900">Resource Catalog</h1>
          <p class="mt-1 text-sm text-slate-500">
            Browse protected enterprise resources and request time-bound permissions.
          </p>
        </div>

        <div class="flex items-center gap-2.5">
          @if (!isEmployee()) {
            <span
              class="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-800 ring-1 ring-amber-600/20"
            >
              Read-only catalog view ({{ auth.primaryRole() }} role)
            </span>
          }
          <button
            type="button"
            (click)="loadCatalogData()"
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
      <app-active-permissions-banner [grants]="myGrants()" />

      <!-- Filter & Search Bar -->
      <div class="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div class="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <!-- Category Pills -->
          <div class="flex flex-wrap items-center gap-2">
            <button
              type="button"
              (click)="selectedCategoryId.set(null)"
              class="rounded-full px-3.5 py-1.5 text-xs font-semibold transition"
              [class]="
                selectedCategoryId() === null
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              "
            >
              All Categories ({{ totalResourceCount() }})
            </button>

            @for (cat of categories(); track cat.categoryId) {
              <button
                type="button"
                (click)="selectedCategoryId.set(cat.categoryId)"
                class="rounded-full px-3.5 py-1.5 text-xs font-semibold transition"
                [class]="
                  selectedCategoryId() === cat.categoryId
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                "
              >
                {{ cat.name }} ({{ cat.resources.length }})
              </button>
            }
          </div>

          <!-- Search Input -->
          <div class="relative w-full lg:w-72">
            <svg
              class="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
              viewBox="0 0 20 20"
              fill="currentColor"
            >
              <path
                fill-rule="evenodd"
                d="M9 3.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11ZM2 9a7 7 0 1 1 12.452 4.391l3.328 3.329a.75.75 0 1 1-1.06 1.06l-3.329-3.328A7 7 0 0 1 2 9Z"
                clip-rule="evenodd"
              />
            </svg>
            <input
              type="text"
              [ngModel]="searchQuery()"
              (ngModelChange)="searchQuery.set($event)"
              placeholder="Search resource, code, operation..."
              class="block w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
            />
          </div>
        </div>
      </div>

      <!-- Content States -->
      @if (loading()) {
        <div class="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          @for (skeleton of [1, 2, 3, 4, 5, 6]; track skeleton) {
            <div class="animate-pulse rounded-2xl border border-slate-200 bg-white p-5">
              <div class="h-4 w-24 rounded bg-slate-200"></div>
              <div class="mt-3 h-5 w-44 rounded bg-slate-200"></div>
              <div class="mt-2 h-5 w-32 rounded bg-slate-100"></div>
              <div class="mt-5 space-y-2.5">
                <div class="h-10 rounded-xl bg-slate-100"></div>
                <div class="h-10 rounded-xl bg-slate-100"></div>
              </div>
            </div>
          }
        </div>
      } @else if (errorMessage()) {
        <div class="rounded-2xl border border-rose-200 bg-white p-8 text-center shadow-xs">
          <p class="text-sm font-semibold text-rose-800">{{ errorMessage() }}</p>
          <button
            type="button"
            (click)="loadCatalogData()"
            class="mt-4 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-600"
          >
            Retry Loading Catalog
          </button>
        </div>
      } @else if (filteredResources().length === 0) {
        <div class="rounded-2xl border border-slate-200 bg-white p-12 text-center shadow-xs">
          <p class="text-base font-semibold text-slate-800">No matching resources found</p>
          <p class="mt-1 text-sm text-slate-500">
            Try clearing your category filter or search query.
          </p>
        </div>
      } @else {
        <div class="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          @for (item of filteredResources(); track item.resource.resourceId) {
            <div
              class="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-slate-300 hover:shadow-md"
            >
              <div>
                <div class="flex items-start justify-between gap-3">
                  <span
                    class="inline-flex items-center rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700"
                  >
                    {{ item.categoryName }}
                  </span>
                  <span
                    class="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-medium text-slate-600"
                  >
                    {{ item.resource.code }}
                  </span>
                </div>

                <h2 class="mt-3 text-base font-bold text-slate-900">
                  {{ item.resource.name }}
                </h2>
              </div>

              <div class="mt-5 space-y-2.5 border-t border-slate-100 pt-4">
                <p class="text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                  Available Permissions
                </p>

                @for (perm of item.resource.permissions; track perm.permissionId) {
                  <div
                    class="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5"
                  >
                    <div class="flex items-center gap-2">
                      <span class="h-2 w-2 rounded-full bg-indigo-500"></span>
                      <span class="text-sm font-semibold text-slate-800">
                        {{ perm.operation }}
                      </span>
                    </div>

                    @if (getActiveGrant(perm.permissionId); as activeGrant) {
                      <span
                        class="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 ring-1 ring-emerald-600/20 ring-inset"
                      >
                        <span class="relative flex h-1.5 w-1.5">
                          <span
                            class="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75"
                          ></span>
                          <span class="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-500"></span>
                        </span>
                        Active • {{ formatRemaining(activeGrant) }}
                      </span>
                    } @else if (hasOpenRequest(perm.permissionId)) {
                      <span
                        class="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800 ring-1 ring-amber-600/20 ring-inset"
                      >
                        <span class="h-1.5 w-1.5 rounded-full bg-amber-500"></span>
                        Pending Approval
                      </span>
                    } @else if (isEmployee()) {
                      <button
                        type="button"
                        (click)="openRequestModal(item, perm)"
                        class="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-600"
                      >
                        Request Access
                      </button>
                    } @else {
                      <span
                        title="Only Employee accounts can submit new access requests"
                        class="rounded-lg bg-slate-200/80 px-2.5 py-1 text-[11px] font-medium text-slate-600"
                      >
                        Employee Only
                      </span>
                    }
                  </div>
                } @empty {
                  <p class="text-xs text-slate-400">No permissions configured.</p>
                }
              </div>
            </div>
          }
        </div>
      }

      <!-- Request Access Modal -->
      @if (selectedTarget(); as target) {
        <div
          class="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
          (click)="closeModal()"
        >
          <div
            class="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
            (click)="$event.stopPropagation()"
          >
            <div class="flex items-start justify-between border-b border-slate-100 px-6 py-4">
              <div>
                <h3 class="text-lg font-bold text-slate-900">Request Just-In-Time Access</h3>
                <p class="mt-0.5 text-xs text-slate-500">
                  Requires Manager approval followed by IT provisioning.
                </p>
              </div>
              <button
                type="button"
                (click)="closeModal()"
                class="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                aria-label="Close modal"
              >
                <svg class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                  <path
                    d="M6.28 5.22a.75.75 0 0 0-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 1 0 1.06 1.06L10 11.06l3.72 3.72a.75.75 0 1 0 1.06-1.06L11.06 10l3.72-3.72a.75.75 0 0 0-1.06-1.06L10 8.94 6.28 5.22Z"
                  />
                </svg>
              </button>
            </div>

            <div class="space-y-4 p-6">
              <!-- Target Summary -->
              <div class="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p class="text-xs font-medium text-slate-500">{{ target.categoryName }}</p>
                    <p class="text-sm font-bold text-slate-900">{{ target.resource.name }}</p>
                  </div>
                  <div class="flex items-center gap-2">
                    <span
                      class="rounded-md bg-white px-2 py-1 font-mono text-xs text-slate-600 ring-1 ring-slate-200"
                    >
                      {{ target.resource.code }}
                    </span>
                    <span
                      class="rounded-md bg-indigo-600 px-2.5 py-1 text-xs font-semibold text-white"
                    >
                      {{ target.permission.operation }}
                    </span>
                  </div>
                </div>
              </div>

              @if (modalError()) {
                <div
                  class="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800"
                >
                  {{ modalError() }}
                </div>
              }

              <!-- Duration -->
              <div>
                <label for="durationDays" class="block text-xs font-semibold text-slate-700">
                  Requested Duration (Days)
                </label>
                <div class="mt-1.5 flex items-center gap-3">
                  <input
                    id="durationDays"
                    type="number"
                    min="1"
                    max="90"
                    [ngModel]="requestedDurationDays()"
                    (ngModelChange)="requestedDurationDays.set($event)"
                    class="w-28 rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
                  />
                  <div class="flex flex-wrap gap-1.5">
                    @for (preset of [1, 3, 7, 14, 30]; track preset) {
                      <button
                        type="button"
                        (click)="requestedDurationDays.set(preset)"
                        class="rounded-lg border px-2.5 py-1 text-xs font-medium transition"
                        [class]="
                          requestedDurationDays() === preset
                            ? 'border-indigo-500 bg-indigo-50 text-indigo-700'
                            : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                        "
                      >
                        {{ preset }}d
                      </button>
                    }
                  </div>
                </div>
                <p class="mt-1 text-[11px] text-slate-400">Allowed range: 1 to 90 days.</p>
              </div>

              <!-- Justification -->
              <div>
                <label for="reason" class="block text-xs font-semibold text-slate-700">
                  Justification Reason
                </label>
                <textarea
                  id="reason"
                  rows="3"
                  [ngModel]="reason()"
                  (ngModelChange)="reason.set($event)"
                  placeholder="Explain why you need temporary access (e.g. Investigating Q4 escalated customer tickets)..."
                  class="mt-1.5 block w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
                ></textarea>
              </div>
            </div>

            <div class="flex items-center justify-between border-t border-slate-100 bg-slate-50 px-6 py-4">
              <a
                routerLink="/my-access"
                class="text-xs font-medium text-slate-500 hover:text-slate-700"
              >
                View My Requests →
              </a>
              <div class="flex items-center gap-2.5">
                <button
                  type="button"
                  (click)="closeModal()"
                  [disabled]="submitting()"
                  class="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  (click)="submitRequest()"
                  [disabled]="submitting()"
                  class="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-600 disabled:opacity-60"
                >
                  @if (submitting()) {
                    <span
                      class="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent"
                    ></span>
                    <span>Submitting...</span>
                  } @else {
                    <span>Submit Request</span>
                  }
                </button>
              </div>
            </div>
          </div>
        </div>
      }
    </div>
  `,
})
export class CatalogComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly api = inject(AccessApiService);
  private readonly signalr = inject(SignalRService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  readonly categories = signal<CatalogCategoryDto[]>([]);
  readonly myGrants = signal<AccessGrantResponseDto[]>([]);
  readonly myRequests = signal<AccessRequestResponseDto[]>([]);
  readonly loading = signal(true);
  readonly errorMessage = signal<string | null>(null);

  readonly selectedCategoryId = signal<number | null>(null);
  readonly searchQuery = signal('');

  readonly selectedTarget = signal<SelectedPermissionTarget | null>(null);
  readonly requestedDurationDays = signal<number>(7);
  readonly reason = signal('');
  readonly submitting = signal(false);
  readonly modalError = signal<string | null>(null);

  private readonly nowTick = signal(Date.now());

  readonly isEmployee = computed(() => this.auth.hasRole('Employee'));

  readonly totalResourceCount = computed(() =>
    this.categories().reduce((acc, c) => acc + c.resources.length, 0)
  );

  private readonly activeGrantsMap = computed(() => {
    const map = new Map<number, AccessGrantResponseDto>();
    for (const grant of this.myGrants()) {
      if (grant.isActive) {
        map.set(grant.permissionId, grant);
      }
    }
    return map;
  });

  private readonly openRequestPermissionIds = computed(() => {
    const set = new Set<number>();
    for (const req of this.myRequests()) {
      if (req.stage === 'PendingManager' || req.stage === 'PendingIT') {
        set.add(req.permissionId);
      }
    }
    return set;
  });

  readonly filteredResources = computed<FlattenedResourceItem[]>(() => {
    const activeCatId = this.selectedCategoryId();
    const query = this.searchQuery().trim().toLowerCase();

    const flattened: FlattenedResourceItem[] = [];
    for (const category of this.categories()) {
      if (activeCatId !== null && category.categoryId !== activeCatId) {
        continue;
      }

      for (const resource of category.resources) {
        if (!query) {
          flattened.push({
            categoryId: category.categoryId,
            categoryName: category.name,
            resource,
          });
          continue;
        }

        const matchesResource =
          resource.name.toLowerCase().includes(query) ||
          resource.code.toLowerCase().includes(query) ||
          category.name.toLowerCase().includes(query) ||
          resource.permissions.some((p) => p.operation.toLowerCase().includes(query));

        if (matchesResource) {
          flattened.push({
            categoryId: category.categoryId,
            categoryName: category.name,
            resource,
          });
        }
      }
    }

    return flattened;
  });

  ngOnInit(): void {
    this.loadCatalogData();

    this.signalr.liveEvent$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.loadCatalogData(true);
    });

    interval(30_000)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.nowTick.set(Date.now()));
  }

  loadCatalogData(silent = false): void {
    if (!silent) {
      this.loading.set(true);
    }
    this.errorMessage.set(null);

    forkJoin({
      categories: this.api.getCatalog(),
      grants: this.api.getMyAccessGrants().pipe(catchError(() => of([] as AccessGrantResponseDto[]))),
      requests: this.api
        .getMyAccessRequests()
        .pipe(catchError(() => of([] as AccessRequestResponseDto[]))),
    }).subscribe({
      next: ({ categories, grants, requests }) => {
        this.categories.set(categories);
        this.myGrants.set(grants);
        this.myRequests.set(requests);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.loading.set(false);
        this.errorMessage.set(extractApiErrorMessage(err, 'Failed to load resource catalog.'));
      },
    });
  }

  getActiveGrant(permissionId: number): AccessGrantResponseDto | undefined {
    return this.activeGrantsMap().get(permissionId);
  }

  hasOpenRequest(permissionId: number): boolean {
    return this.openRequestPermissionIds().has(permissionId);
  }

  formatRemaining(grant: AccessGrantResponseDto): string {
    this.nowTick();
    return formatRemainingDuration(grant.expiresAtUtc, grant.isActive);
  }

  openRequestModal(item: FlattenedResourceItem, permission: CatalogPermissionDto): void {
    this.selectedTarget.set({
      categoryName: item.categoryName,
      resource: item.resource,
      permission,
    });
    this.requestedDurationDays.set(7);
    this.reason.set('');
    this.modalError.set(null);
  }

  closeModal(): void {
    if (this.submitting()) {
      return;
    }
    this.selectedTarget.set(null);
    this.modalError.set(null);
  }

  submitRequest(): void {
    const target = this.selectedTarget();
    if (!target) {
      return;
    }

    const duration = Number(this.requestedDurationDays());
    if (!Number.isInteger(duration) || duration < 1 || duration > 90) {
      this.modalError.set('Requested duration must be a whole number between 1 and 90 days.');
      return;
    }

    const trimmedReason = this.reason().trim();
    if (trimmedReason.length < 3) {
      this.modalError.set('Please enter a justification reason (at least 3 characters).');
      return;
    }

    this.modalError.set(null);
    this.submitting.set(true);

    this.api
      .createAccessRequest({
        permissionId: target.permission.permissionId,
        reason: trimmedReason,
        requestedDurationDays: duration,
      })
      .subscribe({
        next: (created) => {
          this.submitting.set(false);
          this.selectedTarget.set(null);
          this.myRequests.update((reqs) => [created, ...reqs]);
          this.toast.success(
            `Request #${created.requestId} for ${created.resourceName} (${created.operation}) submitted for Manager approval.`,
            'Request Submitted'
          );
          this.loadCatalogData(true);
        },
        error: (err: unknown) => {
          this.submitting.set(false);
          const msg = extractApiErrorMessage(err, 'Failed to submit access request.');
          this.modalError.set(msg);

          if (err instanceof HttpErrorResponse && err.status === 409) {
            this.toast.warning(msg, 'Duplicate or Active Request');
          } else {
            this.toast.error(msg, 'Request Failed');
          }
        },
      });
  }
}
