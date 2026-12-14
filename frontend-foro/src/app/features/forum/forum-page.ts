import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { ForumService } from '../../core/services/forum.service';
@Component({
  providers: [ForumService],
  selector: 'app-forum-page',
  imports: [RouterLink],
  templateUrl: './forum-page.html',
  styleUrl: './forum-page.css',
})
export class ForumPage {
  protected readonly forum = inject(ForumService);
  ngOnInit() {
    void this.forum.loadTopics();
  }
  protected readonly category = signal('');
  protected readonly query = signal('');
  protected readonly auth = inject(AuthService);
  protected readonly topics = computed(() => {
    const query = this.normalize(this.query().trim());
    return this.forum
      .topics()
      .filter(
        (topic) =>
          (!this.category() || topic.categoryId === this.category()) &&
          this.normalize(`${topic.title} ${topic.content} ${topic.author}`).includes(query),
      );
  });
  protected categoryName(id: string): string {
    return this.forum.categories().find((category) => category.id === id)?.name ?? '';
  }
  protected reset(): void {
    this.query.set('');
    this.category.set('');
  }
  private normalize(text: string): string {
    return text
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  }
}
