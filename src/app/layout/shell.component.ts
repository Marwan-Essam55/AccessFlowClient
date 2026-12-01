import { DatePipe } from '@angular/common';
import {
  Component,
  DestroyRef,
  HostListener,
  OnInit,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Observable, Subject, catchError, forkJoin, map, of, switchMap } from 'rxjs';
import { DEMO_ACCOUNTS, DemoAccount } from '../core/constants/demo-accounts';
import { CurrentUser, NotificationItem } from '../core/models/access-flow.models';
import { AccessApiService } from '../core/services/access-api.service';
import { AuthService } from '../core/services/auth.service';
import { HydratedAlertInput, SignalRService } from '../core/services/signalr.service';
import { ToastService } from '../core/services/toast.service';
import { formatRemainingDuration } from '../core/utils/duration.util';
import { extractApiErrorMessage } from '../core/utils/http-error.util';
import { StageBadgeComponent } from '../shared/components/stage-badge.component';

interface NavItem {
  label: string;
  route: string;
  section: 'workspace' | 'governance';
  roles?: string[];
  icon: 'catalog' | 'access' | 'manager' | 'it';
}

const NAV_ITEMS: NavItem[] = [
  {
    label: 'Resource Catalog',
    route: '/catalog',
    section: 'workspace',
    icon: 'catalog',
  },
  {
    label: 'My Access',
    route: '/my-access',
    section: 'workspace',
    icon: 'access',
  },
  {
    label: 'Manager Approvals',
    route: '/manager/approvals',
    section: 'governance',
    roles: ['Manager'],
    icon: 'manager',
  },
  {
    label: 'IT Admin Console',
    route: '/it/console',
    section: 'governance',
    roles: ['IT'],
    icon: 'it',
  },
];

