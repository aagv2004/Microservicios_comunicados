import { Component, computed, inject, signal, effect, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { AuthService, accountError } from '../../core/services/auth.service';
import { ForumService } from '../../core/services/forum.service';
import { FormField } from '../../shared/forms/form-field';
import {
  emailValidators,
  nameValidators,
  passwordRules,
  matchingPasswords,
} from '../../shared/forms/validators';

@Component({
  providers: [ForumService],
  selector: 'app-account-page',
  imports: [ReactiveFormsModule, RouterLink, FormField],
  templateUrl: './account-page.html',
  styleUrl: './account-page.css',
})
export class AccountPage {
  protected readonly auth = inject(AuthService);
  protected readonly forum = inject(ForumService);
  protected readonly myTopics = this.forum.topics;
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder).nonNullable;
  private readonly data = toSignal(this.route.data, { initialValue: this.route.snapshot.data });
  protected readonly mode = computed(() => this.data()['mode'] as string);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly message = signal('');
  protected readonly backupCode = signal<string | null>(null);
  protected readonly title = computed(
    () =>
      ({
        login: 'Qué bueno verte de nuevo.',
        register: 'Tu próxima conversación empieza aquí.',
        recovery: 'Recupera tu acceso.',
        profile: 'Tu espacio en la comunidad.',
      })[this.mode()] ?? 'Tu cuenta',
  );

  protected readonly login = this.fb.group({
    correo: ['', emailValidators],
    password: ['', [Validators.required, Validators.maxLength(64)]],
  });
  protected readonly register = this.fb.group(
    {
      nombre: ['', nameValidators],
      correo: ['', emailValidators],
      password: ['', [Validators.required, passwordRules]],
      confirmacion: ['', Validators.required],
    },
    { validators: matchingPasswords },
  );

  protected readonly reset = this.fb.group(
    {
      correo: ['', emailValidators],
      codigo: ['', [Validators.required, Validators.maxLength(64)]],
      password: ['', [Validators.required, passwordRules]],
      confirmacion: ['', Validators.required],
    },
    { validators: matchingPasswords },
  );
  protected readonly profile = this.fb.group({
    nombre: ['', nameValidators],
    correo: ['', emailValidators],
    biografia: ['', Validators.maxLength(280)],
  });

  constructor() {
    effect(() => {
      const mode = this.mode();
      this.error.set('');
      this.message.set('');
      this.backupCode.set(null);
      this.login.reset();
      this.register.reset();

      this.reset.reset();
      if (mode === 'profile') {
        untracked(() => void this.forum.loadTopics(true));
        const user = untracked(() => this.auth.user());
        if (user)
          this.profile.reset({
            nombre: user.nombre,
            correo: user.correo,
            biografia: user.biografia,
          });
      }
    });
  }

  protected async generateCode() {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      this.backupCode.set(await this.auth.recoveryCode());
    } catch (error) {
      this.error.set(accountError(error));
    } finally {
      this.busy.set(false);
    }
  }

  protected async submit(): Promise<void> {
    if (this.busy()) return;
    const mode = this.mode();
    const form = {
      login: this.login,
      register: this.register,
      recovery: this.reset,

      profile: this.profile,
    }[mode];
    if (!form) return;
    this.error.set('');
    this.message.set('');
    form.markAllAsTouched();
    if (form.invalid) {
      this.error.set('Revisa los campos marcados antes de continuar.');
      return;
    }
    this.busy.set(true);
    try {
      if (mode === 'login') {
        const value = this.login.getRawValue();
        await this.auth.login(value.correo, value.password);
        this.login.reset();
        await this.router.navigateByUrl('/');
      } else if (mode === 'register') {
        const value = this.register.getRawValue();
        await this.auth.register(value.nombre, value.correo, value.password);
        this.register.reset();
        await this.router.navigateByUrl('/perfil');
      } else if (mode === 'recovery') {
        const value = this.reset.getRawValue();
        await this.auth.resetPassword(value.correo, value.codigo, value.password);
        this.reset.reset();
        this.message.set('Contraseña actualizada. Ya puedes iniciar sesión.');
      } else {
        const value = this.profile.getRawValue();
        await this.auth.updateProfile(value.nombre, value.correo, value.biografia);
        this.message.set('Los cambios de tu perfil se guardaron.');
      }
    } catch (error) {
      this.error.set(accountError(error));
    } finally {
      this.busy.set(false);
    }
  }
}
