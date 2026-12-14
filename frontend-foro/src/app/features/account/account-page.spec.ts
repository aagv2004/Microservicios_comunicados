import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AccountPage } from './account-page';

describe('account-page', () => {
  it('envía la recuperación desde el formulario y muestra la confirmación del servidor', async () => {
    const data = { mode: 'recovery' };
    TestBed.configureTestingModule({
      imports: [AccountPage],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ActivatedRoute, useValue: { data: of(data), snapshot: { data } } },
      ],
    });
    const fixture = TestBed.createComponent(AccountPage);
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;
    for (const [id, value] of [
      ['recover-email', 'ale@example.test'],
      ['recover-code', 'codigo-de-respaldo'],
      ['reset-password', 'Segunda12345!'],
      ['reset-confirm', 'Segunda12345!'],
    ]) {
      const input = host.querySelector<HTMLInputElement>('input#' + id)!;
      expect(host.querySelectorAll('[id="' + id + '"]').length).toBe(1);
      input.value = value;
      input.dispatchEvent(new Event('input'));
    }
    host.querySelector('form')!.dispatchEvent(new Event('submit'));
    const http = TestBed.inject(HttpTestingController);
    const req = http.expectOne('/api/auth/restablecer');
    expect(req.request.body).toEqual({
      correo: 'ale@example.test',
      codigo: 'codigo-de-respaldo',
      passwordNueva: 'Segunda12345!',
    });
    req.flush(null);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(host.querySelector('[role=status]')?.textContent).toContain('Contraseña actualizada');
    http.verify();
  });
});
