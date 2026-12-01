import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from '../services/auth.service';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const authService = inject(AuthService);
  const apiBase = environment.apiBaseUrl.replace(/\/+$/, '');
  const isApiRequest = req.url.startsWith(apiBase);
  const isLoginRequest = req.url.toLowerCase().includes('/api/auth/login');

  const token = authService.getToken();
  const outgoingReq =
    isApiRequest && token && !isLoginRequest
      ? req.clone({
          setHeaders: {
            Authorization: `Bearer ${token}`,
          },
        })
      : req;

  return next(outgoingReq).pipe(
    catchError((error: unknown) => {
      if (
        error instanceof HttpErrorResponse &&
        error.status === 401 &&
        isApiRequest &&
        !isLoginRequest
      ) {
        authService.logout(true);
      }
      return throwError(() => error);
    })
  );
};
