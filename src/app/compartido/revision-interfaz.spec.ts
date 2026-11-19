import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Subject, filter, map } from 'rxjs';
import { OrdenFirmada } from '../core/asesoria';
import { Sesion } from '../core/sesion';
import { MensajeTiempoReal, TiempoReal } from '../core/tiempo-real';
import { ChatAsesoria } from './chat-asesoria';
import { ChatFlotante } from './chat-flotante';
import { OpcionAccion, SelectorAccion } from './formulario';
import { PCT_COMISION, repartoOrden } from './listas-asesoria';

/** TiempoReal sin socket: las pruebas empujan los mensajes de ms13. */
class TiempoRealFalso {
  readonly mensajes = new Subject<MensajeTiempoReal>();
  readonly conectado = signal(true);
  de(tipo: string) {
    return this.mensajes.pipe(
      filter((m) => m.tipo === tipo),
      map((m) => m.datos),
    );
  }
}

const ID_INV = '11111111-1111-4111-8111-111111111111';
const ID_COM = '22222222-2222-4222-8222-222222222222';

function mensajeChat(id: number, autorId: string, texto = 'Hola'): MensajeTiempoReal {
  return {
    tipo: 'chat.mensaje',
    datos: {
      id,
      autorId,
      autorRol: autorId === ID_INV ? 'INVERSIONISTA' : 'COMISIONISTA',
      texto,
      creadoEn: '2026-11-18T15:00:00Z',
      leidoEn: null,
      asociacionId: 'a1',
      inversionistaId: ID_INV,
      comisionistaId: ID_COM,
    },
  };
}

