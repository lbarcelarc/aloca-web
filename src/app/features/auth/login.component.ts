import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ParsedApiError, parseApiError } from '../../core/http/api-errors';
import { AuthService } from '../../core/services/auth.service';
import { ColdStartNoticeComponent } from '../../shared/components/cold-start-notice.component';
import { FieldErrorsComponent } from '../../shared/components/field-errors.component';

const FIELDS = ['email', 'password'] as const;

@Component({
  selector: 'app-login',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink, ColdStartNoticeComponent, FieldErrorsComponent],
  template: `
    <main class="auth-page">
      <form class="auth-card" [formGroup]="form" (ngSubmit)="submit()">
        <h1>Entrar na Aloca</h1>

        <app-cold-start-notice />

        @if (apiError().general.length) {
          <div class="form-error" role="alert">
            @for (message of apiError().general; track message) {
              <p>{{ message }}</p>
            }
          </div>
        }

        <label for="email">E-mail</label>
        <input
          id="email"
          type="email"
          autocomplete="email"
          formControlName="email"
          [attr.aria-invalid]="hasError('email') || null"
        />
        @if (form.controls.email.touched && form.controls.email.errors) {
          <app-field-errors [messages]="['Informe um e-mail válido.']" />
        }
        <app-field-errors [messages]="apiError().fields['email'] ?? []" />

        <label for="password">Senha</label>
        <input
          id="password"
          type="password"
          autocomplete="current-password"
          formControlName="password"
          [attr.aria-invalid]="hasError('password') || null"
        />
        @if (form.controls.password.touched && form.controls.password.errors) {
          <app-field-errors [messages]="['Campo obrigatório.']" />
        }
        <app-field-errors [messages]="apiError().fields['password'] ?? []" />

        <button type="submit" [disabled]="loading()">
          {{ loading() ? 'Entrando…' : 'Entrar' }}
        </button>

        <p class="auth-switch">Ainda não tem conta? <a routerLink="/register">Criar conta</a></p>
      </form>
    </main>
  `,
})
export class LoginComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly form = inject(FormBuilder).nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required]],
  });

  protected readonly loading = signal(false);
  protected readonly apiError = signal<ParsedApiError>({ fields: {}, general: [] });

  protected hasError(field: (typeof FIELDS)[number]): boolean {
    return !!this.apiError().fields[field]?.length;
  }

  protected submit(): void {
    if (this.loading()) return;
    this.apiError.set({ fields: {}, general: [] });
    this.form.markAllAsTouched();
    if (this.form.invalid) return;

    this.loading.set(true);
    this.auth.login(this.form.getRawValue()).subscribe({
      next: () => {
        this.loading.set(false);
        const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
        void this.router.navigateByUrl(returnUrl ?? '/dashboard');
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.apiError.set(this.describe(error));
      },
    });
  }

  /** 401 aqui é credencial errada, não sessão expirada. */
  private describe(error: unknown): ParsedApiError {
    if (error instanceof HttpErrorResponse && error.status === 401) {
      return { fields: {}, general: ['E-mail ou senha inválidos.'] };
    }
    return parseApiError(error, FIELDS);
  }
}
