import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { LOCALE_ID } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { Sesion } from '../../core/sesion';
import { ES } from '../../i18n/es';
import {
  Navegador,
  Suscripcion,
  guardarPlanPendiente,
  mensajeError,
  planPendiente,
  vigente,
} from '../../core/suscripciones';
import { tokenDePrueba } from '../../pruebas/tokens';
import { EstadoCuenta } from '../publico/estado-cuenta';
import { Perfil } from './perfil';
import {
  CONSULTAS_EXITO,
  INTERVALO_EXITO_MS,
  Premium,
  PremiumCancelado,
  PremiumExito,
} from './premium';
import { GestionSuscripcion } from './suscripcion';

const PLANES = {
  planes: [
    {
      id: 'plan_mensual',
      nombre: 'Premium Mensual',
      intervalo: 'mensual',
      precio: { monto: 12, moneda: 'USD' },
    },
    {
      id: 'plan_anual',
      nombre: 'Premium Anual',
      intervalo: 'anual',
      precio: { monto: 120, moneda: 'USD' },
    },
  ],
};

const MANANA = new Date(Date.now() + 30 * 86_400_000).toISOString();

function suscripcion(cambios: Partial<Suscripcion> = {}): Suscripcion {
  return {
    id: 's1',
    estado: 'activa',
    plan_id: 'plan_mensual',
    intervalo: 'mensual',
    renovacion_automatica: true,
    periodo_fin: MANANA,
    cancelada_en: null,
    ...cambios,
  };
}

const SIN_SUSCRIPCION = {
  cuerpo: { error: 'sin_suscripcion', mensaje: 'x' },
  opciones: { status: 404, statusText: 'Not Found' },
};

