import { AuthService } from '../../core/services/auth.service';
import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';

export interface AdminUser {
  id: number;
  nombre: string;
  correo: string;
  rol: 'ADMIN' | 'USUARIO';
}
export interface AdminCategory {
  id: number;
  nombre: string;
  descripcion: string;
}
interface UsersPage {
  usuarios: AdminUser[];
  totalPaginas: number;
}

@Injectable()
export class AdminApi {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private get options() {
    if (this.auth.user()?.rol !== 'ADMIN')
      throw new Error('Se requiere una cuenta administradora.');
    return this.auth.options;
  }
  users(page: number) {
    return firstValueFrom(
      this.http.get<UsersPage>('/api/usuarios', {
        ...this.options,
        params: { pagina: page, tamanio: 20 },
      }),
    );
  }
  categories() {
    return firstValueFrom(this.http.get<AdminCategory[]>('/api/categorias', this.options));
  }
  saveCategory(id: number | null, nombre: string, descripcion: string) {
    const data = { nombre, descripcion };
    return firstValueFrom(
      id === null
        ? this.http.post<AdminCategory>('/api/categorias', data, this.options)
        : this.http.put<AdminCategory>('/api/categorias/' + id, data, this.options),
    );
  }
  updateUser(id: number, nombre: string, correo: string) {
    return firstValueFrom(
      this.http.put<AdminUser>('/api/usuarios/' + id, { nombre, correo }, this.options),
    );
  }
  remove(resource: 'usuarios' | 'categorias', id: number) {
    return firstValueFrom(this.http.delete<void>('/api/' + resource + '/' + id, this.options));
  }
}
