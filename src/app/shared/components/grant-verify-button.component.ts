import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, OnInit, effect, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AccessGrantResponseDto } from '../../core/models/access-flow.models';
import { AccessApiService } from '../../core/services/access-api.service';
import { SignalRService } from '../../core/services/signalr.service';
import { ToastService } from '../../core/services/toast.service';
import { extractApiErrorMessage } from '../../core/utils/http-error.util';

type VerifyStatus =
  | { kind: 'idle' }
  | { kind: 'authorized'; verifiedAt: Date }
  | { kind: 'blocked'; verifiedAt: Date }
  | { kind: 'error'; message: string; verifiedAt: Date };

@Component({
  selector: 'app-grant-verify-button',
  standalone: true,
  imports: [DatePipe],
  template: `
    @if (grant().resourceCode === 'complaints-report') {
      <div class="flex flex-wrap items-center justify-between gap-2.5">
        <button
          type="button"
          (click)="verifyAccess()"
          [disabled]="verifying()"
          class="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-60"
          [class]="
            grant().isActive
              ? 'border-emerald-300 bg-white text-emerald-800 hover:bg-emerald-50'
              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          "
        >
          @if (verifying()) {
            <span
              class="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent"
            ></span>
            <span>Verifying...</span>
          } @else {
            <svg class="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                d="M9 12.75 11.25 15 15 9.75m-3-7.036A11.959 11.959 0 0 1 3.598 6 11.99 11.99 0 0 0 3 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285Z"
              />
            </svg>
            <span>Verify Access</span>
          }
        </button>

        @switch (status().kind) {
          @case ('authorized') {
            @if (authorizedStatus(); as ok) {
              <div class="flex flex-wrap items-center gap-2">
                <span
                  class="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800 ring-1 ring-emerald-600/20"
                >
                  <span class="h-1.5 w-1.5 rounded-full bg-emerald-600"></span>
                  Access Verified — Authorized
                </span>
                <span class="text-[11px] text-slate-500">
                  {{ ok.verifiedAt | date: 'mediumTime' }}
                </span>
              </div>
            }
          }
          @case ('blocked') {
            @if (blockedStatus(); as blocked) {
              <div class="flex flex-wrap items-center gap-2">
                <span
                  class="inline-flex items-center gap-1.5 rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-semibold text-rose-800 ring-1 ring-rose-600/20"
                >
                  <span class="h-1.5 w-1.5 rounded-full bg-rose-600"></span>
                  Access Blocked — Grant Expired or Revoked
                </span>
                <span class="text-[11px] text-slate-500">
                  {{ blocked.verifiedAt | date: 'mediumTime' }}
                </span>
              </div>
            }
          }
          @case ('error') {
            @if (errorStatus(); as err) {
              <span
                class="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800 ring-1 ring-amber-600/20"
              >
                {{ err.message }}
              </span>
            }
          }
        }
      </div>
    }
  `,
})
export class GrantVerifyButtonComponent implements OnInit {
  private readonly api = inject(AccessApiService);
  private readonly toast = inject(ToastService);
  private readonly signalr = inject(SignalRService);
  private readonly destroyRef = inject(DestroyRef);

  readonly grant = input.required<AccessGrantResponseDto>();

  readonly verifying = signal(false);
  readonly status = signal<VerifyStatus>({ kind: 'idle' });

  private lastActiveState: boolean | null = null;

  constructor() {
    effect(() => {
      const currentActive = this.grant().isActive;
      if (this.lastActiveState !== null && this.lastActiveState !== currentActive) {
        this.status.set({ kind: 'idle' });
      }
      this.lastActiveState = currentActive;
    });
  }

  ngOnInit(): void {
    this.signalr.liveEvent$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((event) => {
      const type = event.type.toLowerCase();
      if (type.includes('provision') || type.includes('revok')) {
        this.status.set({ kind: 'idle' });
      }
    });
  }

  authorizedStatus() {
    const current = this.status();
    return current.kind === 'authorized' ? current : null;
  }

  blockedStatus() {
    const current = this.status();
    return current.kind === 'blocked' ? current : null;
  }

  errorStatus() {
    const current = this.status();
    return current.kind === 'error' ? current : null;
  }

  verifyAccess(): void {
    this.verifying.set(true);

    // Background authorization check; underlying records stay hidden/redacted for privacy.
    this.api.getComplaintsReport().subscribe({
      next: () => {
        const verifiedAt = new Date();
        this.verifying.set(false);
        this.status.set({ kind: 'authorized', verifiedAt });
        this.toast.success('Access Verified — Authorized.', 'Access Check');
      },
      error: (err: unknown) => {
        const verifiedAt = new Date();
        this.verifying.set(false);

        if (err instanceof HttpErrorResponse && err.status === 403) {
          this.status.set({ kind: 'blocked', verifiedAt });
          this.toast.warning('Access Blocked — Grant Expired or Revoked.', 'Access Check');
          return;
        }

        const message = extractApiErrorMessage(err, 'Verification could not be completed.');
        this.status.set({ kind: 'error', message, verifiedAt });
        this.toast.error(message, 'Verification Failed');
      },
    });
  }
}
