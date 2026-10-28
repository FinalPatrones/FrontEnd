import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Dinero } from '../../compartido/dinero';
import { Mercados } from '../../core/mercados';

/** UI-PUB-01 · Inicio (landing). Mercados y planes son fijos hasta conectar ms02 y ms11. */
@Component({
  selector: 'aud-inicio-publico',
  imports: [Dinero, RouterLink],
  templateUrl: './inicio-publico.html',
  styleUrl: './inicio-publico.scss',
})
export class InicioPublico {
  protected readonly mercados = inject(Mercados);

  // TODO(ms11): GET /api/suscripciones/planes.
  protected readonly planes = [
    {
      nombre: 'Estándar',
      precio: 0,
      periodo: 'sin costo mensual',
      beneficios: [
        'Cotizaciones en tiempo real',
        'Órdenes Market y Limit',
        'Portafolio y reportes',
      ],
      destacado: false,
    },
    {
      nombre: 'Premium mensual',
      precio: 12,
      periodo: 'por mes',
      beneficios: ['Todo lo de Estándar', 'Watchlist ilimitada', 'Alertas de precio'],
      destacado: true,
    },
    {
      nombre: 'Premium anual',
      precio: 120,
      periodo: 'por año · 2 meses gratis',
      beneficios: ['Todo lo de Premium', 'Facturación anual', 'Cancela cuando quieras'],
      destacado: false,
    },
  ];
}
