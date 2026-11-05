import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Dinero } from '../../compartido/dinero';
import { FocoLuz, Revelar } from '../../compartido/efectos';

const PASOS = ['Pendiente', 'Enviada', 'En ejecución', 'Ejecutada'];

const ORDEN_DEMO = {
  id: 'ORD-20481',
  activo: 'AAPL',
  empresa: 'Apple Inc.',
  operacion: 'Compra Limit',
  creada: 'hoy 10:41:58 ET',
  duracion: '1,8 s',
  precioReal: 175.08,
  cantidadEjecutada: 10,
  cantidadTotal: 10,
  comision: 35.02,
  total: 1785.82,
};

const VARIANTES = [
  {
    titulo: 'Encolada',
    descripcion: 'Encolada para la apertura de NYSE el lunes 8:30 ET.',
    nota: 'Puedes cancelarla en cualquier momento desde Mis órdenes.',
    tono: 'info',
  },
  {
    titulo: 'Ejecución parcial',
    descripcion: 'Se ejecutaron 3 de 10 acciones. El resto sigue activo.',
    nota: 'Precio promedio USD 175,10 · comisión USD 10,51',
    tono: 'aviso',
  },
  {
    titulo: 'Rechazada',
    descripcion: 'Rechazada por el broker: precio fuera de la banda.',
    nota: 'Los fondos reservados ya fueron liberados.',
    tono: 'negativo',
  },
];

