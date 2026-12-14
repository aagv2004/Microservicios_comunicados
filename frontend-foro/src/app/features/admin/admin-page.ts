import { AuthService, accountError } from '../../core/services/auth.service';
import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { AdminApi, AdminCategory, AdminUser } from './admin-api';

@Component({
  selector: 'app-admin-page',
  imports: [ReactiveFormsModule],
  providers: [AdminApi],
  templateUrl: './admin-page.html',
  styleUrl: './admin-page.css',
})
export class AdminPage {
  private readonly api = inject(AdminApi);
  private readonly fb = inject(FormBuilder).nonNullable;
  private readonly auth = inject(AuthService);
  readonly users = signal<AdminUser[]>([]);
  readonly categories = signal<AdminCategory[]>([]);
  readonly page = signal(0);
  readonly pages = signal(0);
  readonly busy = signal(false);
  readonly message = signal('');
  readonly error = signal('');
  readonly editingCategory = signal<number | null>(null);
  readonly editingUser = signal<number | null>(null);
  readonly categoryForm = this.fb.group({
    name: ['', [Validators.pattern(/.*\S.*/), Validators.required, Validators.maxLength(60)]],
    description: [
      '',
      [Validators.pattern(/^[\s\S]*\S[\s\S]*$/), Validators.required, Validators.maxLength(250)],
    ],
  });
  readonly userForm = this.fb.group({
    name: ['', [Validators.required, Validators.pattern(/.*\S.*/), Validators.maxLength(100)]],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(150)]],
  });

  async run(action: () => Promise<void>): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    this.message.set('');
    try {
      await action();
    } catch (error) {
      this.error.set(accountError(error));
    } finally {
      this.busy.set(false);
    }
  }
  ngOnInit() {
    void this.refresh(0);
  }
  async reload(page: number): Promise<void> {
    const [users, categories] = await Promise.all([this.api.users(page), this.api.categories()]);
    if (page > 0 && users.usuarios.length === 0)
      return this.reload(Math.max(0, users.totalPaginas - 1));
    this.page.set(page);
    this.pages.set(users.totalPaginas);
    this.users.set(users.usuarios);
    this.categories.set(categories);
  }
  refresh(page: number) {
    return this.run(() => this.reload(page));
  }
  editCategory(category: AdminCategory | null) {
    this.editingCategory.set(category?.id ?? null);
    this.categoryForm.reset({
      name: category?.nombre ?? '',
      description: category?.descripcion ?? '',
    });
  }
  editUser(user: AdminUser) {
    this.editingUser.set(user.id);
    this.userForm.reset({ name: user.nombre, email: user.correo });
  }
  saveCategory() {
    if (this.categoryForm.invalid) return;
    return this.run(async () => {
      const { name, description } = this.categoryForm.getRawValue();
      await this.api.saveCategory(this.editingCategory(), name.trim(), description.trim());
      this.editCategory(null);
      this.message.set('Categoría guardada.');
      await this.reload(this.page());
    });
  }
  saveUser() {
    const id = this.editingUser();
    if (id === null || this.userForm.invalid) return;
    return this.run(async () => {
      const { name, email } = this.userForm.getRawValue();
      const current = this.auth.user();
      if (current?.id === String(id)) {
        await this.auth.updateProfile(name, email, current.biografia);
      } else {
        await this.api.updateUser(id, name.trim(), email.trim());
      }
      this.editingUser.set(null);
      this.message.set('Usuario actualizado.');
      await this.reload(this.page());
    });
  }
  remove(resource: 'usuarios' | 'categorias', id: number, name: string) {
    if (!window.confirm('¿Eliminar «' + name + '»?')) return;
    return this.run(async () => {
      await this.api.remove(resource, id);
      if (resource === 'categorias' && id === this.editingCategory()) this.editCategory(null);
      if (resource === 'usuarios' && id === this.editingUser()) this.editingUser.set(null);
      this.message.set('Registro eliminado.');
      await this.reload(this.page());
    });
  }
}
