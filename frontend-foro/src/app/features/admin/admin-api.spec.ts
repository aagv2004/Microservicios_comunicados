import { AuthService } from '../../core/services/auth.service';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AdminApi } from './admin-api';

describe('admin-api', () => {
  let api: AdminApi;
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [AdminApi, provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(AdminApi);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => {
    sessionStorage.removeItem('nexo.session');
    http.verify();
  });

  async function login(role: string) {
    const attempt = TestBed.inject(AuthService).login('admin@example.org', 'clave');
    http
      .expectOne('/api/auth/login')
      .flush(
        { usuario: { id: 3, nombre: 'Ale', correo: 'admin@example.org', rol: role } },
        { headers: { 'X-Session-Token': 'token-demo' } },
      );
    return attempt;
  }

  it('verifica el rol en Usuarios antes de habilitar operaciones', async () => {
    await login('USUARIO');
    expect(() => api.users(0)).toThrowError(/administradora/);
  });
  it('pagina usuarios y conserva la autorización de la sesión real', async () => {
    await login('ADMIN');
    const result = api.users(1);
    const req = http.expectOne((r) => r.url === '/api/usuarios' && r.params.get('pagina') === '1');
    expect(req.request.headers.has('Authorization')).toBe(true);
    req.flush({ usuarios: [], totalPaginas: 2 });
    expect((await result).totalPaginas).toBe(2);
    TestBed.inject(AuthService).logout();
    http.expectOne('/api/auth/logout').flush(null);
    expect(() => api.users(0)).toThrowError(/administradora/);
  });
  it('usa POST para crear y PUT para editar categorías', async () => {
    await login('ADMIN');
    for (const id of [null, 7]) {
      const saving = api.saveCategory(id, 'Cine', 'Películas');
      const request = http.expectOne(id === null ? '/api/categorias' : '/api/categorias/7');
      expect(request.request.method).toBe(id === null ? 'POST' : 'PUT');
      expect(request.request.body).toEqual({ nombre: 'Cine', descripcion: 'Películas' });
      request.flush({ id: 7, ...request.request.body });
      expect((await saving).id).toBe(7);
    }
  });
});
