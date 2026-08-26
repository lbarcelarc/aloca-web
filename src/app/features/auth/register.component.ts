import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ParsedApiError, parseApiError } from '../../core/http/api-errors';
import { AuthService } from '../../core/services/auth.service';
import { ColdStartNoticeComponent } from '../../shared/components/cold-start-notice.component';
import { FieldErrorsComponent } from '../../shared/components/field-errors.component';
import { ControlA11yDirective } from '../../shared/a11y/control-a11y.directive';
import { FormA11yDirective } from '../../shared/a11y/form-a11y.directive';

const FIELDS = ['name', 'email', 'password'] as const;

@Component({
  selector: 'app-register',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ControlA11yDirective,
    FormA11yDirective,
    ReactiveFormsModule,
    RouterLink,
    ColdStartNoticeComponent,
    FieldErrorsComponent,
  ],
  templateUrl: './register.component.html',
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
        void this.router.navigateByUrl('/inicio');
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
