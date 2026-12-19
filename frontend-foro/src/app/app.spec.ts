import { provideLocationMocks } from '@angular/common/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { App } from './app';
import { appConfig } from './app.config';
import { User } from './core/models/user';
import { AuthService } from './core/services/auth.service';
import { ForumService } from './core/services/forum.service';
import { AdminApi } from './features/admin/admin-api';

describe('Navegación del foro', () => {
  const admin: User = {
    id: '1',
    nombre: 'Ana',
    correo: 'ana@example.test',
    rol: 'ADMIN',
    biografia: '',
  };
  const current = signal<User | null>(null);
  const topic = {
    id: 8,
    categoryId: '2',
    title: 'Música',
    content: 'Discos favoritos',
    author: 'Ana',
    authorId: '1',
    createdAt: '2026-01-01',
    updatedAt: '2026-01-02',
    blocked: false,
    moderationReason: '',
    moderatorId: null,
    initials: 'A',
    replies: 1,
    excerpt: 'Discos favoritos',
  };
  const auth = {
    user: current,
    restoreSession: () => Promise.resolve(),
    logout: () => current.set(null),
    register: jasmine.createSpy(),
    login: jasmine.createSpy(),
    updateProfile: jasmine.createSpy(),
    recoveryCode: jasmine.createSpy(),
  };
  let fixture: ComponentFixture<App>;
  let host: HTMLElement;
  let router: Router;

  beforeEach(() => {
    current.set(null);
    for (const method of [auth.login, auth.register, auth.updateProfile, auth.recoveryCode])
      method.calls.reset();
    auth.login.and.callFake(async () => current.set(admin));
    auth.register.and.callFake(async () => current.set(admin));
    auth.recoveryCode.and.resolveTo('respaldo-123');
    TestBed.configureTestingModule({
      imports: [App],
      providers: [
        ...appConfig.providers,
        provideLocationMocks(),
        { provide: AuthService, useValue: auth },
      ],
    });
    spyOn(ForumService.prototype, 'loadTopics').and.callFake(async function (this: ForumService) {
      this.topics.set([topic]);
      this.categories.set([{ id: '2', name: 'Cultura', symbol: '#' }]);
    });
    fixture = TestBed.createComponent(App);
    host = fixture.nativeElement;
    router = TestBed.inject(Router);
    fixture.detectChanges();
  });

  async function render() {
    await fixture.whenStable();
    fixture.detectChanges();
  }
  async function visit(path: string) {
    await router.navigateByUrl(path);
    await render();
  }
  function element<T extends HTMLElement>(selector: string): T {
    const found = host.querySelector<T>(selector);
    if (!found) throw new Error('Falta el elemento ' + selector);
    return found;
  }
  function input(selector: string, value: string) {
    const field = element<HTMLInputElement>(selector);
    field.value = value;
    field.dispatchEvent(new Event('input'));
  }
  async function submit(selector = 'form') {
    element<HTMLFormElement>(selector).requestSubmit();
    await render();
  }

  it('filtra por categoría y busca sin distinguir acentos', async () => {
    await visit('/');
    element('nav.category-list button:nth-child(2)').click();
    input('#topic-search', 'MUSICA');
    await render();
    expect(element('#topics-title').textContent).toContain('Cultura');
    expect(element('.topic-title').textContent).toContain(topic.title);
    input('#topic-search', 'sin resultados');
    await render();
    element('.empty-state button').click();
    await render();
    expect(element<HTMLInputElement>('#topic-search').value).toBe('');
    expect(element('.topic-title').textContent).toContain(topic.title);
  });

  it('redirige al visitante, valida el ingreso y cierra la sesión desde el menú', async () => {
    await visit('/perfil');
    expect(router.url).toBe('/ingresar');
    await submit();
    expect(auth.login).not.toHaveBeenCalled();
    input('#login-email', admin.correo);
    input('#login-password', 'Clave123!');
    await submit();
    expect(auth.login).toHaveBeenCalledWith(admin.correo, 'Clave123!');
    expect(router.url).toBe('/');
    element('.account-nav button').click();
    await render();
    expect(current()).toBeNull();
    expect(element('.account-nav a[href="/ingresar"]')).toBeTruthy();
  });

  it('crea una cuenta, modifica el perfil y muestra su código de recuperación', async () => {
    await visit('/registro');
    input('#register-name', 'Ana');
    input('#register-email', admin.correo);
    input('#register-password', 'Primera12345!');
    input('#register-confirm', 'Primera12345!');
    await submit();
    expect(auth.register).toHaveBeenCalledWith('Ana', admin.correo, 'Primera12345!');
    expect(router.url).toBe('/perfil');
    input('#profile-bio', 'Mi perfil');
    await submit();
    expect(auth.updateProfile).toHaveBeenCalledWith('Ana', admin.correo, 'Mi perfil');
    const generate = Array.from(host.querySelectorAll('button')).find((b) =>
      b.textContent.includes('código'),
    );
    expect(generate).toBeDefined();
    generate!.click();
    await render();
    expect(host.textContent).toContain('respaldo-123');
  });

  it('protege la administración y permite editar usuarios y confirmar una eliminación', async () => {
    await visit('/administracion');
    expect(router.url).toBe('/ingresar');
    current.set({ ...admin, rol: 'USUARIO' });
    await visit('/moderacion');
    expect(router.url).toBe('/');
    current.set(admin);
    const other = { id: 9, nombre: 'Pedro', correo: 'p@example.test', rol: 'USUARIO' as const };
    spyOn(AdminApi.prototype, 'users').and.resolveTo({ usuarios: [other], totalPaginas: 2 });
    spyOn(AdminApi.prototype, 'categories').and.resolveTo([
      { id: 3, nombre: 'Arte', descripcion: 'Obras' },
    ]);
    const update = spyOn(AdminApi.prototype, 'updateUser').and.resolveTo(other);
    const remove = spyOn(AdminApi.prototype, 'remove').and.resolveTo();
    await visit('/administracion');
    element('app-admin-page li button').click();
    await render();
    await submit('form:has(input[type=email])');
    expect(update).toHaveBeenCalledWith(9, 'Pedro', other.correo);
    const confirm = spyOn(window, 'confirm').and.returnValue(false);
    element('app-admin-page li button.btn-outline-danger').click();
    expect(remove).not.toHaveBeenCalled();
    confirm.and.returnValue(true);
    element('app-admin-page li button.btn-outline-danger').click();
    await render();
    expect(remove).toHaveBeenCalledWith('usuarios', 9);
  });

  it('publica, edita y elimina un comentario desde el detalle', async () => {
    current.set(admin);
    spyOn(ForumService.prototype, 'loadDetail').and.callFake(async function (this: ForumService) {
      this.currentTopic.set(topic);
      this.comments.set([{ ...topic, id: 11, topicId: topic.id }]);
    });
    const save = spyOn(ForumService.prototype, 'saveComment').and.resolveTo();
    const remove = spyOn(ForumService.prototype, 'remove').and.resolveTo();
    await visit('/temas/8');
    await submit('form:has(#new-comment)');
    expect(save).not.toHaveBeenCalled();
    input('#new-comment', 'Mi aporte');
    await submit('form:has(#new-comment)');
    expect(save).toHaveBeenCalledWith(8, 'Mi aporte');
    element('.comment-card button').click();
    await render();
    input('#edit-11', 'Corregido');
    await submit('.comment-card form');
    expect(save).toHaveBeenCalledWith(8, 'Corregido', 11);
    element('.comment-card button.btn-outline-danger').click();
    await render();
    element('.alert-warning button.btn-danger').click();
    await render();
    expect(remove).toHaveBeenCalledWith('comment', 11);
    expect(host.textContent).toContain('Contenido eliminado');
  });

  it('agrupa los comentarios por tema y mantiene el título cuando se filtran', async () => {
    current.set(admin);
    const shared = { author: 'Ana', blocked: false, reason: '', parentBlocked: false };
    spyOn(ForumService.prototype, 'loadQueue').and.callFake(async function (this: ForumService) {
      this.moderationItems.set([
        { ...shared, type: 'topic', id: 8, topicId: 8, title: 'Música' },
        { ...shared, type: 'topic', id: 9, topicId: 9, title: 'Cine' },
        { ...shared, type: 'comment', id: 11, topicId: 8, title: 'Un disco' },
        { ...shared, type: 'comment', id: 12, topicId: 9, title: 'Una película' },
      ]);
    });

    await visit('/moderacion');
    const music = element('#moderation-topic-8');
    const cinema = element('#moderation-topic-9');
    expect(music.hidden).toBe(true);
    element('button[aria-controls="moderation-topic-8"]').click();
    await render();
    expect(music.textContent).toContain('Un disco');
    expect(music.textContent).not.toContain('Una película');
    element('button[aria-controls="moderation-topic-9"]').click();
    await render();
    expect(music.hidden).toBe(true);
    expect(cinema.textContent).toContain('Una película');

    const filter = element<HTMLSelectElement>('#moderation-type');
    filter.value = 'comment';
    filter.dispatchEvent(new Event('change'));
    await render();
    expect(element('button[aria-controls="moderation-topic-9"]').textContent).toContain('Cine');
    expect(cinema.querySelector('.moderation-topic-bar button')).toBeNull();
  });

  it('abre la decisión enlazada, exige un motivo y restaura el comentario bloqueado', async () => {
    current.set(admin);
    spyOn(ForumService.prototype, 'loadQueue').and.callFake(async function (this: ForumService) {
      this.moderationItems.set([
        {
          type: 'comment',
          id: 11,
          topicId: 8,
          title: 'Respuesta',
          author: 'Ana',
          blocked: true,
          reason: 'Revisar',
          parentBlocked: true,
        },
      ]);
    });
    const moderate = spyOn(ForumService.prototype, 'moderate').and.resolveTo({});
    await visit('/moderacion?tipo=comment&id=11');
    expect(element('dialog h2').textContent).toContain('Restaurar');
    await submit('dialog form');
    expect(moderate).not.toHaveBeenCalled();
    input('#moderation-reason', 'Revisión aprobada');
    await submit('dialog form');
    expect(moderate).toHaveBeenCalledWith('comment', 11, false, 'Revisión aprobada');
    expect(host.querySelector('dialog')).toBeNull();
    expect(host.textContent).toContain('Contenido restaurado');
  });
});
