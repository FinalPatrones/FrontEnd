import { TestBed } from '@angular/core/testing';
import { Usuario } from './modelos';
import { Sesion } from './sesion';
import {
  AGRUPAR_MS,
  CIERRE_SESION_REVOCADA,
  FABRICA_SOCKET,
  MensajeTiempoReal,
  TiempoReal,
  urlSocket,
} from './tiempo-real';

/** WebSocket falso: guarda la URL, los protocolos y deja disparar sus eventos. */
class SocketFalso {
  static abiertos: SocketFalso[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((e: MessageEvent) => void) | null = null;
  onclose: ((e?: CloseEvent) => void) | null = null;
  cerrado = false;
  constructor(
    readonly url: string,
    readonly protocolos: string[],
  ) {
    SocketFalso.abiertos.push(this);
  }
  close() {
    this.cerrado = true;
  }
  recibir(datos: string) {
    this.onmessage?.({ data: datos } as MessageEvent);
  }
}

function token(exp = Math.floor(Date.now() / 1000) + 900): string {
  const parte = (o: object) => btoa(JSON.stringify(o)).replace(/=+$/, '');
  return `${parte({ alg: 'RS256' })}.${parte({
    sub: 'u-1',
    exp,
    roles: ['INVERSIONISTA'],
    nombre: 'Ana',
    estado: 'ACTIVO',
  })}.firma`;
}

describe('TiempoReal (socket de ms13)', () => {
  let sesion: Sesion;
  let tiempoReal: TiempoReal;
  let recibidos: MensajeTiempoReal[];

  beforeEach(() => {
    vi.useFakeTimers();
    SocketFalso.abiertos = [];
    TestBed.configureTestingModule({
      providers: [
        {
          provide: FABRICA_SOCKET,
          useValue: (url: string, p: string[]) => new SocketFalso(url, p) as unknown as WebSocket,
        },
      ],
    });
    sesion = TestBed.inject(Sesion);
    tiempoReal = TestBed.inject(TiempoReal);
    recibidos = [];
    tiempoReal.mensajes.subscribe((m) => recibidos.push(m));
  });

  afterEach(() => {
    sesion.cerrar();
    vi.useRealTimers();
  });

  it('se conecta con el token en el subprotocolo, no en la URL', () => {
    const tk = token();
    sesion.iniciarConToken(tk);
    TestBed.tick();
    const s = SocketFalso.abiertos[0];
    expect(s.url).toBe(urlSocket());
    expect(s.url).not.toContain(tk);
    expect(s.protocolos).toEqual(['acciones-ud', tk]);
    s.onopen?.();
    expect(tiempoReal.conectado()).toBe(true);

    s.recibir('{"tipo":"notificacion","datos":{"id":"x"}}');
    s.recibir('no json');
    s.recibir('{"sin":"tipo"}');
    expect(recibidos).toEqual([{ tipo: 'notificacion', datos: { id: 'x' } }]);
  });

  it('se reconecta con espera creciente y se cierra con la sesión', () => {
    sesion.iniciarConToken(token());
    TestBed.tick();
    SocketFalso.abiertos[0].onclose?.();
    expect(tiempoReal.conectado()).toBe(false);
    vi.advanceTimersByTime(999);
    expect(SocketFalso.abiertos).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(SocketFalso.abiertos).toHaveLength(2);
    SocketFalso.abiertos[1].onclose?.();
    vi.advanceTimersByTime(2000);
    expect(SocketFalso.abiertos).toHaveLength(3);

    sesion.cerrar();
    TestBed.tick();
    expect(SocketFalso.abiertos[2].cerrado).toBe(true);
    // El cierre propio no reconecta.
    SocketFalso.abiertos[2].onclose?.();
    vi.advanceTimersByTime(60_000);
    expect(SocketFalso.abiertos).toHaveLength(3);
  });

  it('con un token renovado abre otro socket y cierra el anterior', () => {
    sesion.iniciarConToken(token());
    TestBed.tick();
    sesion.iniciarConToken(token(Math.floor(Date.now() / 1000) + 1800));
    TestBed.tick();
    expect(SocketFalso.abiertos).toHaveLength(2);
    expect(SocketFalso.abiertos[0].cerrado).toBe(true);
  });

  it('sin token (acceso de demostración) no se conecta', () => {
    sesion.iniciar({ nombre: 'Demo', rol: 'inversionista' } as Usuario);
    TestBed.tick();
    expect(SocketFalso.abiertos).toHaveLength(0);
  });

  it('con 4403 (token revocado) renueva una vez y no reintenta con el mismo token', async () => {
    const renovar = vi.fn().mockResolvedValue(false);
    sesion.renovarCon(renovar);
    sesion.iniciarConToken(token());
    TestBed.tick();
    SocketFalso.abiertos[0].onclose?.({ code: CIERRE_SESION_REVOCADA } as CloseEvent);
    await Promise.resolve();
    expect(renovar).toHaveBeenCalledTimes(1);
    expect(tiempoReal.conectado()).toBe(false);
    vi.advanceTimersByTime(60_000);
    expect(SocketFalso.abiertos).toHaveLength(1);
  });

  it('con 4403 y un token nuevo de ms01 vuelve a conectar', async () => {
    sesion.renovarCon(() => {
      sesion.iniciarConToken(token(Math.floor(Date.now() / 1000) + 1800));
      return Promise.resolve(true);
    });
    sesion.iniciarConToken(token());
    TestBed.tick();
    SocketFalso.abiertos[0].onclose?.({ code: CIERRE_SESION_REVOCADA } as CloseEvent);
    await Promise.resolve();
    TestBed.tick();
    expect(SocketFalso.abiertos).toHaveLength(2);
  });

  it('con 4401 (token vencido) o una caída reconecta', () => {
    sesion.iniciarConToken(token());
    TestBed.tick();
    SocketFalso.abiertos[0].onclose?.({ code: 4401 } as CloseEvent);
    vi.advanceTimersByTime(1000);
    expect(SocketFalso.abiertos).toHaveLength(2);
  });

  it('separa los mensajes por tipo y agrupa los cambios seguidos', () => {
    sesion.iniciarConToken(token());
    TestBed.tick();
    const s = SocketFalso.abiertos[0];
    const ordenes: string[] = [];
    let recargas = 0;
    tiempoReal.de('orden.estado').subscribe((e) => ordenes.push(`${e.ordenId}:${e.estadoNuevo}`));
    tiempoReal.cambios('saldo', 'alerta').subscribe(() => recargas++);

    s.recibir('{"tipo":"orden.estado","datos":{"ordenId":"o-1","estadoNuevo":"EJECUTADA"}}');
    s.recibir('{"tipo":"orden.estado","datos":null}');
    s.recibir('{"tipo":"saldo","datos":{"tipo":"SaldoActualizado","disponible":"10.00"}}');
    s.recibir('{"tipo":"saldo","datos":{"tipo":"PortafolioActualizado","ticker":"AAPL"}}');
    vi.advanceTimersByTime(AGRUPAR_MS);
    s.recibir('{"tipo":"alerta","datos":{"reglaId":"r-1"}}');
    s.recibir('{"tipo":"notificacion","datos":{}}');
    vi.advanceTimersByTime(AGRUPAR_MS);

    expect(ordenes).toEqual(['o-1:EJECUTADA']);
    expect(recargas).toBe(2);
  });

  it('arma wss detrás de https', () => {
    expect(urlSocket({ protocol: 'https:', host: 'accionesud.online' })).toBe(
      'wss://accionesud.online/ws',
    );
    expect(urlSocket({ protocol: 'http:', host: 'localhost:4200' })).toBe('ws://localhost:4200/ws');
  });
});
