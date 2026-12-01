import { Injectable, signal } from '@angular/core';

export type ToastType = 'success' | 'error' | 'info' | 'warning';

export interface ToastItem {
  id: string;
  type: ToastType;
  title?: string;
  message: string;
}

@Injectable({
  providedIn: 'root',
})
export class ToastService {
  private readonly _toasts = signal<ToastItem[]>([]);
  readonly toasts = this._toasts.asReadonly();

  show(type: ToastType, message: string, title?: string, durationMs = 4500): string {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const toast: ToastItem = { id, type, title, message };

    this._toasts.update((list) => [...list.slice(-4), toast]);

    if (durationMs > 0) {
      setTimeout(() => this.dismiss(id), durationMs);
    }

    return id;
  }

  success(message: string, title = 'Success'): string {
    return this.show('success', message, title, 4500);
  }

  error(message: string, title = 'Error'): string {
    return this.show('error', message, title, 6000);
  }

  info(message: string, title = 'Notice'): string {
    return this.show('info', message, title, 4500);
  }

  warning(message: string, title = 'Warning'): string {
    return this.show('warning', message, title, 5000);
  }

  dismiss(id: string): void {
    this._toasts.update((list) => list.filter((item) => item.id !== id));
  }
}
