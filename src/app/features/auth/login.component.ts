import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ParsedApiError, parseApiError } from '../../core/http/api-errors';
import { AuthService } from '../../core/services/auth.service';
import { ColdStartNoticeComponent } from '../../shared/components/cold-start-notice.component';
import { FieldErrorsComponent } from '../../shared/components/field-errors.component';
import { BrandLogoComponent } from '../../shared/components/brand-logo.component';
import { ControlA11yDirective } from '../../shared/a11y/control-a11y.directive';
import { FormA11yDirective } from '../../shared/a11y/form-a11y.directive';
import { TokenStorageService } from '../../core/services/token-storage.service';

const FIELDS = ['email', 'password'] as const;

@Component({
  selector: 'app-login',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ControlA11yDirective,
    FormA11yDirective,
    ReactiveFormsModule,
    RouterLink,
    ColdStartNoticeComponent,
    FieldErrorsComponent,
    BrandLogoComponent,
  ],
  templateUrl: './login.component.html',
})
export class LoginComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly form = inject(FormBuilder).nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required]],
  });

  /**
   * A sessão anterior foi descartada por ser de antes da migração de ids.
   * Não é erro: é o que uma migração de schema faz com token emitido antes
   * dela. A tela diz isso em vez de deixar a pessoa achar que errou a senha.
   */
  protected readonly sessaoDescartada = inject(TokenStorageService).discardedStaleSession;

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
        void this.router.navigateByUrl(returnUrl ?? '/inicio');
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
