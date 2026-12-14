import { Component, effect, untracked, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { ForumService } from '../../core/services/forum.service';
import { AuthService, accountError } from '../../core/services/auth.service';
import { trimmedLength } from './forum.validators';
@Component({
  providers: [ForumService],
  selector: 'app-topic-detail',
  imports: [RouterLink, ReactiveFormsModule, DatePipe],
  templateUrl: './topic-detail.html',
  styleUrl: './conversation.css',
})
export class TopicDetail {
  protected readonly forum = inject(ForumService);
  protected readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly params = toSignal(this.route.paramMap, {
    initialValue: this.route.snapshot.paramMap,
  });
  private readonly fb = inject(FormBuilder).nonNullable;
  protected readonly id = computed(() => Number(this.params().get('id')));
  protected readonly topic = this.forum.currentTopic;
  protected readonly comments = this.forum.comments;
  protected readonly error = signal('');
  protected readonly message = signal('');
  protected readonly editingComment = signal<number | null>(null);
  protected readonly deleting = signal<{ type: 'topic' | 'comment'; id: number } | null>(null);
  protected readonly form = this.fb.group({ content: ['', trimmedLength(1, 5000)] });
  protected readonly editForm = this.fb.group({ content: ['', trimmedLength(1, 5000)] });
  protected readonly busy = signal(false);
  constructor() {
    effect(() => {
      const id = this.id();
      untracked(() => {
        this.deleting.set(null);
        this.editingComment.set(null);
        this.form.reset();
        this.editForm.reset();
        this.error.set('');
        this.message.set('');
        void this.forum.loadDetail(id);
      });
    });
  }
  protected submit(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    void this.act(async () => {
      await this.forum.saveComment(this.id(), this.form.getRawValue().content);
      this.form.reset();
    }, 'Comentario publicado.');
  }
  protected startEdit(id: number, content: string): void {
    this.editingComment.set(id);
    this.editForm.reset({ content });
    this.error.set('');
  }
  protected saveComment(): void {
    this.editForm.markAllAsTouched();
    if (this.editForm.invalid) return;
    const id = this.editingComment();
    if (id !== null)
      void this.act(async () => {
        await this.forum.saveComment(this.id(), this.editForm.getRawValue().content, id);
        this.editingComment.set(null);
      }, 'Comentario actualizado.');
  }
  protected confirmDelete(): void {
    const target = this.deleting();
    if (!target) return;
    this.deleting.set(null);
    void this.act(async () => {
      if (target.type === 'topic') {
        await this.forum.remove('topic', target.id);
        await this.router.navigateByUrl('/');
      } else await this.forum.remove('comment', target.id);
    }, 'Contenido eliminado.');
  }
  private async act(action: () => Promise<void>, success: string) {
    if (this.busy()) return;
    this.busy.set(true);
    const id = this.id();
    this.error.set('');
    this.message.set('');
    try {
      await action();
      if (id !== this.id()) return;
      if (this.router.url.startsWith('/temas/')) await this.forum.loadDetail(id);
      this.message.set(success);
    } catch (error) {
      this.error.set(accountError(error));
    } finally {
      this.busy.set(false);
    }
  }
}