describe('Revisión de la interfaz (18-nov)', () => {
  let backend: HttpTestingController;
  let socket: TiempoRealFalso;

  beforeEach(() => {
    socket = new TiempoRealFalso();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: TiempoReal, useValue: socket },
      ],
    });
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  describe('reparto de una orden firmada', () => {
    const orden = (extra: Partial<OrdenFirmada>): OrdenFirmada => ({
      ordenId: 'o1',
      inversionistaId: ID_INV,
      comisionistaId: ID_COM,
      origen: 'MANDATO',
      planId: null,
      ticker: 'AAPL',
      lado: 'COMPRA',
      tipo: 'MARKET',
      cantidad: 2,
      totalEstimado: '500.00',
      firmadaEn: '2026-11-18T15:00:00Z',
      estado: null,
      motivo: null,
      cantidadEjecutada: null,
      precioPromedio: null,
      ...extra,
    });

    it('usa lo ejecutado si ms04 ya lo informa y reparte 40 % al comisionista', () => {
      const r = repartoOrden(orden({ cantidadEjecutada: 2, precioPromedio: 200, lado: 'VENTA' }))!;
      expect(r.ejecutada).toBe(true);
      expect(r.valor).toBe(400);
      expect(r.comision).toBeCloseTo(400 * PCT_COMISION);
      expect(r.comisionista).toBeCloseTo(3.2);
      expect(r.cliente).toBeCloseTo(392);
    });

    it('sin ejecución estima con el total; en compra el cliente invierte valor + comisión', () => {
      const r = repartoOrden(orden({}))!;
      expect(r.ejecutada).toBe(false);
      expect(r.cliente).toBeCloseTo(510);
      expect(repartoOrden(orden({ totalEstimado: 'x' }))).toBeNull();
    });
  });

  describe('selector de acción con búsqueda', () => {
    @Component({
      imports: [SelectorAccion],
      template: `<aud-selector-accion id="acc" [opciones]="opciones" [(valor)]="valor" />`,
    })
    class Anfitrion {
      opciones: OpcionAccion[] = [
        { ticker: 'AAPL', empresa: 'Apple Inc.', precio: 198.5 },
        { ticker: 'MSFT', empresa: 'Microsoft', precio: null },
        { ticker: 'JPM', empresa: 'JPMorgan Chase' },
      ];
      valor = '';
    }

    function entrada(f: ComponentFixture<Anfitrion>): HTMLInputElement {
      return (f.nativeElement as HTMLElement).querySelector('#acc') as HTMLInputElement;
    }

    it('filtra por ticker o empresa y elige con el teclado', () => {
      const f = TestBed.createComponent(Anfitrion);
      f.detectChanges();
      const e = entrada(f);
      e.value = 'micro';
      e.dispatchEvent(new Event('input'));
      f.detectChanges();
      const opciones = (f.nativeElement as HTMLElement).querySelectorAll('[role=option]');
      expect(opciones.length).toBe(1);
      expect(opciones[0].textContent).toContain('MSFT');
      e.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
      f.detectChanges();
      expect(f.componentInstance.valor).toBe('MSFT');
      expect(e.value).toBe('MSFT');
    });

    it('flechas, Escape y sin resultados', () => {
      const f = TestBed.createComponent(Anfitrion);
      f.detectChanges();
      const e = entrada(f);
      e.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
      f.detectChanges();
      expect((f.nativeElement as HTMLElement).querySelectorAll('[role=option]').length).toBe(3);
      expect((f.nativeElement as HTMLElement).textContent).toContain('198.50');
      e.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
      e.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp' }));
      e.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
      f.detectChanges();
      expect(f.componentInstance.valor).toBe('AAPL');
      e.value = 'zzz';
      e.dispatchEvent(new Event('input'));
      f.detectChanges();
      expect((f.nativeElement as HTMLElement).querySelector('.sin')).not.toBeNull();
      e.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      f.detectChanges();
      expect((f.nativeElement as HTMLElement).querySelector('[role=listbox]')).toBeNull();
      expect(e.value).toBe('AAPL');
    });
  });

  describe('chat en vivo por /ws', () => {
    it('agrega los mensajes de su conversación sin consultar cada 5 s', async () => {
      TestBed.inject(Sesion).iniciar({
        id: ID_INV,
        nombre: 'Ana',
        rol: 'inversionista',
        premium: false,
      });
      const f = TestBed.createComponent(ChatAsesoria);
      f.componentRef.setInput('yo', ID_INV);
      f.detectChanges();
      backend.match('/api/asesoria/chat').forEach((r) => r.flush({ mensajes: [] }));
      socket.mensajes.next(mensajeChat(5, ID_COM, 'Buenas tardes'));
      // Otro cliente: no es de esta conversación.
      socket.mensajes.next({
        ...mensajeChat(6, ID_COM, 'Ajeno'),
        datos: { ...(mensajeChat(6, ID_COM).datos as object), inversionistaId: 'otro' },
      });
      f.detectChanges();
      await f.whenStable();
      const t = (f.nativeElement as HTMLElement).textContent!;
      expect(t).toContain('Buenas tardes');
      expect(t).not.toContain('Ajeno');
      // Marca como leído en ms12 lo que llegó en vivo.
      backend
        .match((r) => r.url === '/api/asesoria/chat')
        .forEach((r) => r.flush({ mensajes: [] }));
    });
  });

  describe('botón flotante del chat', () => {
    it('inversionista: muestra la foto del comisionista en el panel y en el chat', async () => {
      TestBed.inject(Sesion).iniciar({
        id: ID_INV,
        nombre: 'Ana',
        rol: 'inversionista',
        premium: false,
      });
      const f = TestBed.createComponent(ChatFlotante);
      f.componentRef.setInput('modo', 'inversionista');
      f.detectChanges();
      const url = `/api/usuarios/${ID_COM}/avatar?v=1`;
      backend.expectOne('/api/asesoria/asociacion').flush({
        id: 'a1',
        inversionistaId: ID_INV,
        comisionistaId: ID_COM,
        estado: 'VIGENTE',
        montoAutorizado: '100',
        montoUsado: '0',
        montoDisponible: '100',
        creadaEn: '',
        terminadaEn: null,
        comisionista: {
          id: ID_COM,
          nombre: 'Carlos',
          apellido: 'Ruiz',
          perfil: {},
          avatar: { tipo: 'FOTO', color: '#123456', url },
        },
      });
      f.detectChanges();
      (f.nativeElement.querySelector('.boton-redondo') as HTMLButtonElement).click();
      f.detectChanges();
      backend.match('/api/asesoria/chat').forEach((r) => r.flush({ mensajes: [] }));
      await f.whenStable();
      // La foto se pide con el JWT (HttpClient) en lugar del ícono de color.
      const fotos = backend.match(url);
      expect(fotos.length).toBeGreaterThan(0);
      fotos.forEach((r) => r.flush(new Blob(['x'])));
      expect(f.nativeElement.textContent).toContain('Carlos Ruiz');
    });

    it('comisionista: lista los clientes con pendientes y suma lo que llega en vivo', async () => {
      TestBed.inject(Sesion).iniciar({
        id: ID_COM,
        nombre: 'Carlos',
        rol: 'comisionista',
        roles: ['inversionista', 'comisionista'],
        premium: false,
      });
      const f = TestBed.createComponent(ChatFlotante);
      f.componentRef.setInput('modo', 'comisionista');
      f.detectChanges();
      backend.expectOne('/api/asesoria/clientes').flush({
        clientes: [
          {
            id: 'a1',
            inversionistaId: ID_INV,
            comisionistaId: ID_COM,
            estado: 'VIGENTE',
            montoAutorizado: '100',
            montoUsado: '0',
            montoDisponible: '100',
            creadaEn: '',
            terminadaEn: null,
            clienteNombre: 'Ana Cliente',
            mensajesNoLeidos: 1,
          },
        ],
      });
      f.detectChanges();
      const raiz = f.nativeElement as HTMLElement;
      expect(raiz.querySelector('.contador')!.textContent).toContain('1');
      // Atajo a la interfaz de inversionista (tiene los dos roles).
      expect(raiz.querySelector('a[href="/app/inicio"]')).not.toBeNull();
      socket.mensajes.next(mensajeChat(9, ID_INV));
      f.detectChanges();
      expect(raiz.querySelector('.contador')!.textContent).toContain('2');
      (raiz.querySelector('.boton-redondo:not(a)') as HTMLButtonElement).click();
      f.detectChanges();
      expect(raiz.textContent).toContain('Ana Cliente');
      (raiz.querySelector('.cliente') as HTMLButtonElement).click();
      f.detectChanges();
      backend
        .match(`/api/asesoria/clientes/${ID_INV}/chat`)
        .forEach((r) => r.flush({ mensajes: [] }));
      await f.whenStable();
      expect(raiz.querySelector(`a[href="/asesor/clientes/${ID_INV}"]`)).not.toBeNull();
    });

    it('inversionista sin comisionista: el panel invita a elegir uno', () => {
      TestBed.inject(Sesion).iniciar({
        id: ID_INV,
        nombre: 'Ana',
        rol: 'inversionista',
        premium: false,
      });
      const f = TestBed.createComponent(ChatFlotante);
      f.componentRef.setInput('modo', 'inversionista');
      f.detectChanges();
      backend
        .expectOne('/api/asesoria/asociacion')
        .flush({ error: 'SIN_ASOCIACION' }, { status: 404, statusText: 'x' });
      f.detectChanges();
      const raiz = f.nativeElement as HTMLElement;
      (raiz.querySelector('.boton-redondo') as HTMLButtonElement).click();
      f.detectChanges();
      expect(raiz.querySelector('a[href="/app/comisionista"]')).not.toBeNull();
    });
  });
});
