import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ID_CLIENTE, ID_COMISIONISTA, asentar, teclear } from '../pruebas/asesoria';
import { texto } from '../pruebas/formularios';
import { ChatAsesoria, INTERVALO_CHAT_MS } from './chat-asesoria';

const mensaje = (id: number, autorId: string, txt: string) => ({
  id,
  autorId,
  autorRol: autorId === ID_CLIENTE ? 'INVERSIONISTA' : 'COMISIONISTA',
  texto: txt,
  creadoEn: '2026-11-15T14:00:00Z',
  leidoEn: null,
});

describe('Chat inversionista ↔ comisionista (escenario 6)', () => {
  let backend: HttpTestingController;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    backend.verify();
    vi.useRealTimers();
  });

  it('carga el chat del comisionista con un cliente, pide lo nuevo y envía', async () => {
    const f = TestBed.createComponent(ChatAsesoria);
    f.componentRef.setInput('cliente', ID_CLIENTE);
    f.componentRef.setInput('yo', ID_COMISIONISTA);
    f.detectChanges();
    backend
      .expectOne(`/api/asesoria/clientes/${ID_CLIENTE}/chat`)
      .flush({ mensajes: [mensaje(1, ID_CLIENTE, 'Hola')] });
    await asentar(f);
    expect(texto(f)).toContain('Hola');
    expect((f.nativeElement as HTMLElement).querySelectorAll('.mensaje.propio').length).toBe(0);

    vi.advanceTimersByTime(INTERVALO_CHAT_MS);
    const nuevos = backend.expectOne((r) => r.url === `/api/asesoria/clientes/${ID_CLIENTE}/chat`);
    expect(nuevos.request.params.get('desde')).toBe('1');
    nuevos.flush({
      mensajes: [mensaje(1, ID_CLIENTE, 'Hola'), mensaje(2, ID_CLIENTE, '¿Compramos?')],
    });
    await asentar(f);
    expect((f.nativeElement as HTMLElement).querySelectorAll('.mensaje').length).toBe(2);

    await teclear(f, 'chat-texto', 'Sí, AAPL');
    const area = (f.nativeElement as HTMLElement).querySelector('textarea')!;
    area.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    const envio = backend.expectOne(
      (r) => r.method === 'POST' && r.url === `/api/asesoria/clientes/${ID_CLIENTE}/chat`,
    );
    expect(envio.request.body).toEqual({ texto: 'Sí, AAPL' });
    envio.flush(mensaje(3, ID_COMISIONISTA, 'Sí, AAPL'));
    await asentar(f);
    expect((f.nativeElement as HTMLElement).querySelectorAll('.mensaje.propio').length).toBe(1);
    f.destroy();
  });

  it('el inversionista usa su chat; muestra vacío y el error al enviar', async () => {
    const f = TestBed.createComponent(ChatAsesoria);
    f.componentRef.setInput('yo', ID_CLIENTE);
    f.detectChanges();
    backend.expectOne('/api/asesoria/chat').flush({ mensajes: [] });
    await asentar(f);
    expect(texto(f)).toContain('Aún no hay mensajes');

    const area = (f.nativeElement as HTMLElement).querySelector('textarea')!;
    area.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', shiftKey: true }));
    await teclear(f, 'chat-texto', 'Hola');
    (f.nativeElement as HTMLElement).querySelector('form')!.dispatchEvent(new Event('submit'));
    backend
      .expectOne((r) => r.method === 'POST')
      .flush(
        { error: 'SIN_ASOCIACION', mensaje: 'No tiene comisionista' },
        { status: 404, statusText: 'NF' },
      );
    await asentar(f);
    expect(texto(f)).toContain('No tiene comisionista');
    f.destroy();
  });
});
