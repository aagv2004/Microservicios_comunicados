import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AuthService, accountError } from './auth.service';
import {
  Category,
  ForumComment,
  ModerationItem,
  Topic,
  TopicInput,
  TopicSummary,
} from '../models/forum';

interface ApiContent {
  id: number;
  contenido: string;
  autorId: number;
  autorNombre?: string | null;
  creadoEn: string;
  actualizadoEn: string;
}
interface ApiTopic extends ApiContent {
  titulo: string;
  categoriaId: number;
  categoriaNombre: string;
}
interface ApiComment extends ApiContent {
  temaId: number;
}
interface Summary {
  tema: ApiTopic;
  respuestas: number;
  bloqueado: boolean;
  motivo: string | null;
}
interface QueueItem {
  tipo: 'topic' | 'comment';
  id: number;
  temaId: number;
  texto: string;
  autorId: number;
  autorNombre?: string | null;
  bloqueado: boolean;
  motivo: string | null;
  temaBloqueado: boolean;
}
interface CommentPage {
  elementos: ApiComment[];
  totalPaginas: number;
}

@Injectable({ providedIn: 'root' })
export class ForumService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  readonly categories = signal<readonly Category[]>([]);
  readonly topics = signal<readonly TopicSummary[]>([]);
  readonly currentTopic = signal<Topic | undefined>(undefined);
  readonly comments = signal<readonly ForumComment[]>([]);
  readonly moderationItems = signal<readonly ModerationItem[]>([]);
  readonly loading = signal(false);
  readonly loadError = signal('');
  private generation = 0;

  private author(id: number, nombre?: string | null) {
    const user = this.auth.user();
    return user?.id === String(id) ? user.nombre : nombre || 'Usuario #' + id;
  }
  private content(row: ApiContent) {
    return {
      id: row.id,
      authorId: String(row.autorId),
      author: this.author(row.autorId, row.autorNombre),
      content: row.contenido,
      createdAt: row.creadoEn,
      updatedAt: row.actualizadoEn,
      blocked: false,
      moderationReason: '',
      moderatorId: null,
    };
  }
  private topic(row: ApiTopic): Topic {
    return { ...this.content(row), title: row.titulo, categoryId: String(row.categoriaId) };
  }
  categoryName(id: string) {
    return this.categories().find((c) => c.id === id)?.name ?? '';
  }
  canEdit(item: { authorId: string; blocked: boolean }) {
    return this.auth.user()?.id === item.authorId && !item.blocked;
  }

  private async fetchCategories() {
    const rows = await firstValueFrom(
      this.http.get<{ id: number; nombre: string }[]>('/api/categorias'),
    );
    return rows.map((c) => ({ id: String(c.id), name: c.nombre, symbol: '#' }));
  }

  // El resultado de una navegación anterior nunca reemplaza la pantalla actual.
  private async load(read: () => Promise<() => void>) {
    const generation = ++this.generation;
    this.loadError.set('');
    this.loading.set(true);
    try {
      const apply = await read();
      if (generation === this.generation) apply();
    } catch (error) {
      if (generation === this.generation) this.loadError.set(accountError(error));
    } finally {
      if (generation === this.generation) this.loading.set(false);
    }
  }
  loadTopics(own = false) {
    return this.load(async () => {
      const [categories, rows] = await Promise.all([
        this.fetchCategories(),
        firstValueFrom(
          this.http.get<Summary[]>(
            '/api/vistas/' + (own ? 'mis-temas' : 'portada'),
            own ? this.auth.options : {},
          ),
        ),
      ]);
      const summaries = rows.map((r) => {
        const topic = this.topic(r.tema);
        return {
          ...topic,
          blocked: r.bloqueado,
          moderationReason: r.motivo ?? '',
          replies: r.respuestas,
          excerpt: topic.content.slice(0, 180),
          initials: topic.author
            .split(/\s+/)
            .slice(0, 2)
            .map((w) => w[0])
            .join(''),
        };
      });
      return () => {
        this.categories.set(categories);
        this.topics.set(summaries);
      };
    });
  }
  loadEditor(id?: number) {
    this.currentTopic.set(undefined);
    return this.load(async () => {
      const [categories, row] = await Promise.all([
        this.fetchCategories(),
        id === undefined ? undefined : firstValueFrom(this.http.get<ApiTopic>('/api/temas/' + id)),
      ]);
      return () => {
        this.categories.set(categories);
        this.currentTopic.set(row ? this.topic(row) : undefined);
      };
    });
  }
  loadDetail(id: number) {
    if (this.currentTopic()?.id !== id) {
      this.currentTopic.set(undefined);
      this.comments.set([]);
    }
    return this.load(async () => {
      const row = await firstValueFrom(this.http.get<ApiTopic>('/api/temas/' + id));
      const comments: ForumComment[] = [];
      let page = 0;
      let pages: number;
      do {
        const result = await firstValueFrom(
          this.http.get<CommentPage>('/api/temas/' + id + '/comentarios', {
            params: { pagina: page, tamanio: 100 },
          }),
        );
        comments.push(...result.elementos.map((c) => ({ ...this.content(c), topicId: c.temaId })));
        pages = result.totalPaginas;
        page++;
      } while (page < pages);
      return () => {
        this.currentTopic.set(this.topic(row));
        this.comments.set(comments);
        this.categories.set([
          { id: String(row.categoriaId), name: row.categoriaNombre, symbol: '#' },
        ]);
      };
    });
  }
  loadQueue() {
    return this.load(async () => {
      const rows = await firstValueFrom(
        this.http.get<{ temas: QueueItem[]; comentarios: QueueItem[] }>(
          '/api/vistas/moderacion',
          this.auth.options,
        ),
      );
      const items = [...rows.temas, ...rows.comentarios].map((r) => ({
        type: r.tipo,
        id: r.id,
        topicId: r.temaId,
        title: r.texto,
        author: this.author(r.autorId, r.autorNombre),
        blocked: r.bloqueado,
        reason: r.motivo ?? '',
        parentBlocked: r.temaBloqueado,
      }));
      return () => this.moderationItems.set(items);
    });
  }
  saveTopic(input: TopicInput, id?: number) {
    const data = {
      titulo: input.title.trim(),
      contenido: input.content.trim(),
      categoriaId: Number(input.categoryId),
    };
    return firstValueFrom(
      id === undefined
        ? this.http.post<ApiTopic>('/api/temas', data, this.auth.options)
        : this.http.put<ApiTopic>('/api/temas/' + id, data, this.auth.options),
    );
  }
  saveComment(topicId: number, content: string, id?: number) {
    const data = { contenido: content.trim() };
    return firstValueFrom(
      id === undefined
        ? this.http.post<ApiComment>(
            '/api/temas/' + topicId + '/comentarios',
            data,
            this.auth.options,
          )
        : this.http.put<ApiComment>('/api/comentarios/' + id, data, this.auth.options),
    );
  }
  remove(type: 'topic' | 'comment', id: number) {
    return firstValueFrom(
      this.http.delete<void>(
        '/api/' + (type === 'topic' ? 'temas' : 'comentarios') + '/' + id,
        this.auth.options,
      ),
    );
  }
  moderate(type: 'topic' | 'comment', id: number, blocked: boolean, reason: string) {
    return firstValueFrom(
      this.http.put(
        '/api/moderacion/' + (type === 'topic' ? 'temas' : 'comentarios') + '/' + id,
        { bloqueado: blocked, motivo: reason.trim() },
        this.auth.options,
      ),
    );
  }
}
