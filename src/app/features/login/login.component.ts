import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { DEMO_ACCOUNTS, DemoAccount } from '../../core/constants/demo-accounts';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { extractApiErrorMessage } from '../../core/utils/http-error.util';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <div class="min-h-screen bg-slate-50 lg:grid lg:grid-cols-12">
      <!-- Left Showcase Panel -->
      <div
        class="relative hidden flex-col justify-between overflow-hidden bg-slate-900 p-10 text-white lg:col-span-5 lg:flex xl:p-14"
      >
        <div
          class="pointer-events-none absolute -top-24 -right-24 h-80 w-80 rounded-full bg-indigo-500/20 blur-3xl"
        ></div>
        <div
          class="pointer-events-none absolute -bottom-24 -left-24 h-80 w-80 rounded-full bg-emerald-500/10 blur-3xl"
        ></div>

        <div class="relative z-10">
          <div class="flex items-center gap-3">
            <div
              class="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500 text-white shadow-lg shadow-indigo-500/30"
            >
              <svg class="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  d="M9 12.75 11.25 15 15 9.75m-3-7.036A11.959 11.959 0 0 1 3.598 6 11.99 11.99 0 0 0 3 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285Z"
                />
              </svg>
            </div>
            <div>
              <h1 class="text-lg font-bold tracking-tight">AccessFlow</h1>
              <p class="text-xs font-medium text-slate-400">Just-In-Time RBAC Portal</p>
            </div>
          </div>

          <div class="mt-14">
            <span
              class="inline-flex items-center gap-2 rounded-full bg-indigo-500/15 px-3 py-1 text-xs font-medium text-indigo-300 ring-1 ring-indigo-400/25"
            >
              <span class="h-1.5 w-1.5 rounded-full bg-emerald-400"></span>
              Zero Standing Privileges
            </span>
            <h2 class="mt-5 text-3xl leading-tight font-bold tracking-tight text-white">
              Time-bound access governance, verified in real time.
            </h2>
            <p class="mt-4 text-sm leading-relaxed text-slate-300">
              Eliminate permanent over-privileged roles. Employees request scoped permissions with
              justification, managers approve, and IT provisions expiring grants backed by real-time
              policy enforcement and immutable audit events.
            </p>
          </div>

          <div class="mt-10 space-y-4">
            <div class="flex items-start gap-3.5 rounded-xl border border-slate-800 bg-slate-800/40 p-4">
              <span
                class="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-sky-500/20 text-xs font-bold text-sky-300"
              >
                1
              </span>
              <div>
                <p class="text-sm font-semibold text-white">Scoped Request & Justification</p>
                <p class="mt-0.5 text-xs text-slate-400">
                  Employees pick a resource operation and duration (1–90 days).
                </p>
              </div>
            </div>

            <div class="flex items-start gap-3.5 rounded-xl border border-slate-800 bg-slate-800/40 p-4">
              <span
                class="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-amber-500/20 text-xs font-bold text-amber-300"
              >
                2
              </span>
              <div>
                <p class="text-sm font-semibold text-white">Dual-Stage Approval Workflow</p>
                <p class="mt-0.5 text-xs text-slate-400">
                  Manager validates business need, then IT activates the JIT grant.
                </p>
              </div>
            </div>

            <div class="flex items-start gap-3.5 rounded-xl border border-slate-800 bg-slate-800/40 p-4">
              <span
                class="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-xs font-bold text-emerald-300"
              >
                3
              </span>
              <div>
                <p class="text-sm font-semibold text-white">Live Enforcement & Instant Revocation</p>
                <p class="mt-0.5 text-xs text-slate-400">
                  Dynamic policy checks verify active grants per request and revoke immediately.
                </p>
              </div>
            </div>
          </div>
        </div>

        <p class="relative z-10 text-xs text-slate-500">
          AccessFlow Demo Console · Powered by ASP.NET Core & Angular Signals
        </p>
      </div>

      <!-- Right Auth Form Panel -->
      <div class="flex min-h-screen flex-col justify-center px-4 py-10 sm:px-8 lg:col-span-7 lg:px-14">
        <div class="mx-auto w-full max-w-md">
          <!-- Mobile Logo -->
          <div class="mb-8 flex items-center gap-3 lg:hidden">
            <div
              class="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-white"
            >
              <svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  d="M9 12.75 11.25 15 15 9.75m-3-7.036A11.959 11.959 0 0 1 3.598 6 11.99 11.99 0 0 0 3 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285Z"
                />
              </svg>
            </div>
            <div>
              <h1 class="text-lg font-bold text-slate-900">AccessFlow</h1>
              <p class="text-xs text-slate-500">Just-In-Time RBAC Portal</p>
            </div>
          </div>

          @if (auth.isAuthenticated()) {
            <div
              class="mb-5 flex items-center justify-between rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-xs text-indigo-900"
            >
              <span>
                Signed in as <strong>{{ auth.currentUser()?.displayName }}</strong>
                ({{ auth.primaryRole() }})
              </span>
              <a
                [routerLink]="auth.getDefaultRoute()"
                class="font-semibold text-indigo-700 underline underline-offset-2 hover:text-indigo-900"
              >
                Open Workspace →
              </a>
            </div>
          }

          <div class="rounded-2xl border border-slate-200 bg-white p-7 shadow-sm sm:p-8">
            <div>
              <h2 class="text-xl font-bold tracking-tight text-slate-900">Sign in to AccessFlow</h2>
              <p class="mt-1 text-sm text-slate-500">
                Enter your corporate credentials or use a demo persona below.
              </p>
            </div>

            @if (errorMessage()) {
              <div
                class="mt-5 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-800"
              >
                <svg class="mt-0.5 h-4 w-4 shrink-0 text-rose-600" viewBox="0 0 20 20" fill="currentColor">
                  <path
                    fill-rule="evenodd"
                    d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16ZM8.28 7.22a.75.75 0 0 0-1.06 1.06L8.94 10l-1.72 1.72a.75.75 0 1 0 1.06 1.06L10 11.06l1.72 1.72a.75.75 0 1 0 1.06-1.06L11.06 10l1.72-1.72a.75.75 0 0 0-1.06-1.06L10 8.94 8.28 7.22Z"
                    clip-rule="evenodd"
                  />
                </svg>
                <span>{{ errorMessage() }}</span>
              </div>
            }

            <form [formGroup]="loginForm" (ngSubmit)="submitForm()" class="mt-6 space-y-4">
              <div>
                <label for="email" class="block text-xs font-semibold text-slate-700">
                  Email Address
                </label>
                <input
                  id="email"
                  type="email"
                  formControlName="email"
                  autocomplete="email"
                  placeholder="name@accessflow.com"
                  class="mt-1.5 block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
                />
                @if (loginForm.controls.email.touched && loginForm.controls.email.invalid) {
                  <p class="mt-1 text-xs text-rose-600">Enter a valid email address.</p>
                }
              </div>

              <div>
                <label for="password" class="block text-xs font-semibold text-slate-700">
                  Password
                </label>
                <div class="relative mt-1.5">
                  <input
                    id="password"
                    [type]="showPassword() ? 'text' : 'password'"
                    formControlName="password"
                    autocomplete="current-password"
                    placeholder="••••••••"
                    class="block w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-16 pl-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
                  />
                  <button
                    type="button"
                    (click)="showPassword.set(!showPassword())"
                    class="absolute inset-y-0 right-2 flex items-center px-2 text-xs font-medium text-slate-500 hover:text-slate-700"
                  >
                    {{ showPassword() ? 'Hide' : 'Show' }}
                  </button>
                </div>
                @if (loginForm.controls.password.touched && loginForm.controls.password.invalid) {
                  <p class="mt-1 text-xs text-rose-600">Password is required.</p>
                }
              </div>

              <button
                type="submit"
                [disabled]="isSubmitting()"
                class="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-600 focus:ring-2 focus:ring-indigo-500/40 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
              >
                @if (isSubmitting() && activePersonaId() === null) {
                  <span
                    class="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent"
                  ></span>
                  <span>Signing in...</span>
                } @else {
                  <span>Sign In</span>
                }
              </button>
            </form>
          </div>

          <!-- One-Click Demo Personas -->
          <div class="mt-6">
            <div class="flex items-center gap-3">
              <div class="h-px flex-1 bg-slate-200"></div>
              <span class="text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                One-Click Demo Personas
              </span>
              <div class="h-px flex-1 bg-slate-200"></div>
            </div>

            <div class="mt-4 grid gap-3 sm:grid-cols-3">
              @for (account of demoAccounts; track account.id) {
                <button
                  type="button"
                  [disabled]="isSubmitting()"
                  (click)="loginWithPersona(account)"
                  class="group flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-3.5 text-left shadow-xs transition hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-md disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <div>
                    <div class="flex items-center justify-between gap-2">
                      <span
                        class="flex h-8 w-8 items-center justify-center rounded-lg text-xs font-bold ring-1 ring-inset"
                        [class]="account.accentClass"
                      >
                        {{ account.initials }}
                      </span>

                      @if (activePersonaId() === account.id) {
                        <span
                          class="h-4 w-4 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent"
                        ></span>
                      } @else {
                        <span
                          class="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700 group-hover:bg-indigo-50 group-hover:text-indigo-700"
                        >
                          {{ account.roleLabel }}
                        </span>
                      }
                    </div>

                    <p class="mt-2.5 text-sm font-semibold text-slate-900">
                      {{ account.displayName }}
                    </p>
                    <p class="mt-0.5 truncate font-mono text-[10px] text-slate-400">
                      {{ account.email }}
                    </p>
                  </div>

                  <p class="mt-2 text-[11px] leading-snug text-slate-500">
                    {{ account.description }}
                  </p>
                </button>
              }
            </div>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class LoginComponent {
  readonly auth = inject(AuthService);
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  readonly demoAccounts = DEMO_ACCOUNTS;

  readonly showPassword = signal(false);
  readonly isSubmitting = signal(false);
  readonly activePersonaId = signal<string | null>(null);
  readonly errorMessage = signal<string | null>(null);

  readonly loginForm = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required]],
  });

  submitForm(): void {
    if (this.loginForm.invalid) {
      this.loginForm.markAllAsTouched();
      return;
    }

    const { email, password } = this.loginForm.getRawValue();
    this.performLogin(email.trim(), password, null);
  }

  loginWithPersona(account: DemoAccount): void {
    this.loginForm.patchValue({
      email: account.email,
      password: account.password,
    });
    this.performLogin(account.email, account.password, account.id);
  }

  private performLogin(email: string, password: string, personaId: string | null): void {
    this.errorMessage.set(null);
    this.isSubmitting.set(true);
    this.activePersonaId.set(personaId);

    this.auth.login({ email, password }).subscribe({
      next: (user) => {
        this.isSubmitting.set(false);
        this.activePersonaId.set(null);
        this.toast.success(`Signed in as ${user.displayName}.`, 'Welcome to AccessFlow');
        void this.router.navigate([this.auth.getDefaultRoute()]);
      },
      error: (err: unknown) => {
        this.isSubmitting.set(false);
        this.activePersonaId.set(null);
        this.errorMessage.set(
          extractApiErrorMessage(err, 'Invalid credentials. Please verify your email and password.')
        );
      },
    });
  }
}
