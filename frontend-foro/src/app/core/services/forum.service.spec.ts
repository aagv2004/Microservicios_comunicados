import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { ForumService } from './forum.service';
import { AuthService } from './auth.service';

describe('forum.service', () => {
  const row = {
    id: 10,
    titulo: 'Conversación',
    contenido: 'Texto',
    categoriaId: 2,
    categoriaNombre: 'Cine',
    autorId: 4,
    creadoEn: '2026-12-09',
    actualizadoEn: '2026-12-09',
  };
  const identity = { id: '4', nombre: 'Ale', rol: 'USUARIO' };
  let http: HttpTestingController;
  let forum: ForumService;
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: AuthService,
          useValue: {
            user: () => identity,
            options: { headers: { Authorization: 'Basic fixture' } },
          },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    forum = TestBed.inject(ForumService);
  });
  afterEach(() => http.verify());

  it('carga en portada las categorías, el autor y el contador devueltos por el backend', async () => {
    const reading = forum.loadTopics();
    http.expectOne('/api/categorias').flush([{ id: 2, nombre: 'Cine' }]);
    const req = http.expectOne('/api/vistas/portada');
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush([{ tema: row, respuestas: 3, bloqueado: false }]);
    await reading;
    expect(forum.categoryName('2')).toBe('Cine');
    expect(forum.topics()[0]).toEqual(
      jasmine.objectContaining({ id: 10, replies: 3, author: 'Ale', excerpt: 'Texto' }),
    );
  });
  it('solicita las publicaciones privadas con la identidad de la sesión', async () => {
    const reading = forum.loadTopics(true);
    http.expectOne('/api/categorias').flush([]);
    const req = http.expectOne('/api/vistas/mis-temas');
    expect(req.request.headers.get('Authorization')).toBe('Basic fixture');
    req.flush([{ tema: row, respuestas: 0, bloqueado: true, motivo: 'Normas' }]);
    await reading;
    expect(forum.canEdit(forum.topics()[0])).toBe(false);
    expect(forum.topics()[0].moderationReason).toBe('Normas');
  });
  it('envía título, categoría y contenido a Spring y usa el ID asignado por la BD', async () => {
    const input = { title: ' Cine ', content: ' Texto ', categoryId: '2' };
    for (const id of [undefined, 10]) {
      const saving = forum.saveTopic(input, id);
      const r = http.expectOne(id ? '/api/temas/10' : '/api/temas');
      expect(r.request.method).toBe(id ? 'PUT' : 'POST');
      expect(r.request.body).toEqual({ titulo: 'Cine', contenido: 'Texto', categoriaId: 2 });
      r.flush(row);
      expect((await saving).id).toBe(10);
    }
  });
  it('recupera comentarios de todas las páginas en orden', async () => {
    const reading = forum.loadDetail(10);
    http.expectOne('/api/temas/10').flush(row);
    for (let pagina = 0; pagina < 2; pagina++) {
      await Promise.resolve();
      const req = http.expectOne(
        (r) => r.url === '/api/temas/10/comentarios' && r.params.get('pagina') === String(pagina),
      );
      req.flush({ elementos: [{ ...row, id: pagina + 8, temaId: 10 }], totalPaginas: 2 });
    }
    await reading;
    expect(forum.comments().map((c) => c.id)).toEqual([8, 9]);
    expect(forum.currentTopic()?.id).toBe(10);
  });
  it('muestra el error de lectura si una conversación está bloqueada', async () => {
    const reading = forum.loadDetail(10);
    http
      .expectOne('/api/temas/10')
      .flush({ mensaje: 'Tema no encontrado' }, { status: 404, statusText: 'Not Found' });
    await reading;
    expect(forum.currentTopic()).toBeUndefined();
    expect(forum.loadError()).toBe('Tema no encontrado');
  });
  it('un detalle tardío no sustituye al de una navegación más reciente', async () => {
    const first = forum.loadDetail(10);
    const second = forum.loadDetail(11);
    http.expectOne('/api/temas/11').flush({ ...row, id: 11 });
    await Promise.resolve();
    http
      .expectOne((r) => r.url === '/api/temas/11/comentarios')
      .flush({ elementos: [], totalPaginas: 0 });
    await second;
    http.expectOne('/api/temas/10').flush(row);
    await Promise.resolve();
    http
      .expectOne((r) => r.url === '/api/temas/10/comentarios')
      .flush({ elementos: [], totalPaginas: 0 });
    await first;
    expect(forum.currentTopic()?.id).toBe(11);
  });
  it('crea, edita y elimina comentarios sin enviar un autor elegido por el cliente', async () => {
    for (const id of [undefined, 8]) {
      const saving = forum.saveComment(10, ' Respuesta ', id);
      const req = http.expectOne(id ? '/api/comentarios/8' : '/api/temas/10/comentarios');
      expect(req.request.method).toBe(id ? 'PUT' : 'POST');
      expect(req.request.body).toEqual({ contenido: 'Respuesta' });
      req.flush({ ...row, id: 8, temaId: 10 });
      await saving;
    }
    for (const type of ['topic', 'comment'] as const) {
      const removing = forum.remove(type, 8);
      const req = http.expectOne('/api/' + (type === 'topic' ? 'temas' : 'comentarios') + '/8');
      expect(req.request.method).toBe('DELETE');
      req.flush(null);
      await removing;
    }
  });
  it('mantiene el bloqueo del tema padre en la bandeja y permite restaurar el comentario', async () => {
    const reading = forum.loadQueue();
    http.expectOne('/api/vistas/moderacion').flush({
      temas: [],
      comentarios: [
        {
          tipo: 'comment',
          id: 8,
          temaId: 10,
          texto: 'Respuesta',
          autorId: 5,
          bloqueado: true,
          motivo: 'Normas',
          temaBloqueado: true,
        },
      ],
    });
    await reading;
    expect(forum.moderationItems()[0]).toEqual(
      jasmine.objectContaining({
        parentBlocked: true,
        blocked: true,
        reason: 'Normas',
      }),
    );
    const saving = forum.moderate('comment', 8, false, ' Aprobado ');
    const req = http.expectOne('/api/moderacion/comentarios/8');
    expect(req.request.body).toEqual({ bloqueado: false, motivo: 'Aprobado' });
    req.flush({});
    await saving;
  });
});
