import { toSignal } from '@angular/core/rxjs-interop';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ForumService } from '../../core/services/forum.service';
import { accountError } from '../../core/services/auth.service';
import { trimmedLength } from './forum.validators';
@Component({
  providers: [ForumService],
  selector: 'app-topic-editor',
  imports: [RouterLink, ReactiveFormsModule],
  templateUrl: './topic-editor.html',
  styleUrl: './conversation.css',
})
export class TopicEditor {
  protected readonly forum = inject(ForumService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder).nonNullable;
  private readonly params = toSignal(this.route.paramMap, {
    initialValue: this.route.snapshot.paramMap,
  });
  protected readonly id = computed(() =>
    this.params().has('id') ? Number(this.params().get('id')) : undefined,
  );
  protected readonly editing = computed(() => this.id() !== undefined);
  protected readonly topic = this.forum.currentTopic;
  protected readonly allowed = computed(
    () => !this.editing() || (!!this.topic() && this.forum.canEdit(this.topic()!)),
  );
  protected readonly error = signal('');
  protected readonly form = this.fb.group({
    title: ['', trimmedLength(3, 150)],
    categoryId: ['', Validators.required],
    content: ['', trimmedLength(1, 10000)],
  });
  protected readonly busy = signal(false);
  constructor() {
    effect(() => {
      const id = this.id();
      untracked(() => void this.prepare(id));
    });
  }
  private async prepare(id?: number) {
    this.error.set('');
    this.form.reset();
    await this.forum.loadEditor(id);
    const topic = this.topic();
    if (id === this.id() && topic)
      this.form.reset({ title: topic.title, content: topic.content, categoryId: topic.categoryId });
  }
  protected async submit() {
    if (this.busy() || this.forum.loading()) return;
    this.error.set('');
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      this.error.set('Revisa el título, la categoría y el contenido.');
      return;
    }
    this.busy.set(true);
    try {
      const values = this.form.getRawValue();
      const saved = await this.forum.saveTopic(values, this.id());
      await this.router.navigate(['/temas', saved.id]);
    } catch (error) {
      this.error.set(accountError(error));
    } finally {
      this.busy.set(false);
    }
  }
}
