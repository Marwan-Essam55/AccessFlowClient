import { Routes } from '@angular/router';
import { authGuard, defaultRouteGuard, roleGuard } from './core/guards/auth.guard';
import { ShellComponent } from './layout/shell.component';

export const routes: Routes = [
  {
    path: 'login',
    title: 'Sign In · AccessFlow',
    loadComponent: () =>
      import('./features/login/login.component').then((m) => m.LoginComponent),
  },
  {
    path: '',
    pathMatch: 'full',
    canActivate: [defaultRouteGuard],
    loadComponent: () =>
      import('./features/login/login.component').then((m) => m.LoginComponent),
  },
  {
    path: '',
    component: ShellComponent,
    canActivate: [authGuard],
    children: [
      {
        path: 'catalog',
        title: 'Resource Catalog · AccessFlow',
        loadComponent: () =>
          import('./features/catalog/catalog.component').then((m) => m.CatalogComponent),
      },
      {
        path: 'my-access',
        title: 'My Access · AccessFlow',
        loadComponent: () =>
          import('./features/my-access/my-access.component').then((m) => m.MyAccessComponent),
      },
      {
        path: 'manager/approvals',
        title: 'Manager Approvals · AccessFlow',
        canActivate: [roleGuard(['Manager'])],
        loadComponent: () =>
          import('./features/manager-approvals/manager-approvals.component').then(
            (m) => m.ManagerApprovalsComponent
          ),
      },
      {
        path: 'it/console',
        title: 'IT Admin Console · AccessFlow',
        canActivate: [roleGuard(['IT'])],
        loadComponent: () =>
          import('./features/it-console/it-console.component').then(
            (m) => m.ItConsoleComponent
          ),
      },
    ],
  },
  {
    path: '**',
    redirectTo: '',
  },
];
