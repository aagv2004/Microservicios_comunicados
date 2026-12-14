import { afterNextRender, Component, computed, inject, Injector, signal } from '@angular/core';
import { DOCUMENT, NgTemplateOutlet } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { ForumService } from '../../core/services/forum.service';
import { AuthService, accountError } from '../../core/services/auth.service';
import { ModerationItem } from '../../core/models/forum';
import { trimmedLength } from './forum.validators';

interface ModerationGroup {
  topicId: number;
  topic: ModerationItem | undefined;
  showTopic: boolean;
  comments: ModerationItem[];
}

@Component({
  providers: [ForumService],
  selector: 'app-moderation-page',
  imports: [RouterLink, ReactiveFormsModule, NgTemplateOutlet],
  templateUrl: './moderation-page.html',
  styleUrl: './conversation.css',
})
export class ModerationPage {
  protected readonly forum = inject(ForumService);
  protected readonly auth = inject(AuthService);
  private readonly fb = inject(FormBuilder).nonNullable;
  private readonly injector = inject(Injector);
  private readonly document = inject(DOCUMENT, { optional: true });
  protected readonly filter = signal('all');
  protected readonly type = signal('all');
  protected readonly items = computed(() =>
    this.auth.user()?.rol === 'ADMIN'
      ? this.forum
          .moderationItems()
          .filter(
            (item) =>
              (this.filter() === 'all' || item.blocked === (this.filter() === 'blocked')) &&
              (this.type() === 'all' || item.type === this.type()),
          )
      : [],
  );
  protected readonly groups = computed(() => {
    const topics = new Map<number, ModerationItem>();
    for (const item of this.forum.moderationItems()) {
      if (item.type === 'topic') topics.set(item.topicId, item);
    }
    const groups = new Map<number, ModerationGroup>();
    for (const item of this.items()) {
      let group = groups.get(item.topicId);
      if (!group) {
        group = {
          topicId: item.topicId,
          topic: topics.get(item.topicId),
          showTopic: false,
          comments: [],
        };
        groups.set(item.topicId, group);
      }
      if (item.type === 'topic') group.showTopic = true;
      else group.comments.push(item);
    }
    return [...groups.values()].sort((first, second) => second.topicId - first.topicId);
  });
  protected readonly expandedTopicId = signal<number | null>(null);
  protected readonly selected = signal<ModerationItem | null>(null);
  protected readonly error = signal('');
  protected readonly message = signal('');
  protected readonly form = this.fb.group({ reason: ['', trimmedLength(1, 500)] });
  private readonly route = inject(ActivatedRoute);
  protected readonly busy = signal(false);
  async ngOnInit() {
    await this.forum.loadQueue();
    const route = this.route;
    const params = route?.snapshot.queryParamMap;
    const type = params?.get('tipo');
    const id = Number(params?.get('id'));
    if (
      (type === 'topic' || type === 'comment') &&
      Number.isSafeInteger(id) &&
      id > 0 &&
      this.auth.user()?.rol === 'ADMIN'
    ) {
      this.type.set(type);
      const item = this.forum
        .moderationItems()
        .find((item) => item.type === type && item.id === id);
      if (item) this.select(item);
    }
  }
  protected select(item: ModerationItem): void {
    this.expandedTopicId.set(item.topicId);
    this.selected.set(item);
    this.form.reset();
    this.error.set('');
    this.message.set('');
    const document = this.document;
    if (!document) return;
    afterNextRender(
      () => {
        const dialog = document.getElementById('moderation-decision') as HTMLDialogElement | null;
        if (this.selected() && dialog && !dialog.open) dialog.showModal();
      },
      { injector: this.injector },
    );
  }
  protected cancel(): void {
    const dialog = this.document?.getElementById('moderation-decision') as HTMLDialogElement | null;
    dialog?.close();
    this.selected.set(null);
  }

  protected async submit() {
    if (this.busy()) return;
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const item = this.selected();
    if (!item) return;
    this.busy.set(true);
    try {
      await this.forum.moderate(item.type, item.id, !item.blocked, this.form.getRawValue().reason);
      this.message.set(item.blocked ? 'Contenido restaurado.' : 'Contenido bloqueado.');
      this.cancel();
      await this.forum.loadQueue();
      this.error.set('');
    } catch (error) {
      this.error.set(accountError(error));
    } finally {
      this.busy.set(false);
    }
  }
}
