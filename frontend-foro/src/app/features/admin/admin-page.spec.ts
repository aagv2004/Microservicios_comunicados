import { AuthService } from '../../core/services/auth.service';
import { TestBed } from '@angular/core/testing';
import { AdminPage } from './admin-page';
import { AdminApi } from './admin-api';

describe('admin-page', () => {
  const admin = { id: 3, nombre: 'Ale', correo: 'ale@example.test', rol: 'ADMIN' as const };
  const api = {
    users: jasmine.createSpy(),
    categories: jasmine.createSpy(),
    saveCategory: jasmine.createSpy(),

    updateUser: jasmine.createSpy(),
    remove: jasmine.createSpy(),
  };
  const session = {
    user: () => ({ ...admin, id: String(admin.id), biografia: 'Perfil' }),
    updateProfile: jasmine.createSpy(),
  };
  let page: AdminPage;

  beforeEach(() => {
    for (const spy of [...Object.values(api), session.updateProfile]) spy.calls.reset();
    api.saveCategory.and.resolveTo(undefined);
    api.users.and.resolveTo({ usuarios: [admin], totalPaginas: 1 });
    api.categories.and.resolveTo([]);
    TestBed.configureTestingModule({
      providers: [
        { provide: AdminApi, useValue: api },
        { provide: AuthService, useValue: session },
      ],
    });
    page = TestBed.runInInjectionContext(() => new AdminPage());
  });

  it('conserva el formulario cuando el servidor rechaza guardar una categoría', async () => {
    page.editCategory({ id: 7, nombre: 'Cine', descripcion: 'Festivales' });
    api.saveCategory.and.rejectWith(new Error('Nombre repetido'));
    await page.saveCategory();
    expect(page.editingCategory()).toBe(7);
    expect(page.categoryForm.getRawValue().name).toBe('Cine');
    expect(page.error()).toBe('Nombre repetido');
    expect(page.message()).toBe('');
  });

  it('recarga desde el servicio después de crear y limpia el formulario', async () => {
    const stored = { id: 8, nombre: 'Cine', descripcion: 'Festivales' };
    api.categories.and.resolveTo([stored]);
    page.categoryForm.setValue({ name: stored.nombre, description: stored.descripcion });
    await page.saveCategory();
    expect(api.saveCategory).toHaveBeenCalledWith(null, 'Cine', 'Festivales');
    expect(page.categories()).toEqual([stored]);
    expect(page.categoryForm.invalid).toBe(true);
  });

  it('actualiza el perfil propio a través de la sesión compartida', async () => {
    page.editUser(admin);
    page.userForm.controls.email.setValue('nuevo@example.test');
    await page.saveUser();
    expect(session.updateProfile).toHaveBeenCalledWith(
      admin.nombre,
      'nuevo@example.test',
      'Perfil',
    );
    expect(api.updateUser).not.toHaveBeenCalled();
  });
});