describe('Premium (ms11, AUD-203)', () => {
  let backend: HttpTestingController;
  let navegador: { irA: ReturnType<typeof vi.fn>; origen: () => string };
  let consulta: Record<string, string>;

  beforeEach(() => {
    navegador = { irA: vi.fn(), origen: () => 'https://accionesud.online' };
    consulta = {};
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: LOCALE_ID, useValue: 'es-CO' },
        { provide: Navegador, useValue: navegador },
        {
          provide: ActivatedRoute,
          useFactory: () => ({ snapshot: { queryParamMap: convertToParamMap(consulta) } }),
        },
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    guardarPlanPendiente(null);
  });

  afterEach(() => {
    backend.verify();
    vi.useRealTimers();
    guardarPlanPendiente(null);
  });

  const texto = <T>(f: ComponentFixture<T>) => (f.nativeElement as HTMLElement).textContent ?? '';
  const boton = <T>(f: ComponentFixture<T>, contenido: string) =>
    [...(f.nativeElement as HTMLElement).querySelectorAll('button')].find((b) =>
      b.textContent?.includes(contenido),
    ) as HTMLButtonElement;

  describe('funciones', () => {
    it('vigente exige activa y periodo futuro', () => {
      expect(vigente(suscripcion())).toBe(true);
      expect(vigente(suscripcion({ estado: 'cancelada' }))).toBe(false);
      expect(vigente(suscripcion({ periodo_fin: '2020-01-01T00:00:00Z' }))).toBe(false);
      expect(vigente(suscripcion({ periodo_fin: null }))).toBe(false);
      expect(vigente(null)).toBe(false);
    });

    it('traduce los errores de ms11', () => {
      expect(mensajeError(new Error('x'))).toBe('premium.err.general');
    });

    it('el plan pendiente solo acepta planes válidos', () => {
      guardarPlanPendiente('plan_anual');
      expect(planPendiente()).toBe('plan_anual');
      localStorage.setItem('aud.planPendiente', 'plan_gratis');
      expect(planPendiente()).toBeNull();
    });
  });

  describe('UI-INV-16 Planes', () => {
    async function crear(mia: Suscripcion | null) {
      const f = TestBed.createComponent(Premium);
      f.detectChanges();
      backend.expectOne('/api/suscripciones/planes').flush(PLANES);
      const r = backend.expectOne('/api/suscripciones/me');
      if (mia) r.flush(mia);
      else r.flush(SIN_SUSCRIPCION.cuerpo, SIN_SUSCRIPCION.opciones);
      await f.whenStable();
      f.detectChanges();
      return f;
    }

    it('muestra los planes de ms11 y paga con Stripe Checkout', async () => {
      const f = await crear(null);
      expect(texto(f)).toContain('Premium mensual');
      expect(texto(f)).toContain('USD 12,00');
      expect(texto(f)).toContain('USD 120,00');
      expect(texto(f)).toContain('4242 4242 4242 4242');

      const anual = (f.nativeElement as HTMLElement).querySelector(
        '[data-plan="plan_anual"] button',
      ) as HTMLButtonElement;
      anual.click();
      const r = backend.expectOne({ method: 'POST', url: '/api/suscripciones/checkout' });
      expect(r.request.body).toEqual({
        plan_id: 'plan_anual',
        success_url: 'https://accionesud.online/app/premium/exito',
        cancel_url: 'https://accionesud.online/app/premium/cancelado',
      });
      r.flush(
        { checkout_session_id: 'cs_1', url: 'https://checkout.stripe.com/c/pay/cs_1' },
        { status: 201, statusText: 'Created' },
      );
      expect(navegador.irA).toHaveBeenCalledWith('https://checkout.stripe.com/c/pay/cs_1');
      expect(planPendiente()).toBe('plan_anual');
    });

    it('si ms11 rechaza las URL de regreso usa las suyas', async () => {
      const f = await crear(null);
      boton(f, 'Pagar con Stripe').click();
      backend
        .expectOne('/api/suscripciones/checkout')
        .flush({ error: 'url_invalida', mensaje: 'x' }, { status: 400, statusText: 'Bad' });
      const r = backend.expectOne('/api/suscripciones/checkout');
      expect(r.request.body).toEqual({ plan_id: 'plan_mensual' });
      r.flush({ checkout_session_id: 'cs_2', url: 'https://checkout.stripe.com/2' });
      expect(navegador.irA).toHaveBeenCalledWith('https://checkout.stripe.com/2');
    });

    it('con Stripe sin configurar lo explica', async () => {
      const f = await crear(null);
      boton(f, 'Pagar con Stripe').click();
      backend
        .expectOne('/api/suscripciones/checkout')
        .flush({ error: 'pasarela_no_disponible' }, { status: 503, statusText: 'x' });
      f.detectChanges();
      expect(texto(f)).toContain('Los pagos no están disponibles');
      expect(navegador.irA).not.toHaveBeenCalled();
    });

    it('si ya tiene una vigente vuelve a cargar', async () => {
      const f = await crear(null);
      boton(f, 'Pagar con Stripe').click();
      backend
        .expectOne('/api/suscripciones/checkout')
        .flush({ error: 'suscripcion_vigente' }, { status: 409, statusText: 'x' });
      backend.expectOne('/api/suscripciones/planes').flush(PLANES);
      backend.expectOne('/api/suscripciones/me').flush(suscripcion());
      await f.whenStable();
      f.detectChanges();
      expect(texto(f)).toContain('Ya tiene Premium');
    });

    it('resalta el plan de ?plan= o el elegido en el registro', async () => {
      guardarPlanPendiente('plan_anual');
      const f = await crear(null);
      const elegido = (f.nativeElement as HTMLElement).querySelector('.plan.elegido');
      expect(elegido?.getAttribute('data-plan')).toBe('plan_anual');
    });

    it('si ya es premium muestra su plan y renueva el token si no trae el claim', async () => {
      const sesion = TestBed.inject(Sesion);
      sesion.iniciarConToken(tokenDePrueba({ premium: false }));
      const renovar = vi.spyOn(sesion, 'renovarAhora').mockResolvedValue(true);
      guardarPlanPendiente('plan_mensual');
      const f = await crear(suscripcion());
      expect(texto(f)).toContain('Ya tiene Premium');
      expect(texto(f)).toContain('se renueva el');
      expect(renovar).toHaveBeenCalled();
      expect(planPendiente()).toBeNull();
    });

    it('avisa un pago fallido', async () => {
      const f = await crear(suscripcion({ estado: 'pago_fallido' }));
      expect(texto(f)).toContain('No pudimos cobrar');
    });

    it('si ms11 falla permite reintentar', async () => {
      const f = TestBed.createComponent(Premium);
      f.detectChanges();
      backend.expectOne('/api/suscripciones/planes').flush({}, { status: 500, statusText: 'x' });
      backend.match('/api/suscripciones/me');
      await f.whenStable();
      f.detectChanges();
      expect(texto(f)).toContain('No fue posible');
      boton(f, 'Reintentar').click();
      backend.expectOne('/api/suscripciones/planes').flush(PLANES);
      backend
        .expectOne('/api/suscripciones/me')
        .flush(SIN_SUSCRIPCION.cuerpo, SIN_SUSCRIPCION.opciones);
      await f.whenStable();
      f.detectChanges();
      expect(texto(f)).toContain('USD 12,00');
    });
  });

  describe('UI-INV-16 Regreso de Stripe', () => {
    it('espera el webhook, renueva el token y da la bienvenida', async () => {
      vi.useFakeTimers();
      const sesion = TestBed.inject(Sesion);
      sesion.iniciarConToken(tokenDePrueba({ premium: false }));
      const renovar = vi.spyOn(sesion, 'renovarAhora').mockImplementation(async () => {
        sesion.iniciarConToken(tokenDePrueba({ premium: true }));
        return true;
      });
      guardarPlanPendiente('plan_mensual');
      const f = TestBed.createComponent(PremiumExito);
      f.detectChanges();
      expect(texto(f)).toContain('Estamos activando');
      // El webhook aún no llega: 404 y luego pendiente.
      backend
        .expectOne('/api/suscripciones/me')
        .flush(SIN_SUSCRIPCION.cuerpo, SIN_SUSCRIPCION.opciones);
      await vi.advanceTimersByTimeAsync(INTERVALO_EXITO_MS);
      backend.expectOne('/api/suscripciones/me').flush(suscripcion({ estado: 'pendiente' }));
      await vi.advanceTimersByTimeAsync(INTERVALO_EXITO_MS);
      backend.expectOne('/api/suscripciones/me').flush(suscripcion());
      await vi.advanceTimersByTimeAsync(0);
      f.detectChanges();
      expect(renovar).toHaveBeenCalledTimes(1);
      expect(texto(f)).toContain(ES.premium.exito.listo);
      expect(planPendiente()).toBeNull();
      f.destroy();
    });

    it('si ms01 tarda en poner el claim lo vuelve a pedir', async () => {
      vi.useFakeTimers();
      const sesion = TestBed.inject(Sesion);
      sesion.iniciarConToken(tokenDePrueba({ premium: false }));
      let intentos = 0;
      vi.spyOn(sesion, 'renovarAhora').mockImplementation(async () => {
        intentos++;
        if (intentos === 2) sesion.iniciarConToken(tokenDePrueba({ premium: true }));
        return true;
      });
      const f = TestBed.createComponent(PremiumExito);
      f.detectChanges();
      backend.expectOne('/api/suscripciones/me').flush(suscripcion());
      await vi.advanceTimersByTimeAsync(0);
      expect(intentos).toBe(1);
      await vi.advanceTimersByTimeAsync(INTERVALO_EXITO_MS);
      f.detectChanges();
      expect(intentos).toBe(2);
      expect(texto(f)).toContain(ES.premium.exito.listo);
    });

    it('si nunca se confirma ofrece consultar de nuevo', async () => {
      vi.useFakeTimers();
      const f = TestBed.createComponent(PremiumExito);
      f.detectChanges();
      for (let i = 0; i < CONSULTAS_EXITO; i++) {
        backend
          .expectOne('/api/suscripciones/me')
          .flush(SIN_SUSCRIPCION.cuerpo, SIN_SUSCRIPCION.opciones);
        await vi.advanceTimersByTimeAsync(INTERVALO_EXITO_MS);
      }
      f.detectChanges();
      expect(texto(f)).toContain('tardando en confirmarse');
      boton(f, 'Consultar de nuevo').click();
      backend.expectOne('/api/suscripciones/me').flush(suscripcion({ estado: 'pendiente' }));
      f.destroy();
    });

    it('cancelado: no hubo cobro', () => {
      const f = TestBed.createComponent(PremiumCancelado);
      f.detectChanges();
      expect(texto(f)).toContain('No se hizo ningún cobro');
    });
  });

  describe('UI-INV-17 Gestionar suscripción', () => {
    async function crear(mia: Suscripcion | null, pagos = { pagos: [], siguiente_cursor: null }) {
      const f = TestBed.createComponent(GestionSuscripcion);
      f.detectChanges();
      const r = backend.expectOne('/api/suscripciones/me');
      if (mia) r.flush(mia);
      else r.flush(SIN_SUSCRIPCION.cuerpo, SIN_SUSCRIPCION.opciones);
      if (mia) backend.expectOne((q) => q.url === '/api/suscripciones/me/pagos').flush(pagos);
      await f.whenStable();
      f.detectChanges();
      return f;
    }

    it('sin suscripción invita a Premium', async () => {
      const f = await crear(null);
      expect(texto(f)).toContain('Aún no tiene Premium');
    });

    it('muestra el estado, cancela la renovación y conserva el acceso', async () => {
      const f = await crear(suscripcion(), {
        pagos: [
          {
            id: 'p1',
            monto: 12,
            moneda: 'usd',
            estado: 'pagado',
            fecha: '2026-11-24T12:00:00Z',
            stripe_invoice_id: 'in_1',
          },
        ],
        siguiente_cursor: null,
      } as never);
      expect(texto(f)).toContain('Activa');
      expect(texto(f)).toContain('Próxima renovación');
      expect(texto(f)).toContain('USD 12,00');
      expect(texto(f)).toContain('Pagado');

      boton(f, 'Cancelar la renovación').click();
      f.detectChanges();
      expect(texto(f)).toContain('Conserva Premium hasta el final');
      boton(f, 'Sí, cancelar').click();
      const r = backend.expectOne({ method: 'POST', url: '/api/suscripciones/me/cancelar' });
      r.flush(suscripcion({ renovacion_automatica: false }));
      f.detectChanges();
      expect(texto(f)).toContain(ES.suscripcion.cancelada);
      expect(texto(f)).toContain('Activa · sin renovación');
      expect(texto(f)).toContain('Premium hasta');
      expect(boton(f, 'Cancelar la renovación')).toBeUndefined();
    });

    it('si ya estaba cancelada lo dice', async () => {
      const f = await crear(suscripcion());
      boton(f, 'Cancelar la renovación').click();
      f.detectChanges();
      boton(f, 'Sí, cancelar').click();
      backend
        .expectOne('/api/suscripciones/me/cancelar')
        .flush({ error: 'ya_cancelada' }, { status: 409, statusText: 'x' });
      f.detectChanges();
      expect(texto(f)).toContain('ya estaba cancelada');
    });

    it('abre el portal de Stripe y pagina el historial', async () => {
      const f = await crear(
        suscripcion({ estado: 'cancelada', periodo_fin: '2026-01-01T00:00:00Z' }),
        {
          pagos: [
            {
              id: 'p2',
              monto: 12,
              moneda: 'usd',
              estado: 'fallido',
              fecha: '2026-10-24T12:00:00Z',
              stripe_invoice_id: 'in_2',
            },
          ],
          siguiente_cursor: 'c1',
        } as never,
      );
      expect(texto(f)).toContain('Fallido');
      expect(texto(f)).toContain('Cancelada');
      expect(texto(f)).toContain('Volver a Premium');
      boton(f, 'Ver más').click();
      backend
        .expectOne(
          (q) => q.url === '/api/suscripciones/me/pagos' && q.params.get('cursor') === 'c1',
        )
        .flush({ pagos: [], siguiente_cursor: null });

      boton(f, 'Tarjeta y facturas').click();
      backend
        .expectOne('/api/suscripciones/portal')
        .flush({ error: 'url_invalida' }, { status: 400, statusText: 'x' });
      const r = backend.expectOne('/api/suscripciones/portal');
      expect(r.request.body).toEqual({});
      r.flush({ url: 'https://billing.stripe.com/p/1' });
      expect(navegador.irA).toHaveBeenCalledWith('https://billing.stripe.com/p/1');
    });

    it('con un error del portal lo muestra', async () => {
      const f = await crear(suscripcion());
      boton(f, 'Tarjeta y facturas').click();
      backend
        .expectOne('/api/suscripciones/portal')
        .flush({ error: 'sin_cliente' }, { status: 404, statusText: 'x' });
      f.detectChanges();
      expect(texto(f)).toContain('No tiene una suscripción Premium');
    });

    it('un error al cargar se muestra', async () => {
      const f = TestBed.createComponent(GestionSuscripcion);
      f.detectChanges();
      backend.expectOne('/api/suscripciones/me').flush({}, { status: 503, statusText: 'x' });
      f.detectChanges();
      expect(texto(f)).toContain('no están disponibles');
    });
  });

  describe('regresos y registro', () => {
    it('el perfil redirige el regreso por defecto de ms11', () => {
      consulta = { suscripcion: 'exito' };
      const router = TestBed.inject(Router);
      const ir = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
      TestBed.createComponent(Perfil).detectChanges();
      expect(ir).toHaveBeenCalledWith('/app/premium/exito', { replaceUrl: true });
      backend.expectNone('/api/usuarios/me');
    });

    it('UI-PUB-04 ofrece pagar el plan elegido en el registro', async () => {
      guardarPlanPendiente('plan_mensual');
      TestBed.inject(Sesion).iniciarConToken(tokenDePrueba());
      const f = TestBed.createComponent(EstadoCuenta);
      f.detectChanges();
      backend.expectOne('/api/usuarios/me').flush({ perfil: { cuentaBrokerEstado: 'ACTIVE' } });
      await f.whenStable();
      f.detectChanges();
      expect(texto(f)).toContain('pendiente de pago');
      const enlace = (f.nativeElement as HTMLElement).querySelector(
        '[data-prueba="plan-pendiente"] a',
      ) as HTMLAnchorElement;
      expect(enlace.getAttribute('href')).toBe('/app/premium?plan=plan_mensual');
    });

    it('UI-PUB-04 no lo ofrece a quien ya es premium', async () => {
      guardarPlanPendiente('plan_mensual');
      TestBed.inject(Sesion).iniciarConToken(tokenDePrueba({ premium: true }));
      const f = TestBed.createComponent(EstadoCuenta);
      f.detectChanges();
      backend.expectOne('/api/usuarios/me').flush({ perfil: { cuentaBrokerEstado: 'ACTIVE' } });
      await f.whenStable();
      f.detectChanges();
      expect(texto(f)).not.toContain('pendiente de pago');
    });
  });
});
