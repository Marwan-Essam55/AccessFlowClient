import { AccessFlowRole } from '../models/access-flow.models';

export interface DemoAccount {
  id: string;
  displayName: string;
  roleLabel: string;
  role: AccessFlowRole;
  email: string;
  password: string;
  description: string;
  initials: string;
  accentClass: string;
}

export const DEMO_ACCOUNTS: DemoAccount[] = [
  {
    id: 'employee-ahmed',
    displayName: 'Ahmed',
    roleLabel: 'Employee',
    role: 'Employee',
    email: 'ahmed.emp@accessflow.com',
    password: 'Pass@1234',
    description: 'Browse catalog, request JIT access & verify active permissions',
    initials: 'AH',
    accentClass: 'bg-sky-500/10 text-sky-700 ring-sky-500/20',
  },
  {
    id: 'manager-sara',
    displayName: 'Sara',
    roleLabel: 'Manager',
    role: 'Manager',
    email: 'sara.manager@accessflow.com',
    password: 'Pass@1234',
    description: 'Review team access justifications & handle emergency revocations',
    initials: 'SA',
    accentClass: 'bg-amber-500/10 text-amber-700 ring-amber-500/20',
  },
  {
    id: 'it-omar',
    displayName: 'Omar',
    roleLabel: 'IT Admin',
    role: 'IT',
    email: 'omar.it@accessflow.com',
    password: 'Pass@1234',
    description: 'Provision grants, monitor active leases & inspect audit logs',
    initials: 'OM',
    accentClass: 'bg-emerald-500/10 text-emerald-700 ring-emerald-500/20',
  },
];
