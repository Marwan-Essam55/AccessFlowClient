import { DatePipe } from '@angular/common';
import { Component, DestroyRef, OnInit, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { interval } from 'rxjs';
import { AccessGrantResponseDto } from '../../core/models/access-flow.models';
import { formatRemainingDuration } from '../../core/utils/duration.util';
import { GrantVerifyButtonComponent } from './grant-verify-button.component';

@Component({
  selector: 'app-active-permissions-banner',
  standalone: true,
  imports: [DatePipe, GrantVerifyButtonComponent],
  template: `
    @if (activeGrants().length > 0) {
      <section
        class="rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50/90 via-white to-emerald-50/40 p-5 shadow-xs ring-1 ring-emerald-500/10"
      >
        <div class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div class="flex items-center gap-2.5">
            <div
              class="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-xs"
            >
              <svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  d="M9 12.75 11.25 15 15 9.75m-3-7.036A11.959 11.959 0 0 1 3.598 6 11.99 11.99 0 0 0 3 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285Z"
                />
              </svg>
            </div>
            <div>
              <h2 class="text-base font-bold tracking-tight text-slate-900">
                Your Active Permissions
              </h2>
              <p class="text-xs text-slate-500">
                Time-bound permissions currently active on your account.
              </p>
            </div>
          </div>

          <span
            class="inline-flex items-center gap-1.5 self-start rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800 sm:self-center"
          >
            <span class="relative flex h-2 w-2">
              <span
                class="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-75"
              ></span>
              <span class="relative inline-flex h-2 w-2 rounded-full bg-emerald-600"></span>
            </span>
            {{ activeGrants().length }} Active
            {{ activeGrants().length === 1 ? 'Grant' : 'Grants' }}
          </span>
        </div>

        <div class="mt-4 grid gap-4 md:grid-cols-2">
          @for (grant of activeGrants(); track grant.grantId) {
            <div
              class="flex flex-col justify-between rounded-xl border border-emerald-200/90 bg-white p-4 shadow-xs"
            >
              <div>
                <!-- Prominent Duration Remaining Badge -->
                <div class="flex flex-wrap items-center justify-between gap-2">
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

                  <span class="font-mono text-[11px] font-medium text-slate-400">
                    Grant #{{ grant.grantId }}
                  </span>
                </div>

                <!-- Resource Name & Operation Pill -->
                <div class="mt-3 flex flex-wrap items-center gap-2">
                  <h3 class="text-sm font-bold text-slate-900">{{ grant.resourceName }}</h3>
                  <span
                    class="rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700"
                  >
                    {{ grant.operation }}
                  </span>
                </div>

                <!-- Activated By & Exact Expiration -->
                <div class="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                  <span>
                    Activated by <strong class="text-slate-700">{{ grant.activatedByName }}</strong>
                  </span>
                  <span>
                    Expires
                    <strong class="text-slate-700">
                      {{ grant.expiresAtUtc | date: 'MMM d, y · h:mm a' }}
                    </strong>
                  </span>
                </div>
              </div>

              @if (grant.resourceCode === 'complaints-report') {
                <div class="mt-3.5 border-t border-slate-100 pt-3">
                  <app-grant-verify-button [grant]="grant" />
                </div>
              }
            </div>
          }
        </div>
      </section>
    }
  `,
})
export class ActivePermissionsBannerComponent implements OnInit {
  private readonly destroyRef = inject(DestroyRef);

  readonly grants = input.required<AccessGrantResponseDto[]>();

  private readonly nowTick = signal(Date.now());

  readonly activeGrants = computed(() => this.grants().filter((g) => g.isActive));

  ngOnInit(): void {
    interval(30_000)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.nowTick.set(Date.now()));
  }

  remainingLabel(grant: AccessGrantResponseDto): string {
    this.nowTick();
    return formatRemainingDuration(grant.expiresAtUtc, grant.isActive);
  }
}