@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, DatePipe, StageBadgeComponent],
  template: `
    <div class="min-h-screen bg-slate-50 text-slate-900 lg:flex">
      <!-- Mobile sidebar backdrop -->
      @if (mobileNavOpen()) {
        <div
          class="fixed inset-0 z-40 bg-slate-900/60 backdrop-blur-xs lg:hidden"
          (click)="mobileNavOpen.set(false)"
        ></div>
      }

      <!-- Dropdown outside-click backdrop -->
      @if (notificationsOpen() || userMenuOpen()) {
        <div class="fixed inset-0 z-30" (click)="closeDropdowns()"></div>
      }

      <!-- Dark Slate-900 Sidebar -->
      <aside
        class="fixed inset-y-0 left-0 z-50 flex w-64 shrink-0 flex-col bg-slate-900 text-slate-100 transition-transform duration-200 lg:static lg:translate-x-0"
        [class.translate-x-0]="mobileNavOpen()"
        [class.-translate-x-full]="!mobileNavOpen()"
      >
        <!-- Brand -->
        <div class="flex h-16 items-center justify-between border-b border-slate-800 px-5">
          <a
            [routerLink]="auth.getDefaultRoute()"
            (click)="mobileNavOpen.set(false)"
            class="flex items-center gap-3"
          >
            <div
              class="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500 text-white shadow-sm shadow-indigo-500/30"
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
              <span class="block text-sm font-bold tracking-tight text-white">AccessFlow</span>
              <span class="block text-[11px] font-medium text-slate-400">JIT RBAC Portal</span>
            </div>
          </a>

          <button
            type="button"
            (click)="mobileNavOpen.set(false)"
            class="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
            aria-label="Close navigation menu"
          >
            <svg class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
              <path
                d="M6.28 5.22a.75.75 0 0 0-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 1 0 1.06 1.06L10 11.06l3.72 3.72a.75.75 0 1 0 1.06-1.06L11.06 10l3.72-3.72a.75.75 0 0 0-1.06-1.06L10 8.94 6.28 5.22Z"
              />
            </svg>
          </button>
        </div>

        <!-- Navigation -->
        <nav class="flex-1 space-y-6 overflow-y-auto px-3 py-5">
          <div>
            <p class="px-3 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
              Workspace
            </p>
            <div class="mt-2 space-y-1">
              @for (item of workspaceNav(); track item.route) {
                <a
                  [routerLink]="item.route"
                  routerLinkActive="bg-indigo-600/20 text-white ring-1 ring-indigo-500/30"
                  (click)="mobileNavOpen.set(false)"
                  class="group flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-300 transition hover:bg-slate-800/80 hover:text-white"
                >
                  <span class="text-slate-400 group-hover:text-white">
                    @switch (item.icon) {
                      @case ('catalog') {
                        <svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
                          <path stroke-linecap="round" stroke-linejoin="round" d="M3.75 6A2.25 2.25 0 0 1 6 3.75h2.25A2.25 2.25 0 0 1 10.5 6v2.25a2.25 2.25 0 0 1-2.25 2.25H6a2.25 2.25 0 0 1-2.25-2.25V6ZM3.75 15.75A2.25 2.25 0 0 1 6 13.5h2.25a2.25 2.25 0 0 1 2.25 2.25V18a2.25 2.25 0 0 1-2.25 2.25H6A2.25 2.25 0 0 1 3.75 18v-2.25ZM13.5 6a2.25 2.25 0 0 1 2.25-2.25H18A2.25 2.25 0 0 1 20.25 6v2.25A2.25 2.25 0 0 1 18 10.5h-2.25a2.25 2.25 0 0 1-2.25-2.25V6ZM13.5 15.75a2.25 2.25 0 0 1 2.25-2.25H18a2.25 2.25 0 0 1 2.25 2.25V18A2.25 2.25 0 0 1 18 20.25h-2.25A2.25 2.25 0 0 1 13.5 18v-2.25Z" />
                        </svg>
                      }
                      @case ('access') {
                        <svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
                          <path stroke-linecap="round" stroke-linejoin="round" d="M15.75 5.25a3 3 0 0 1 3 3m3 0a6 6 0 0 1-7.029 5.912c-.563-.097-1.159.026-1.563.43L10.5 17.25H8.25v2.25H6v2.25H2.25v-2.818c0-.597.237-1.17.659-1.591l6.499-6.499c.404-.404.527-1 .43-1.563A6 6 0 1 1 21.75 8.25Z" />
                        </svg>
                      }
                    }
                  </span>
                  <span>{{ item.label }}</span>
                </a>
              }
            </div>
          </div>

          @if (governanceNav().length > 0) {
            <div>
              <p class="px-3 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                Governance
              </p>
              <div class="mt-2 space-y-1">
                @for (item of governanceNav(); track item.route) {
                  <a
                    [routerLink]="item.route"
                    routerLinkActive="bg-indigo-600/20 text-white ring-1 ring-indigo-500/30"
                    (click)="mobileNavOpen.set(false)"
                    class="group flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-300 transition hover:bg-slate-800/80 hover:text-white"
                  >
                    <span class="text-slate-400 group-hover:text-white">
                      @switch (item.icon) {
                        @case ('manager') {
                          <svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
                            <path stroke-linecap="round" stroke-linejoin="round" d="M11.35 3.836c-.065.21-.1.433-.1.664 0 .414.336.75.75.75h4.5a.75.75 0 0 0 .75-.75 2.25 2.25 0 0 0-.1-.664m-5.8 0A2.251 2.251 0 0 1 13.5 2.25H15c1.012 0 1.867.668 2.15 1.586m-5.8 0c-.376.023-.75.05-1.124.08C9.095 4.01 8.25 4.973 8.25 6.108V8.25m8.9-4.414c.376.023.75.05 1.124.08 1.131.094 1.976 1.057 1.976 2.192V16.5A2.25 2.25 0 0 1 18 18.75h-2.25m-7.5-10.5H4.875c-.621 0-1.125.504-1.125 1.125v11.25c0 .621.504 1.125 1.125 1.125h9.75c.621 0 1.125-.504 1.125-1.125V18.75m-7.5-10.5h6.375c.621 0 1.125.504 1.125 1.125v9.375m-8.25-3 1.5 1.5 3-3.75" />
                          </svg>
                        }
                        @case ('it') {
                          <svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
                            <path stroke-linecap="round" stroke-linejoin="round" d="M5.25 14.25h13.5m-13.5 0a3 3 0 0 1-3-3m3 3a3 3 0 1 0 0 6h13.5a3 3 0 1 0 0-6m-16.5-3a3 3 0 0 1 3-3h13.5a3 3 0 0 1 3 3m-19.5 0a4.5 4.5 0 0 1 .9-2.7L5.737 5.1a3.375 3.375 0 0 1 2.7-1.35h7.126c1.062 0 2.062.5 2.7 1.35l2.587 3.45a4.5 4.5 0 0 1 .9 2.7m0 0a3 3 0 0 1-3 3m0 3h.008v.008h-.008v-.008Zm0-6h.008v.008h-.008v-.008Zm-3 6h.008v.008h-.008v-.008Zm0-6h.008v.008h-.008v-.008Z" />
                          </svg>
                        }
                      }
                    </span>
                    <span>{{ item.label }}</span>
                  </a>
                }
              </div>
            </div>
          }
        </nav>

        <!-- Sidebar Footer -->
        <div class="border-t border-slate-800 p-4">
          <div class="rounded-xl bg-slate-800/70 p-3">
            <div class="flex items-center justify-between text-xs">
              <span class="font-medium text-slate-300">Signed in as</span>
              <span
                class="rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase"
                [class]="sidebarRoleBadgeClass()"
              >
                {{ auth.primaryRole() ?? 'User' }}
              </span>
            </div>
            <p class="mt-1 truncate text-sm font-semibold text-white">
              {{ auth.currentUser()?.displayName }}
            </p>
            <p class="truncate text-xs text-slate-400">{{ auth.currentUser()?.email }}</p>
          </div>
        </div>
      </aside>

      <!-- Main Column -->
      <div class="flex min-w-0 flex-1 flex-col">
        <!-- Top Header -->
        <header
          class="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur-sm sm:px-6 lg:px-8"
        >
          <div class="flex items-center gap-3">
            <button
              type="button"
              (click)="mobileNavOpen.set(true)"
              class="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 lg:hidden"
              aria-label="Open navigation menu"
            >
              <svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5" />
              </svg>
            </button>

            <div class="hidden sm:block">
              <p class="text-xs font-medium text-slate-400">Just-In-Time Access Control</p>
              <p class="text-sm font-semibold text-slate-800">
                Welcome back, {{ auth.currentUser()?.displayName }}
              </p>
            </div>
          </div>

          <div class="flex items-center gap-2.5 sm:gap-3">
            <!-- SignalR Live Status Pill -->
            <button
              type="button"
              (click)="handleSignalRStatusClick()"
              [title]="
                signalr.connectionState() === 'Disconnected'
                  ? 'Click to reconnect SignalR'
                  : 'Real-time notification hub status'
              "
              class="inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition"
              [class]="signalrPillClass()"
            >
              <span class="relative flex h-2 w-2">
                @if (signalr.connectionState() === 'Connected') {
                  <span
                    class="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75"
                  ></span>
                  <span class="relative inline-flex h-2 w-2 rounded-full bg-emerald-500"></span>
                } @else if (
                  signalr.connectionState() === 'Connecting' ||
                  signalr.connectionState() === 'Reconnecting'
                ) {
                  <span
                    class="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-400 opacity-75"
                  ></span>
                  <span class="relative inline-flex h-2 w-2 rounded-full bg-amber-500"></span>
                } @else {
                  <span class="relative inline-flex h-2 w-2 rounded-full bg-slate-400"></span>
                }
              </span>
              <span class="hidden sm:inline">{{ signalrLabel() }}</span>
            </button>

            <!-- Notification Bell Dropdown -->
            <div class="relative z-40">
              <button
                type="button"
                (click)="toggleNotifications()"
                class="relative rounded-lg border border-slate-200 bg-white p-2 text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
                aria-label="Notifications and pending alerts"
              >
                <svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
                  <path
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    d="M14.857 17.082a23.848 23.848 0 0 0 5.454-1.31A8.967 8.967 0 0 1 18 9.75V9A6 6 0 0 0 6 9v.75a8.967 8.967 0 0 1-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 0 1-5.714 0m5.714 0a3 3 0 1 1-5.714 0"
                  />
                </svg>

                @if (signalr.unreadCount() > 0) {
                  <span
                    class="absolute -top-1.5 -right-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-indigo-600 px-1 text-[10px] font-bold text-white ring-2 ring-white"
                  >
                    {{ signalr.unreadCount() > 99 ? '99+' : signalr.unreadCount() }}
                  </span>
                }
              </button>

              @if (notificationsOpen()) {
                <div
                  class="absolute right-0 mt-2 w-80 origin-top-right overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl shadow-slate-900/10 sm:w-96"
                >
                  <div class="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                    <div>
                      <h3 class="text-sm font-semibold text-slate-900">
                        Notifications & Pending Alerts
                      </h3>
                      <p class="text-xs text-slate-500">Live updates & active items</p>
                    </div>
                    <div class="flex items-center gap-2">
                      @if (signalr.unreadCount() > 0) {
                        <button
                          type="button"
                          (click)="signalr.markAllAsRead()"
                          class="text-xs font-medium text-indigo-600 hover:text-indigo-700"
                        >
                          Mark read
                        </button>
                      }
                      @if (signalr.notifications().length > 0) {
                        <button
                          type="button"
                          (click)="signalr.clearNotifications()"
                          class="text-xs font-medium text-slate-400 hover:text-slate-600"
                        >
                          Clear
                        </button>
                      }
                    </div>
                  </div>

                  <div class="max-h-80 divide-y divide-slate-100 overflow-y-auto">
                    @for (item of signalr.notifications(); track item.id) {
                      <button
                        type="button"
                        (click)="onNotificationClick(item)"
                        class="block w-full px-4 py-3 text-left transition hover:bg-slate-50"
                        [class.bg-indigo-50/40]="!item.read"
                      >
                        <div class="flex items-center justify-between gap-2">
                          <app-stage-badge [value]="item.type" />
                          <span class="text-[11px] text-slate-400">
                            {{ item.timestampUtc | date: 'shortTime' }}
                          </span>
                        </div>
                        <p class="mt-1.5 text-xs leading-relaxed text-slate-700">
                          {{ item.message }}
                        </p>
                      </button>
                    } @empty {
                      <div class="px-4 py-8 text-center">
                        <p class="text-sm font-medium text-slate-600">No pending alerts</p>
                        <p class="mt-1 text-xs text-slate-400">
                          Events from requests, approvals, and revocations appear here instantly.
                        </p>
                      </div>
                    }
                  </div>
                </div>
              }
            </div>

            <!-- User Profile + Quick Switch / Logout -->
            <div class="relative z-40">
              <button
                type="button"
                (click)="toggleUserMenu()"
                class="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white py-1.5 pr-3 pl-1.5 transition hover:bg-slate-50"
              >
                <div
                  class="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-900 text-xs font-bold text-white"
                >
                  {{ userInitials() }}
                </div>
                <div class="hidden text-left md:block">
                  <div class="flex items-center gap-1.5">
                    <span class="text-xs font-semibold text-slate-900">
                      {{ auth.currentUser()?.displayName }}
                    </span>
                    <span
                      class="rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ring-inset"
                      [class]="headerRoleBadgeClass()"
                    >
                      {{ auth.primaryRole() ?? 'User' }}
                    </span>
                  </div>
                </div>
                <svg class="h-4 w-4 text-slate-400" viewBox="0 0 20 20" fill="currentColor">
                  <path
                    fill-rule="evenodd"
                    d="M5.22 8.22a.75.75 0 0 1 1.06 0L10 11.94l3.72-3.72a.75.75 0 1 1 1.06 1.06l-4.25 4.25a.75.75 0 0 1-1.06 0L5.22 9.28a.75.75 0 0 1 0-1.06Z"
                    clip-rule="evenodd"
                  />
                </svg>
              </button>

              @if (userMenuOpen()) {
                <div
                  class="absolute right-0 mt-2 w-72 origin-top-right overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl shadow-slate-900/10"
                >
                  <div class="border-b border-slate-100 px-4 py-3">
                    <p class="text-sm font-semibold text-slate-900">
                      {{ auth.currentUser()?.displayName }}
                    </p>
                    <p class="truncate text-xs text-slate-500">{{ auth.currentUser()?.email }}</p>
                    <div class="mt-2 flex flex-wrap gap-1.5">
                      @for (role of auth.userRoles(); track role) {
                        <span
                          class="rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset"
                          [class]="headerRoleBadgeClass(role)"
                        >
                          {{ role }}
                        </span>
                      }
                    </div>
                  </div>

                  <div class="border-b border-slate-100 p-2">
                    <p class="px-2 py-1 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                      Quick Switch Persona
                    </p>
                    @for (account of demoAccounts; track account.id) {
                      <button
                        type="button"
                        [disabled]="switchingPersonaId() !== null"
                        (click)="quickSwitchPersona(account)"
                        class="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs transition hover:bg-slate-50 disabled:opacity-60"
                      >
                        <div class="flex items-center gap-2.5">
                          <span
                            class="flex h-6 w-6 items-center justify-center rounded-md text-[10px] font-bold ring-1 ring-inset"
                            [class]="account.accentClass"
                          >
                            {{ account.initials }}
                          </span>
                          <div>
                            <p class="font-semibold text-slate-800">{{ account.displayName }}</p>
                            <p class="text-[11px] text-slate-500">{{ account.roleLabel }}</p>
                          </div>
                        </div>

                        @if (switchingPersonaId() === account.id) {
                          <span
                            class="h-3.5 w-3.5 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent"
                          ></span>
                        } @else if (isCurrentEmail(account.email)) {
                          <span class="text-[10px] font-semibold text-emerald-600">Current</span>
                        }
                      </button>
                    }
                  </div>

                  <div class="p-2">
                    <button
                      type="button"
                      (click)="logout()"
                      class="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-rose-600 transition hover:bg-rose-50"
                    >
                      <svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
                        <path
                          stroke-linecap="round"
                          stroke-linejoin="round"
                          d="M15.75 9V5.25A2.25 2.25 0 0 0 13.5 3h-6a2.25 2.25 0 0 0-2.25 2.25v13.5A2.25 2.25 0 0 0 7.5 21h6a2.25 2.25 0 0 0 2.25-2.25V15m3 0 3-3m0 0-3-3m3 3H9"
                        />
                      </svg>
                      Sign Out
                    </button>
                  </div>
                </div>
              }
            </div>
          </div>
        </header>

        <!-- Page Content -->
        <main class="flex-1 p-4 sm:p-6 lg:p-8">
          <div class="mx-auto max-w-7xl">
            <router-outlet />
          </div>
        </main>
      </div>
    </div>
  `,
})
export class ShellComponent implements OnInit {
  readonly auth = inject(AuthService);
  readonly signalr = inject(SignalRService);
  private readonly api = inject(AccessApiService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  readonly demoAccounts = DEMO_ACCOUNTS;

  readonly mobileNavOpen = signal(false);
  readonly notificationsOpen = signal(false);
  readonly userMenuOpen = signal(false);
  readonly switchingPersonaId = signal<string | null>(null);

  private readonly hydrateTrigger$ = new Subject<CurrentUser>();
  private lastHydratedSignature = '';

  readonly workspaceNav = computed(() =>
    NAV_ITEMS.filter(
      (item) => item.section === 'workspace' && (!item.roles || this.auth.hasAnyRole(item.roles))
    )
  );

  readonly governanceNav = computed(() =>
    NAV_ITEMS.filter(
      (item) => item.section === 'governance' && (!item.roles || this.auth.hasAnyRole(item.roles))
    )
  );

  readonly userInitials = computed(() => {
    const name = this.auth.currentUser()?.displayName ?? 'U';
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  });

  readonly signalrLabel = computed(() => {
    switch (this.signalr.connectionState()) {
      case 'Connected':
        return 'SignalR Live';
      case 'Connecting':
        return 'Connecting';
      case 'Reconnecting':
        return 'Reconnecting';
      case 'Disconnected':
      default:
        return 'Offline';
    }
  });

  constructor() {
    effect(() => {
      const user = this.auth.currentUser();
      if (!user) {
        this.lastHydratedSignature = '';
        return;
      }

      const signature = `${user.userId}:${user.email}:${user.roles.join(',')}`;
      if (signature !== this.lastHydratedSignature) {
        this.lastHydratedSignature = signature;
        this.hydrateTrigger$.next(user);
      }
    });
  }

  ngOnInit(): void {
    this.hydrateTrigger$
      .pipe(
        switchMap(() => this.fetchRoleAlerts()),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe((alerts) => {
        this.signalr.hydrateAlerts(alerts);
      });

    // Hydrate immediately if currentUser was already populated before ngOnInit subscribed.
    const current = this.auth.currentUser();
    if (current) {
      this.hydrateTrigger$.next(current);
    }

    // Re-sync hydrated pending/active alerts after live workflow transitions.
    this.signalr.liveEvent$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      const user = this.auth.currentUser();
      if (user) {
        this.hydrateTrigger$.next(user);
      }
    });
  }

