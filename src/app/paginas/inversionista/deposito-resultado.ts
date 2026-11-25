import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { Dinero } from '../../compartido/dinero';
import { Revelar } from '../../compartido/efectos';
import { EstadoDeposito, FondosApi, motivoPago } from '../../core/trading';

/** Cada cuánto se consulta el depósito al volver de Stripe, y hasta cuántas veces. */
export const INTERVALO_DEPOSITO_MS = 2_000;
export const CONSULTAS_DEPOSITO = 30;

type Fase = 'esperando' | 'acreditado' | 'fallido' | 'devuelto' | 'demora' | 'error';

/**
 * UI-INV-13 · Regreso de Stripe Checkout con el pago hecho. Stripe avisa a ms11 por webhook
 * y ms11 a ms06, que acredita: se consulta GET /api/fondos/depositos/{id} hasta que el saldo
 * esté acreditado, o hasta saber que el pago falló, venció o se devolvió (p. ej. porque ya
 * había un depósito ese día y el custodio no acepta otro).
 */
@Component({
  selector: 'aud-deposito-exito',
  imports: [Dinero, Revelar, RouterLink, TranslocoPipe],
  template: `
    <section class="tarjeta formulario" audRevelar>
      <span class="etiqueta">UI-INV-13</span>
      @switch (fase()) {
        @case ('esperando') {
          <h1>{{ 'fondos.regreso.esperando' | transloco }}</h1>
          <p class="texto-suave" role="status">{{ 'fondos.regreso.esperandoTexto' | transloco }}</p>
        }
        @case ('acreditado') {
          <span class="pastilla pastilla--positivo">{{
            'fondos.regreso.acreditadoEtiqueta' | transloco
          }}</span>
          <h1>{{ 'fondos.regreso.acreditado' | transloco }}</h1>
          <p>
            {{
              'fondos.regreso.acreditadoTexto' | transloco: { monto: (deposito()?.monto | dinero) }
            }}
          </p>
        }
        @case ('fallido') {
          <h1>{{ 'fondos.regreso.fallido' | transloco }}</h1>
          <div class="aviso aviso--error" role="alert">
            {{ motivo() | transloco }} {{ 'fondos.regreso.sinCobro' | transloco }}
          </div>
        }
        @case ('devuelto') {
          <h1>{{ 'fondos.regreso.devuelto' | transloco }}</h1>
          <div class="aviso" role="alert">
            {{ motivo() | transloco }} {{ 'fondos.regreso.devueltoTexto' | transloco }}
          </div>
        }
        @case ('demora') {
          <h1>{{ 'fondos.regreso.demora' | transloco }}</h1>
          <p class="texto-suave">{{ 'fondos.regreso.demoraTexto' | transloco }}</p>
          <button class="boton" type="button" (click)="empezar()">
            {{ 'fondos.regreso.consultar' | transloco }}
          </button>
        }
        @case ('error') {
          <h1>{{ 'fondos.regreso.noEncontrado' | transloco }}</h1>
          <p class="texto-suave">{{ 'fondos.regreso.noEncontradoTexto' | transloco }}</p>
        }
      }
      <div class="acciones">
        @if (fase() === 'fallido' || fase() === 'devuelto') {
          <a class="boton boton--primario" routerLink="/app/fondos/depositar">{{
            'fondos.regreso.intentar' | transloco
          }}</a>
        }
        <a
          class="boton"
          [class.boton--primario]="fase() === 'acreditado'"
          routerLink="/app/fondos"
          >{{ 'fondos.regreso.irFondos' | transloco }}</a
        >
      </div>
    </section>
  `,
  styles: `
    .acciones {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      margin-top: 12px;
    }
  `,
})
export class DepositoExito implements OnInit, OnDestroy {
  private readonly api = inject(FondosApi);
  private readonly ruta = inject(ActivatedRoute);

  protected readonly fase = signal<Fase>('esperando');
  protected readonly deposito = signal<EstadoDeposito | null>(null);
  protected readonly motivo = signal('fondos.motivos.otro');
  private id: string | null = null;
  private consultas = 0;
  private temporizador: ReturnType<typeof setTimeout> | undefined;

  ngOnInit(): void {
    this.id = this.ruta.snapshot.queryParamMap.get('deposito');
    this.empezar();
  }

  ngOnDestroy(): void {
    clearTimeout(this.temporizador);
  }

  protected empezar(): void {
    clearTimeout(this.temporizador);
    if (!this.id) {
      this.fase.set('error');
      return;
    }
    this.consultas = 0;
    this.fase.set('esperando');
    this.consultar();
  }

  private consultar(): void {
    this.consultas++;
    this.api.estadoDeposito(this.id!).subscribe({
      next: (d) => this.aplicar(d),
      error: (e: unknown) => {
        if (e instanceof HttpErrorResponse && e.status === 404) {
          this.fase.set('error');
        } else {
          this.reintentar();
        }
      },
    });
  }

  private aplicar(d: EstadoDeposito): void {
    this.deposito.set(d);
    this.motivo.set(motivoPago(d.motivoFallo));
    if (d.acreditado) {
      this.fase.set('acreditado');
    } else if (d.estado === 'fallido' || d.estado === 'vencido') {
      this.fase.set('fallido');
    } else if (d.estado === 'rechazado') {
      this.fase.set('devuelto');
    } else {
      this.reintentar();
    }
  }

  private reintentar(): void {
    if (this.consultas >= CONSULTAS_DEPOSITO) {
      this.fase.set('demora');
      return;
    }
    this.temporizador = setTimeout(() => this.consultar(), INTERVALO_DEPOSITO_MS);
  }
}

/**
 * UI-INV-13 · Salió de Stripe sin completar el pago. Si la tarjeta fue rechazada, ms11 guardó
 * el motivo (card_declined, insufficient_funds…) y se muestra; en todo caso no hubo cobro.
 */
@Component({
  selector: 'aud-deposito-cancelado',
  imports: [Revelar, RouterLink, TranslocoPipe],
  template: `
    <section class="tarjeta formulario" audRevelar>
      <span class="etiqueta">UI-INV-13</span>
      <h1>{{ 'fondos.regreso.cancelado' | transloco }}</h1>
      @if (motivo(); as m) {
        <div class="aviso aviso--error" role="alert" data-prueba="motivo">{{ m | transloco }}</div>
      }
      <p class="texto-suave">{{ 'fondos.regreso.canceladoTexto' | transloco }}</p>
      <div class="acciones">
        <a class="boton boton--primario" routerLink="/app/fondos/depositar">{{
          'fondos.regreso.intentar' | transloco
        }}</a>
        <a class="boton" routerLink="/app/fondos">{{ 'fondos.regreso.irFondos' | transloco }}</a>
      </div>
    </section>
  `,
  styles: `
    .acciones {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      margin-top: 12px;
    }
  `,
})
export class DepositoCancelado implements OnInit {
  private readonly api = inject(FondosApi);
  private readonly ruta = inject(ActivatedRoute);

  /** Motivo del último intento rechazado, si Stripe alcanzó a cobrar y falló. */
  protected readonly motivo = signal<string | null>(null);

  ngOnInit(): void {
    const id = this.ruta.snapshot.queryParamMap.get('deposito');
    if (!id) {
      return;
    }
    this.api.estadoDeposito(id).subscribe({
      next: (d) => this.motivo.set(d.motivoFallo ? motivoPago(d.motivoFallo) : null),
      error: () => this.motivo.set(null),
    });
  }
}
