import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ParsedApiError, parseApiError } from '../../core/http/api-errors';
import { AuthService } from '../../core/services/auth.service';
import { ColdStartNoticeComponent } from '../../shared/components/cold-start-notice.component';
import { FieldErrorsComponent } from '../../shared/components/field-errors.component';

const FIELDS = ['name', 'email', 'password'] as const;

@Component({
  selector: 'app-register',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink, ColdStartNoticeComponent, FieldErrorsComponent],
  template: `
    <main class="auth-page">
      <form class="auth-card" [formGroup]="form" (ngSubmit)="submit()">
        <h1>Criar conta</h1>

        <app-cold-start-notice />

        @if (apiError().general.length) {
          <div class="form-error" role="alert">
            @for (message of apiError().general; track message) {
              <p>{{ message }}</p>
            }
          </div>
        }

        <label for="name">Nome</label>
        <input id="name" type="text" autocomplete="name" formControlName="name" />
        @if (form.controls.name.touched && form.controls.name.errors) {
          <app-field-errors [messages]="['Informe seu nome (mínimo 2 caracteres).']" />
        }
        <app-field-errors [messages]="apiError().fields['name'] ?? []" />

        <label for="email">E-mail</label>
        <input id="email" type="email" autocomplete="email" formControlName="email" />
        @if (form.controls.email.touched && form.controls.email.errors) {
          <app-field-errors [messages]="['Informe um e-mail válido.']" />
        }
        <app-field-errors [messages]="apiError().fields['email'] ?? []" />

        <label for="password">Senha</label>
        <input
          id="password"
          type="password"
          autocomplete="new-password"
          formControlName="password"
        />
        @if (form.controls.password.touched && form.controls.password.errors) {
          <app-field-errors [messages]="['A senha deve ter no mínimo 8 caracteres.']" />
        }
        <app-field-errors [messages]="apiError().fields['password'] ?? []" />

        <button type="submit" [disabled]="loading()">
          {{ loading() ? 'Criando conta…' : 'Criar conta' }}
        </button>

        <p class="auth-switch">Já tem conta? <a routerLink="/login">Entrar</a></p>
      </form>
    </main>
  `,
})
export class RegisterComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly form = inject(FormBuilder).nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2)]],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(8)]],
  });

  protected readonly loading = signal(false);
  protected readonly apiError = signal<ParsedApiError>({ fields: {}, general: [] });

  protected submit(): void {
    if (this.loading()) return;
    this.apiError.set({ fields: {}, general: [] });
    this.form.markAllAsTouched();
    if (this.form.invalid) return;

    this.loading.set(true);
    this.auth.register(this.form.getRawValue()).subscribe({
      next: () => {
        this.loading.set(false);
        void this.router.navigateByUrl('/dashboard');
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.apiError.set(this.describe(error));
      },
    });
  }

  /** 409 é e-mail já cadastrado — erro do campo, não do formulário. */
  private describe(error: unknown): ParsedApiError {
    if (error instanceof HttpErrorResponse && error.status === 409) {
      return {
        fields: { email: ['Já existe uma conta com esse e-mail.'] },
        general: [],
      };
    }
    return parseApiError(error, FIELDS);
  }
}