  @HostListener('document:keydown.escape')
  onEscapeKey(): void {
    this.closeDropdowns();
    this.mobileNavOpen.set(false);
  }

  closeDropdowns(): void {
    this.notificationsOpen.set(false);
    this.userMenuOpen.set(false);
  }

  toggleNotifications(): void {
    const next = !this.notificationsOpen();
    this.userMenuOpen.set(false);
    this.notificationsOpen.set(next);
  }

  toggleUserMenu(): void {
    const next = !this.userMenuOpen();
    this.notificationsOpen.set(false);
    this.userMenuOpen.set(next);
  }

  onNotificationClick(item: NotificationItem): void {
    this.signalr.markAsRead(item.id);
    this.notificationsOpen.set(false);
    void this.router.navigate([this.resolveNotificationRoute(item)]);
  }

  handleSignalRStatusClick(): void {
    if (this.signalr.connectionState() === 'Disconnected') {
      void this.signalr.reconnect();
    }
  }

  signalrPillClass(): string {
    switch (this.signalr.connectionState()) {
      case 'Connected':
        return 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100/60';
      case 'Connecting':
      case 'Reconnecting':
        return 'border-amber-200 bg-amber-50 text-amber-700';
      case 'Disconnected':
      default:
        return 'border-slate-200 bg-slate-100 text-slate-600 hover:bg-slate-200/70';
    }
  }

