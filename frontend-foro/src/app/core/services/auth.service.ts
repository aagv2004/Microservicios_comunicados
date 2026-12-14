import { Injectable, inject, signal } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { User } from '../models/user';

interface AccountResponse {
  id: number;
  nombre: string;
  correo: string;
  biografia?: string | null;
  rol: User['rol'];
}

export function accountError(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    if (typeof error.error?.mensaje === 'string') return error.error.mensaje;
    if (error.status === 401) return 'Correo o contraseña incorrectos.';
    return 'No se pudo completar la solicitud. Comprueba la conexión con el servicio.';
  }
  return error instanceof Error ? error.message : 'No se pudo completar la operación.';
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly current = signal<User | null>(null);
  readonly user = this.current.asReadonly();
  private token = '';
  private readonly sessionKey = 'nexo.session';
  private revision = 0;

  private accept(account: AccountResponse, token: string) {
    this.token = token;
    sessionStorage.setItem(this.sessionKey, token);
    this.current.set({ ...account, id: String(account.id), biografia: account.biografia ?? '' });
  }

  get options() {
    const user = this.user();
    if (!user) throw new Error('Se requiere una sesión activa.');
    return { headers: { Authorization: 'Bearer ' + this.token } };
  }

  async restoreSession() {
    const token = sessionStorage.getItem(this.sessionKey);
    if (!token) return;

    const revision = this.revision;
    try {
      const account = await firstValueFrom(
        this.http.get<AccountResponse>('/api/auth/me', {
          headers: { Authorization: 'Bearer ' + token },
        }),
      );
      if (revision === this.revision) this.accept(account, token);
    } catch (error) {
      if (revision === this.revision && error instanceof HttpErrorResponse && error.status === 401) {
        sessionStorage.removeItem(this.sessionKey);
      }
    }
  }

  async login(correo: string, password: string) {
    const revision = ++this.revision;
    const result = await firstValueFrom(
      this.http.post<{ usuario: AccountResponse }>('/api/auth/login', {
        correo: correo.trim().toLowerCase(),
        password,
      }, { observe: 'response' }),
    );
    const token = result.headers.get('X-Session-Token');
    if (!result.body || !token) throw new Error('El servicio no devolvió una sesión.');
    if (revision === this.revision) this.accept(result.body.usuario, token);
  }

  async register(nombre: string, correo: string, password: string) {
    const revision = ++this.revision;
    const account = await firstValueFrom(
      this.http.post<AccountResponse>('/api/auth/registro', {
        nombre: nombre.trim(),
        correo: correo.trim().toLowerCase(),
        password,
      }, { observe: 'response' }),
    );
    const token = account.headers.get('X-Session-Token');
    if (!account.body || !token) throw new Error('El servicio no devolvió una sesión.');
    if (revision === this.revision) this.accept(account.body, token);
  }

  async updateProfile(nombre: string, correo: string, biografia: string) {
    const options = this.options;
    const revision = this.revision;
    const account = await firstValueFrom(
      this.http.put<AccountResponse>(
        '/api/usuarios/' + this.user()!.id,
        {
          nombre: nombre.trim(),
          correo: correo.trim().toLowerCase(),
          biografia: biografia.trim(),
        },
        options,
      ),
    );
    if (revision === this.revision) this.accept(account, this.token);
  }

  async recoveryCode() {
    const result = await firstValueFrom(
      this.http.post<{ codigo: string }>('/api/auth/codigo-recuperacion', {}, this.options),
    );
    return result.codigo;
  }

  async resetPassword(correo: string, codigo: string, passwordNueva: string) {
    const email = correo.trim().toLowerCase();
    await firstValueFrom(
      this.http.post<void>('/api/auth/restablecer', {
        correo: email,
        codigo: codigo.trim(),
        passwordNueva,
      }),
    );
    if (this.user()?.correo === email) this.logout();
  }

  logout() {
    this.revision++;
    if (this.token) {
      this.http.post('/api/auth/logout', {}, this.options).subscribe({ error: () => {} });
    }
    this.token = '';
    sessionStorage.removeItem(this.sessionKey);
    this.current.set(null);
  }
}
