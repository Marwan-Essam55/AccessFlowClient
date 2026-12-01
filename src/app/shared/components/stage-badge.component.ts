import { Component, computed, input } from '@angular/core';

interface BadgeStyle {
  label: string;
  pillClass: string;
  dotClass: string;
  pulse?: boolean;
}

const BADGE_MAP: Record<string, BadgeStyle> = {
  PendingManager: {
    label: 'Pending Manager',
    pillClass: 'bg-amber-50 text-amber-800 ring-amber-600/20',
    dotClass: 'bg-amber-500',
  },
  PendingIT: {
    label: 'Pending IT',
    pillClass: 'bg-sky-50 text-sky-800 ring-sky-600/20',
    dotClass: 'bg-sky-500',
  },
  Provisioned: {
    label: 'Provisioned',
    pillClass: 'bg-emerald-50 text-emerald-800 ring-emerald-600/20',
    dotClass: 'bg-emerald-500',
  },
  Rejected: {
    label: 'Rejected',
    pillClass: 'bg-rose-50 text-rose-800 ring-rose-600/20',
    dotClass: 'bg-rose-500',
  },
  Active: {
    label: 'Active',
    pillClass: 'bg-emerald-50 text-emerald-800 ring-emerald-600/20',
    dotClass: 'bg-emerald-500',
    pulse: true,
  },
  Revoked: {
    label: 'Revoked',
    pillClass: 'bg-slate-100 text-slate-700 ring-slate-500/20',
    dotClass: 'bg-slate-400',
  },
  Expired: {
    label: 'Expired',
    pillClass: 'bg-slate-100 text-slate-600 ring-slate-500/20',
    dotClass: 'bg-slate-400',
  },
  Pending: {
    label: 'Pending',
    pillClass: 'bg-amber-50 text-amber-800 ring-amber-600/20',
    dotClass: 'bg-amber-500',
  },
  Approved: {
    label: 'Approved',
    pillClass: 'bg-emerald-50 text-emerald-800 ring-emerald-600/20',
    dotClass: 'bg-emerald-500',
  },
  RequestCreated: {
    label: 'Request Created',
    pillClass: 'bg-indigo-50 text-indigo-800 ring-indigo-600/20',
    dotClass: 'bg-indigo-500',
  },
  ManagerApproved: {
    label: 'Manager Approved',
    pillClass: 'bg-sky-50 text-sky-800 ring-sky-600/20',
    dotClass: 'bg-sky-500',
  },
  ManagerRejected: {
    label: 'Manager Rejected',
    pillClass: 'bg-rose-50 text-rose-800 ring-rose-600/20',
    dotClass: 'bg-rose-500',
  },
  ItProvisioned: {
    label: 'IT Provisioned',
    pillClass: 'bg-emerald-50 text-emerald-800 ring-emerald-600/20',
    dotClass: 'bg-emerald-500',
  },
  ItRejected: {
    label: 'IT Rejected',
    pillClass: 'bg-rose-50 text-rose-800 ring-rose-600/20',
    dotClass: 'bg-rose-500',
  },
  GrantRevoked: {
    label: 'Grant Revoked',
    pillClass: 'bg-slate-100 text-slate-700 ring-slate-500/20',
    dotClass: 'bg-slate-500',
  },
};

@Component({
  selector: 'app-stage-badge',
  standalone: true,
  template: `
    <span
      class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset"
      [class]="style().pillClass"
    >
      <span class="relative flex h-1.5 w-1.5">
        @if (style().pulse) {
          <span
            class="absolute inline-flex h-full w-full animate-ping rounded-full opacity-75"
            [class]="style().dotClass"
          ></span>
        }
        <span class="relative inline-flex h-1.5 w-1.5 rounded-full" [class]="style().dotClass"></span>
      </span>
      {{ style().label }}
    </span>
  `,
})
export class StageBadgeComponent {
  readonly value = input.required<string>();
  readonly customLabel = input<string | null>(null);

  readonly style = computed<BadgeStyle>(() => {
    const raw = this.value();
    const matched = BADGE_MAP[raw];
    if (matched) {
      const override = this.customLabel();
      return override ? { ...matched, label: override } : matched;
    }

    return {
      label: this.customLabel() ?? (raw || 'Unknown'),
      pillClass: 'bg-slate-100 text-slate-700 ring-slate-500/20',
      dotClass: 'bg-slate-400',
    };
  });
}