  sidebarRoleBadgeClass(): string {
    const role = (this.auth.primaryRole() ?? '').toLowerCase();
    if (role === 'it') {
      return 'bg-emerald-500/20 text-emerald-300';
    }
    if (role === 'manager') {
      return 'bg-amber-500/20 text-amber-300';
    }
    return 'bg-sky-500/20 text-sky-300';
  }

  headerRoleBadgeClass(roleOverride?: string): string {
    const role = (roleOverride ?? this.auth.primaryRole() ?? '').toLowerCase();
    if (role === 'it') {
      return 'bg-emerald-50 text-emerald-700 ring-emerald-600/20';
    }
    if (role === 'manager') {
      return 'bg-amber-50 text-amber-700 ring-amber-600/20';
    }
    return 'bg-sky-50 text-sky-700 ring-sky-600/20';
  }

  isCurrentEmail(email: string): boolean {
    return (this.auth.currentUser()?.email ?? '').toLowerCase() === email.toLowerCase();
  }

  quickSwitchPersona(account: DemoAccount): void {
    if (this.isCurrentEmail(account.email)) {
      this.closeDropdowns();
      return;
    }

    this.switchingPersonaId.set(account.id);
    this.auth.login({ email: account.email, password: account.password }).subscribe({
      next: () => {
        this.switchingPersonaId.set(null);
        this.closeDropdowns();
        this.mobileNavOpen.set(false);
        this.toast.success(
          `Signed in as ${account.displayName} (${account.roleLabel}).`,
          'Persona Switched'
        );
        void this.router.navigate([this.auth.getDefaultRoute()]);
      },
      error: (err: unknown) => {
        this.switchingPersonaId.set(null);
        this.toast.error(extractApiErrorMessage(err), 'Switch Failed');
      },
    });
  }

