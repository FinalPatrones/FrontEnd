import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { FocoLuz, Revelar } from '../../compartido/efectos';
import { Dinero } from '../../compartido/dinero';
import { Mercados } from '../../core/mercados';

interface Cotizacion {
  simbolo: string;
  precio: string;
  cambio: number;
}

/** Los textos del plan salen de i18n: landing.plan.<clave>.{nombre,nota,b1..b3,accion}. */
interface Plan {
  clave: 'estandar' | 'mensual' | 'anual';
  /** Plan de ms11 que el registro deja elegido (null = estándar, sin costo). */
  id: 'plan_mensual' | 'plan_anual' | null;
  precio: number;
  destacado: boolean;
}

/** UI-PUB-01 · Inicio (landing). Mercados y planes son fijos hasta conectar ms02 y ms11. */
@Component({
  selector: 'aud-inicio-publico',
  imports: [Dinero, RouterLink, Revelar, FocoLuz, TranslocoPipe],
  templateUrl: './inicio-publico.html',
  styleUrl: './inicio-publico.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InicioPublico {
  protected readonly rutas = { registro: '/registro', login: '/login' };

  protected readonly mercados = inject(Mercados);
  protected readonly abierto = computed(() =>
    this.mercados.lista().some((mercado) => mercado.estado === 'abierto'),
  );

  // Datos de ejemplo para la cinta; luego se pueden conectar a /api/cotizaciones.
  protected readonly cinta: Cotizacion[] = [
    { simbolo: 'AAPL', precio: '227.48', cambio: 0.82 },
    { simbolo: 'TSLA', precio: '245.50', cambio: -1.14 },
    { simbolo: 'NVDA', precio: '131.20', cambio: 2.31 },
    { simbolo: 'MSFT', precio: '418.02', cambio: 0.37 },
    { simbolo: 'AMZN', precio: '186.77', cambio: 1.05 },
    { simbolo: 'META', precio: '512.30', cambio: -0.46 },
  ];

  /** Claves de landing.pasos.<clave>.{titulo,texto}. */
  protected readonly pasos = ['cuenta', 'fondos', 'opera'];
  protected readonly beneficios = ['b1', 'b2', 'b3'];

  // Precios fijos: GET /api/suscripciones/planes pide sesión y aquí no la hay. Son
  // los mismos del catálogo de ms11 (app/services/planes.rb).
  protected readonly planes: Plan[] = [
    { clave: 'estandar', id: null, precio: 0, destacado: false },
    { clave: 'mensual', id: 'plan_mensual', precio: 12, destacado: true },
    { clave: 'anual', id: 'plan_anual', precio: 120, destacado: false },
  ];
}
