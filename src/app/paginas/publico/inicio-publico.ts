import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FocoLuz, Revelar } from '../../compartido/efectos';
import { Dinero } from '../../compartido/dinero';
import { Mercados } from '../../core/mercados';

interface Cotizacion {
  simbolo: string;
  precio: string;
  cambio: number;
}

interface Plan {
  nombre: string;
  precio: number;
  nota: string;
  beneficios: string[];
  accion: string;
  destacado: boolean;
}

/** UI-PUB-01 · Inicio (landing). Mercados y planes son fijos hasta conectar ms02 y ms11. */
@Component({
  selector: 'aud-inicio-publico',
  imports: [Dinero, RouterLink, Revelar, FocoLuz],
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

  protected readonly pasos = [
    {
      titulo: 'Crea tu cuenta',
      texto: 'Regístrate y verifica tu identidad para habilitar operaciones.',
    },
    {
      titulo: 'Recarga fondos',
      texto: 'Transfiere desde tu cuenta bancaria para empezar a invertir.',
    },
    {
      titulo: 'Opera',
      texto: 'Compra o vende acciones con comisiones claras y seguimiento en tiempo real.',
    },
  ];

  // TODO(ms11): GET /api/suscripciones/planes.
  protected readonly planes: Plan[] = [
    {
      nombre: 'Estándar',
      precio: 0,
      nota: 'sin costo mensual',
      beneficios: [
        'Cotizaciones en tiempo real',
        'Órdenes Market y Limit',
        'Portafolio y reportes',
      ],
      accion: 'Empezar gratis',
      destacado: false,
    },
    {
      nombre: 'Premium mensual',
      precio: 12,
      nota: 'por mes',
      beneficios: ['Todo lo de Estándar', 'Watchlist ilimitada', 'Alertas de precio'],
      accion: 'Suscribirme',
      destacado: true,
    },
    {
      nombre: 'Premium anual',
      precio: 120,
      nota: 'por año · 2 meses gratis',
      beneficios: ['Todo lo de Premium', 'Facturación anual', 'Cancela cuando quieras'],
      accion: 'Suscribirme',
      destacado: false,
    },
  ];
}
