import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { TopicEditor } from './topic-editor';

describe('topic-editor', () => {
  it('conserva el borrador si Spring rechaza el tema y abre el ID confirmado al reintentar', async () => {
    const paramMap = convertToParamMap({});
    TestBed.configureTestingModule({
      imports: [TopicEditor],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { user: () => ({ id: '4' }), options: {} } },
        { provide: ActivatedRoute, useValue: { paramMap: of(paramMap), snapshot: { paramMap } } },
      ],
    });
    const router = TestBed.inject(Router);
    const navigate = spyOn(router, 'navigate').and.resolveTo(true);
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(TopicEditor);
    fixture.detectChanges();
    http.expectOne('/api/categorias').flush([{ id: 2, nombre: 'Cine' }]);
    await fixture.whenStable();
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
    expect(host.querySelector('form')).toBeTruthy();
    const form = host.querySelector('form')!;
    for (const [selector, value, event] of [
      ['#topic-title', 'Mi tema', 'input'],
      ['#topic-content', 'Mi contenido', 'input'],
      ['#topic-category', '2', 'change'],
    ]) {
      const el = host.querySelector<HTMLInputElement>(selector)!;
      el.value = value;
      el.dispatchEvent(new Event(event));
    }
    form.dispatchEvent(new Event('submit'));
    http
      .expectOne('/api/temas')
      .flush({ mensaje: 'Revisa los datos' }, { status: 400, statusText: 'Bad Request' });
    await fixture.whenStable();
    fixture.detectChanges();
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
    expect(host.querySelector('[role=alert]')?.textContent).toContain('Revisa los datos');
    expect(host.querySelector<HTMLInputElement>('#topic-title')?.value).toBe('Mi tema');
    expect(navigate).not.toHaveBeenCalled();
    form.dispatchEvent(new Event('submit'));
    const req = http.expectOne('/api/temas');
    expect(req.request.body.categoriaId).toBe(2);
    req.flush({ id: 75 });
    await fixture.whenStable();
    expect(navigate).toHaveBeenCalledWith(['/temas', 75]);
    http.verify();
  });
});
