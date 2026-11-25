import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

/**
 * Suscripción Premium de ms11 (/api/suscripciones, AUD-167 · AUD-203). El cobro lo
 * hace Stripe Checkout: el frontend pide la sesión, redirige a la URL de Stripe y,
 * al volver, consulta el estado hasta que el webhook lo deje `activa`. El claim
 * `premium` del token lo pone ms01 al consumir `SuscripcionActivada`, así que tras
 * activarse se renueva el token.
 */

export type IdPlan = 'plan_mensual' | 'plan_anual';
export const PLANES_VALIDOS: readonly IdPlan[] = ['plan_mensual', 'plan_anual'];

export type EstadoSuscripcion = 'pendiente' | 'activa' | 'pago_fallido' | 'cancelada' | 'vencida';

export interface Plan {
  id: IdPlan;
  nombre: string;
  intervalo: 'mensual' | 'anual';
  precio: { monto: number; moneda: string };
}

export interface Suscripcion {
  id: string;
  estado: EstadoSuscripcion;
  plan_id: IdPlan;
  intervalo: 'mensual' | 'anual';
  renovacion_automatica: boolean;
  periodo_fin: string | null;
  cancelada_en: string | null;
}

export interface Pago {
  id: string;
  monto: number;
  moneda: string;
  estado: string;
  fecha: string;
  stripe_invoice_id: string | null;
}

export interface PaginaPagos {
  pagos: Pago[];
  siguiente_cursor: string | null;
}

/** Da acceso premium: activa y con el periodo pagado vigente (igual que ms11). */
export function vigente(s: Suscripcion | null, ahora = Date.now()): boolean {
  return !!s && s.estado === 'activa' && !!s.periodo_fin && Date.parse(s.periodo_fin) > ahora;
}

/** Código del error de ms11 (`{error, mensaje}`): `sin_suscripcion`, `suscripcion_vigente`… */
export function errorSuscripcion(e: unknown): { estado: number; codigo: string | null } {
  if (e instanceof HttpErrorResponse) {
    const cuerpo = e.error as { error?: unknown } | null;
    return {
      estado: e.status,
      codigo: cuerpo && typeof cuerpo.error === 'string' ? cuerpo.error : null,
    };
  }
  return { estado: 0, codigo: null };
}

/** Clave de traducción para un error de ms11. */
export function mensajeError(e: unknown): string {
  const { estado, codigo } = errorSuscripcion(e);
  if (codigo === 'suscripcion_vigente') return 'premium.err.vigente';
  if (codigo === 'ya_cancelada') return 'premium.err.yaCancelada';
  if (codigo === 'sin_cliente' || codigo === 'sin_suscripcion') return 'premium.err.sinSuscripcion';
  if (estado === 503) return 'premium.err.noDisponible';
  return 'premium.err.general';
}

@Injectable({ providedIn: 'root' })
export class SuscripcionesApi {
  private readonly http = inject(HttpClient);

  planes(): Observable<{ planes: Plan[] }> {
    return this.http.get<{ planes: Plan[] }>('/api/suscripciones/planes');
  }

  /** 404 `sin_suscripcion` si nunca tuvo una. */
  mia(): Observable<Suscripcion> {
    return this.http.get<Suscripcion>('/api/suscripciones/me');
  }

  /**
   * Sesión de Stripe Checkout. ms11 solo acepta URL de regreso de APP_URL; con
   * `origen` null usa las suyas (/app/perfil?suscripcion=exito|cancelada).
   */
  checkout(
    plan: IdPlan,
    origen: string | null,
  ): Observable<{ checkout_session_id: string; url: string }> {
    const cuerpo: Record<string, string> = { plan_id: plan };
    if (origen) {
      cuerpo['success_url'] = `${origen}/app/premium/exito`;
      cuerpo['cancel_url'] = `${origen}/app/premium/cancelado`;
    }
    return this.http.post<{ checkout_session_id: string; url: string }>(
      '/api/suscripciones/checkout',
      cuerpo,
    );
  }

  /** Cancela la renovación: sigue premium hasta `periodo_fin`. */
  cancelar(): Observable<Suscripcion> {
    return this.http.post<Suscripcion>('/api/suscripciones/me/cancelar', null);
  }

  /** Portal de cliente de Stripe (tarjeta, facturas, reanudar la renovación). */
  portal(origen: string | null): Observable<{ url: string }> {
    return this.http.post<{ url: string }>(
      '/api/suscripciones/portal',
      origen ? { return_url: `${origen}/app/perfil/suscripcion` } : {},
    );
  }

  pagos(limite = 20, cursor?: string): Observable<PaginaPagos> {
    const params: Record<string, string> = { limit: String(limite) };
    if (cursor) params['cursor'] = cursor;
    return this.http.get<PaginaPagos>('/api/suscripciones/me/pagos', { params });
  }
}

/**
 * Plan que el usuario eligió al registrarse, pendiente de pagar: el pago necesita
 * sesión, que solo existe después de verificar el celular e iniciar sesión. Se
 * guarda en localStorage (no es un dato sensible) y se borra al activar Premium.
 */
const CLAVE_PLAN = 'aud.planPendiente';

export function guardarPlanPendiente(plan: IdPlan | null): void {
  try {
    if (plan) localStorage.setItem(CLAVE_PLAN, plan);
    else localStorage.removeItem(CLAVE_PLAN);
  } catch {
    // Sin localStorage (modo privado estricto): el usuario elige el plan en /app/premium.
  }
}

export function planPendiente(): IdPlan | null {
  try {
    const v = localStorage.getItem(CLAVE_PLAN);
    return PLANES_VALIDOS.includes(v as IdPlan) ? (v as IdPlan) : null;
  } catch {
    return null;
  }
}

/** Abre una URL externa (Stripe). Aparte para poder reemplazarla en las pruebas. */
@Injectable({ providedIn: 'root' })
export class Navegador {
  irA(url: string): void {
    window.location.assign(url);
  }
  origen(): string {
    return window.location.origin;
  }
}