  logout(): void {
    this.closeDropdowns();
    this.auth.logout();
  }

  private fetchRoleAlerts(): Observable<HydratedAlertInput[]> {
    const sources: Observable<HydratedAlertInput[]>[] = [];

    if (this.auth.hasRole('Manager')) {
      sources.push(
        this.api.getPendingManagerRequests().pipe(
          catchError(() => of([])),
          map((requests) =>
            requests.map((req) => ({
              type: 'RequestCreated',
              message: `${req.requesterName} requested ${req.operation} on ${req.resourceName}`,
              timestampUtc: req.requestedAtUtc,
              requestId: req.requestId,
              route: '/manager/approvals',
              source: 'hydrated' as const,
            }))
          )
        )
      );
    }

    if (this.auth.hasRole('IT')) {
      sources.push(
        this.api.getPendingItRequests().pipe(
          catchError(() => of([])),
          map((requests) =>
            requests.map((req) => ({
              type: 'ManagerApproved',
              message: `${req.requesterName}'s ${req.operation} on ${req.resourceName} is awaiting IT provisioning`,
              timestampUtc: req.decidedAtUtc ?? req.requestedAtUtc,
              requestId: req.requestId,
              route: '/it/console',
              source: 'hydrated' as const,
            }))
          )
        )
      );
    }

    if (this.auth.hasRole('Employee')) {
      sources.push(
        this.api.getMyAccessGrants().pipe(
          catchError(() => of([])),
          map((grants) =>
            grants
              .filter((grant) => grant.isActive)
              .map((grant) => ({
                type: 'Active',
                message: `Active access: ${grant.operation} on ${grant.resourceName} (${formatRemainingDuration(grant.expiresAtUtc, grant.isActive)})`,
                timestampUtc: grant.startsAtUtc,
                grantId: grant.grantId,
                requestId: grant.requestId,
                route: '/my-access',
                source: 'hydrated' as const,
              }))
          )
        )
      );
    }

    if (sources.length === 0) {
      return of([]);
    }

    return forkJoin(sources).pipe(map((groups) => groups.flat()));
  }

  private resolveNotificationRoute(item: NotificationItem): string {
    if (item.route) {
      return item.route;
    }

    const type = item.type.toLowerCase();
    if (type === 'requestcreated' && this.auth.hasRole('Manager')) {
      return '/manager/approvals';
    }
    if (type === 'managerapproved' && this.auth.hasRole('IT')) {
      return '/it/console';
    }
    if (type === 'grantrevoked') {
      if (this.auth.hasRole('IT')) {
        return '/it/console';
      }
      if (this.auth.hasRole('Manager')) {
        return '/manager/approvals';
      }
    }
    return '/my-access';
  }
}
