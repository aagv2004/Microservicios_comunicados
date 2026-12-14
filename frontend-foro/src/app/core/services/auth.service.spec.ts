import { TestBed } from '@angular/core/testing';
import { FormControl, FormGroup } from '@angular/forms';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AuthService } from './auth.service';
import {
  emailValidators,
  matchingPasswords,
  nameValidators,
  passwordRules,
} from '../../shared/forms/validators';

describe('auth.service', () => {
  let service: AuthService;
  const password = 'UnaClave2026!';
  let http: HttpTestingController;
  const account = {
    id: 4,
    nombre: 'Ale',
    correo: 'ale@example.test',
    rol: 'USUARIO',
    biografia: null,
  };
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    service = TestBed.inject(AuthService);
  });
  afterEach(() => {
    sessionStorage.removeItem('nexo.session');
    http.verify();
  });

  async function login() {
    const attempt = service.login(account.correo, password);
    http.expectOne('/api/auth/login').flush({ usuario: account }, { headers: { 'X-Session-Token': 'token-demo' } });
    await attempt;
  }

  it('acepta la identidad devuelta por el registro y normaliza los campos', async () => {
    const registering = service.register(' Ale ', ' ALE@EXAMPLE.TEST ', password);
    const req = http.expectOne('/api/auth/registro');
    expect(req.request.body).toEqual({ nombre: 'Ale', correo: account.correo, password });
    req.flush(account, { headers: { 'X-Session-Token': 'token-demo' } });
    await registering;
    expect(service.user()).toEqual(
      jasmine.objectContaining({ id: '4', biografia: '', rol: 'USUARIO' }),
    );
  });
  it('mantiene el formulario sin sesión cuando el servidor rechaza el login', async () => {
    const attempt = service.login(account.correo, 'incorrecta');
    http.expectOne('/api/auth/login').flush({}, { status: 401, statusText: 'Unauthorized' });
    await expectAsync(attempt).toBeRejected();
    expect(service.user()).toBeNull();
  });
  it('actualiza la identidad y la autorización para las siguientes solicitudes', async () => {
    await login();
    const saving = service.updateProfile('Ale', 'nuevo@example.test', 'Perfil');
    const req = http.expectOne('/api/usuarios/4');
    expect(req.request.headers.get('Authorization')).toBe(
      'Bearer token-demo',
    );
    req.flush({ ...account, correo: 'nuevo@example.test', biografia: 'Perfil' });
    await saving;
    expect(service.user()?.biografia).toBe('Perfil');
    expect(service.options.headers.Authorization).toBe(
      'Bearer token-demo',
    );
    service.logout();
    http.expectOne('/api/auth/logout').flush(null);
    expect(() => service.options).toThrowError(/sesión/);
  });
  it('descarta una respuesta de login que llega después del cierre de sesión', async () => {
    const attempt = service.login(account.correo, password);
    service.logout();
    http.expectOne('/api/auth/login').flush({ usuario: account }, { headers: { 'X-Session-Token': 'token-demo' } });
    await attempt;
    expect(service.user()).toBeNull();
  });
  it('solo emite códigos con sesión y envía la recuperación al servidor', async () => {
    await expectAsync(service.recoveryCode()).toBeRejected();
    await login();
    const issue = service.recoveryCode();
    const req = http.expectOne('/api/auth/codigo-recuperacion');
    expect(req.request.headers.has('Authorization')).toBe(true);
    req.flush({ codigo: 'un-solo-uso' });
    expect(await issue).toBe('un-solo-uso');
    const reset = service.resetPassword(account.correo, 'un-solo-uso', password);
    const change = http.expectOne('/api/auth/restablecer');
    expect(change.request.body).toEqual({
      correo: account.correo,
      codigo: 'un-solo-uso',
      passwordNueva: password,
    });
    change.flush(null);
    await reset;
    http.expectOne('/api/auth/logout').flush(null);
    expect(service.user()).toBeNull();
  });
  it('valida cada regla de contraseña', () => {
    expect(passwordRules(new FormControl(password))).toBeNull();
    const cases: [string, string][] = [
      ['Aa1!', 'passwordLength'],
      ['A'.repeat(65) + 'a1!', 'passwordLength'],
      ['UNACLAVE2026!', 'lowercase'],
      ['unaclave2026!', 'uppercase'],
      ['UnaClaveLarga!', 'digit'],
      ['UnaClave2026', 'special'],
      ['Una Clave2026!', 'whitespace'],
    ];
    for (const [value, key] of cases)
      expect(passwordRules(new FormControl(value))?.[key]).toBe(true);
  });
  it('valida nombre, correo y confirmación de contraseña', () => {
    for (const name of ['', '  ', 'A  ', 'Nombre123'])
      expect(new FormControl(name, nameValidators).invalid).toBe(true);
    expect(new FormControl('María José', nameValidators).valid).toBe(true);
    for (const email of ['', 'correo', 'sin@', 'a'.repeat(151)])
      expect(new FormControl(email, emailValidators).invalid).toBe(true);
    expect(new FormControl('nombre@correo.cl', emailValidators).valid).toBe(true);
    const group = new FormGroup(
      { password: new FormControl(password), confirmacion: new FormControl('otra') },
      matchingPasswords,
    );
    expect(group.hasError('mismatch')).toBe(true);
    group.controls.confirmacion.setValue(password);
    expect(group.valid).toBe(true);
  });
});