@Component({
  selector: 'aud-orden-detalle',
  imports: [Dinero, FocoLuz, Revelar, RouterLink],
  template: `
    <div class="encabezado" audRevelar>
      <div>
        <span class="etiqueta">Detalle de la orden</span>
        <h1>Orden {{ orden().id }}</h1>
        <p class="texto-suave">
          {{ orden().activo }} · {{ orden().operacion }} · creada {{ orden().creada }}
        </p>
      </div>
      <div class="acciones">
        <a class="boton" routerLink="/app/portafolio">Ver portafolio</a>
        <a class="boton boton--primario" routerLink="/app/operar">Nueva orden</a>
      </div>
    </div>

    <section class="tarjeta estado-vivo" audRevelar audFocoLuz>
      <div class="cabecera-panel">
        <div>
          <h2>Estado en vivo</h2>
          <p class="texto-suave">Seguimiento de la orden desde su creación hasta su liquidación.</p>
        </div>
        <span class="pastilla pastilla--positivo">Ejecutada</span>
      </div>

      <ol class="linea-tiempo" aria-label="Progreso de la orden">
        @for (paso of pasos; track paso; let i = $index) {
          <li class="paso" [class.completado]="true" [attr.aria-current]="i === 3 ? 'step' : null">
            <span class="numero">{{ i + 1 }}</span>
            <span class="nombre">{{ paso }}</span>
          </li>
        }
      </ol>

      <div class="resultado">
        <span class="icono-resultado" aria-hidden="true">✓</span>
        <div>
          <strong>Orden ejecutada en {{ orden().duracion }}.</strong>
          <p class="texto-suave">La operación se completó y la comisión quedó liquidada.</p>
        </div>
      </div>

      <div class="metricas">
        <div class="metrica">
          <span class="etiqueta">Precio real</span>
          <strong>{{ orden().precioReal | dinero }}</strong>
        </div>
        <div class="metrica">
          <span class="etiqueta">Cantidad ejecutada</span>
          <strong>{{ orden().cantidadEjecutada }} de {{ orden().cantidadTotal }}</strong>
        </div>
        <div class="metrica">
          <span class="etiqueta">Comisión liquidada</span>
          <strong>{{ orden().comision | dinero }}</strong>
        </div>
        <div class="metrica">
          <span class="etiqueta">Total debitado</span>
          <strong>{{ orden().total | dinero }}</strong>
        </div>
      </div>
    </section>

    <section class="variantes" audRevelar>
      <div class="titulo-variantes">
        <h2>Variantes y alternativas de ejecución</h2>
        <p class="texto-suave">Escenarios que puede presentar una orden según el mercado.</p>
      </div>
      <div class="cuadricula-variantes">
        @for (v of variantes; track v.titulo) {
          <article class="tarjeta variante" audFocoLuz>
            <span class="pastilla" [class]="'pastilla--' + v.tono">{{ v.titulo }}</span>
            <h3>{{ v.titulo }}</h3>
            <p>{{ v.descripcion }}</p>
            <p class="nota texto-suave">{{ v.nota }}</p>
          </article>
        }
      </div>
    </section>
  `,
  styles: `
    .encabezado {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
      flex-wrap: wrap;
      margin-bottom: 16px;
    }
    .encabezado h1 {
      margin: 4px 0;
    }
    .encabezado p {
      margin: 0;
    }
    .acciones {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
    }
    .estado-vivo {
      margin-bottom: 20px;
    }
    .cabecera-panel {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 12px;
      flex-wrap: wrap;
    }
    .cabecera-panel h2 {
      margin: 0;
    }
    .cabecera-panel p {
      margin: 4px 0 0;
      font-size: 0.85rem;
    }
    .linea-tiempo {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 8px;
      padding: 0;
      margin: 24px 0;
      list-style: none;
    }
    .paso {
      position: relative;
      display: grid;
      justify-items: center;
      gap: 8px;
      text-align: center;
      color: var(--texto-suave);
    }
    .paso::before {
      content: '';
      position: absolute;
      top: 16px;
      left: calc(-50% + 16px);
      right: calc(50% + 16px);
      height: 2px;
      background: var(--positivo);
      opacity: 0.55;
    }
    .paso:first-child::before {
      display: none;
    }
    .numero {
      position: relative;
      z-index: 1;
      display: grid;
      place-items: center;
      width: 32px;
      height: 32px;
      border: 2px solid var(--positivo);
      border-radius: 50%;
      background: var(--positivo-fondo);
      color: var(--positivo);
      font-weight: 800;
    }
    .paso.completado {
      color: var(--texto);
      font-weight: 600;
    }
    .nombre {
      font-size: 0.85rem;
    }
    .resultado {
      display: flex;
      align-items: flex-start;
      gap: 12px;
      padding: 14px;
      border: 1px solid rgb(52 211 153 / 30%);
      border-radius: 12px;
      background: var(--positivo-fondo);
    }
    .icono-resultado {
      display: grid;
      place-items: center;
      flex: 0 0 26px;
      width: 26px;
      height: 26px;
      border-radius: 50%;
      background: rgb(52 211 153 / 22%);
      color: var(--positivo);
      font-weight: 800;
    }
    .resultado strong {
      color: var(--positivo);
    }
    .resultado p {
      margin: 3px 0 0;
      font-size: 0.82rem;
    }
    .metricas {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 10px;
      margin-top: 16px;
    }
    .metrica {
      display: grid;
      gap: 3px;
      padding: 12px;
      border: 1px solid var(--border-default);
      border-radius: 12px;
      background: rgb(8 21 18 / 32%);
    }
    .metrica strong {
      font-size: 1rem;
    }
    .titulo-variantes {
      margin-bottom: 12px;
    }
    .titulo-variantes p {
      margin: 4px 0 0;
      font-size: 0.85rem;
    }
    .cuadricula-variantes {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 12px;
    }
    .variante {
      display: grid;
      align-content: start;
      gap: 8px;
    }
    .variante h3 {
      margin: 4px 0 0;
      font-size: 1rem;
    }
    .variante p {
      margin: 0;
      font-size: 0.85rem;
      line-height: 1.5;
    }
    .variante .nota {
      padding-top: 8px;
      border-top: 1px solid var(--border-default);
      font-size: 0.8rem;
    }
    @media (max-width: 900px) {
      .metricas {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
      .cuadricula-variantes {
        grid-template-columns: 1fr;
      }
    }
    @media (max-width: 640px) {
      .linea-tiempo {
        grid-template-columns: 1fr;
        justify-items: start;
      }
      .paso {
        grid-template-columns: 32px 1fr;
        justify-items: start;
        text-align: left;
      }
      .paso::before {
        display: none;
      }
      .acciones {
        width: 100%;
      }
      .acciones .boton {
        flex: 1;
      }
      .metricas {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class OrdenDetalle {
  readonly id = input('ORD-20481');

  protected readonly pasos = PASOS;
  protected readonly variantes = VARIANTES;
  protected readonly orden = computed(() => ({ ...ORDEN_DEMO, id: this.id() || ORDEN_DEMO.id }));
}
