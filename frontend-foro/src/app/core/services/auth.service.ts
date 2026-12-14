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
  private password = '';
  private revision = 0;

  private accept(account: AccountResponse, password: string) {
    this.password = password;
    this.current.set({ ...account, id: String(account.id), biografia: account.biografia ?? '' });
  }

  get options() {
    const user = this.user();
    if (!user) throw new Error('Se requiere una sesión activa.');
    const bytes = new TextEncoder().encode(user.correo + ':' + this.password);
    return {
      headers: {
        Authorization:
          'Basic ' + btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join('')),
      },
    };
  }

  async login(correo: string, password: string) {
    const revision = ++this.revision;
    const result = await firstValueFrom(
      this.http.post<{ usuario: AccountResponse }>('/api/auth/login', {
        correo: correo.trim().toLowerCase(),
        password,
      }),
    );
    if (revision === this.revision) this.accept(result.usuario, password);
  }

  async register(nombre: string, correo: string, password: string) {
    const revision = ++this.revision;
    const account = await firstValueFrom(
      this.http.post<AccountResponse>('/api/auth/registro', {
        nombre: nombre.trim(),
        correo: correo.trim().toLowerCase(),
        password,
      }),
    );
    if (revision === this.revision) this.accept(account, password);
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
    if (revision === this.revision) this.accept(account, this.password);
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
    this.password = '';
    this.current.set(null);
  }
}
