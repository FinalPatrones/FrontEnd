import { Component, computed, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Dinero } from '../../compartido/dinero';

type Sentido = 'compra' | 'venta';
type TipoOrden = 'market' | 'limit';

@Component({
  selector: 'aud-confirmar-orden',
  imports: [Dinero, FormsModule],
  template: `
    <div class="fondo-modal">
      <section
        class="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="titulo-confirmar-orden"
      >
        <header class="cabecera-modal">
          <div>
            <h2 id="titulo-confirmar-orden">Confirma tu orden</h2>
            <p class="texto-suave">Revisa el desglose calculado por el servidor antes de enviar.</p>
          </div>
          <button class="cerrar" type="button" aria-label="Cerrar" (click)="cerrar.emit()">
            ×
          </button>
        </header>

        <dl class="detalle">
          <div>
            <dt>Activo</dt>
            <dd>{{ activo() }} · {{ empresa() }}</dd>
          </div>
          <div>
            <dt>Operación</dt>
            <dd>{{ operacion() }}</dd>
          </div>
          <div>
            <dt>Cantidad</dt>
            <dd>{{ cantidad() }}</dd>
          </div>
          <div>
            <dt>Precio estimado</dt>
            <dd>{{ precio() | dinero }}</dd>
          </div>
          <div>
            <dt>Subtotal</dt>
            <dd>{{ subtotal() | dinero }}</dd>
          </div>
          <div>
            <dt>Comisión (2 %)</dt>
            <dd>{{ comision() | dinero }}</dd>
          </div>
          <div class="total">
            <dt>Total a debitar</dt>
            <dd>{{ total() | dinero }}</dd>
          </div>
        </dl>

        <div class="reparto">
          <span class="etiqueta">Con comisionista: reparto de la comisión</span>
          <p>
            60 % Acciones UD ({{ comisionUd() | dinero }}) · 40 % comisionista ({{
              comisionComisionista() | dinero
            }})
          </p>
        </div>

        <div class="aviso aviso-mercado" role="status">
          {{ mercado() }} está cerrado. Próxima apertura: lunes 8:30 ET.
        </div>

        <label class="confirmacion" for="confirmar-encolada">
          <input
            id="confirmar-encolada"
            type="checkbox"
            [ngModel]="confirmado()"
            (ngModelChange)="confirmado.set($event)"
          />
          <span>Confirmo encolar esta orden hasta la apertura.</span>
        </label>

        <p class="nota texto-suave">
          Otros casos: precio movido más de la tolerancia (reconfirmar), orden grande (OTP con
          CMI-03), orden con comisionista (queda pendiente de revisión).
        </p>

        <footer class="acciones-modal">
          <button class="boton" type="button" (click)="cerrar.emit()">Volver</button>
          <button
            class="boton boton--primario"
            type="button"
            [disabled]="!confirmado()"
            (click)="confirmar.emit()"
          >
            Confirmar orden
          </button>
        </footer>
      </section>
    </div>
  `,
  styles: `
    .fondo-modal {
      position: fixed;
      inset: 0;
      z-index: 60;
      display: grid;
      place-items: center;
      padding: 20px;
      background: rgb(4 10 8 / 72%);
      -webkit-backdrop-filter: blur(6px);
      backdrop-filter: blur(6px);
    }
    .modal {
      width: min(560px, 100%);
      max-height: 92vh;
      overflow-y: auto;
      padding: 22px;
      border: 1px solid var(--border-default);
      border-radius: 20px;
      background: rgb(17 37 31 / 96%);
      box-shadow: 0 30px 80px rgb(0 0 0 / 55%);
    }
    .cabecera-modal {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
      margin-bottom: 18px;
    }
    .cabecera-modal h2 {
      margin: 0;
    }
    .cabecera-modal p {
      margin: 6px 0 0;
      font-size: 0.85rem;
    }
    .cerrar {
      flex: 0 0 auto;
      width: 32px;
      height: 32px;
      border: 1px solid var(--border-default);
      border-radius: 50%;
      background: rgb(8 21 18 / 55%);
      color: var(--texto-suave);
      font-size: 1.2rem;
      line-height: 1;
      cursor: pointer;
    }
    .cerrar:hover {
      border-color: var(--border-active);
      color: var(--texto);
    }
    .detalle {
      display: grid;
      gap: 8px;
      margin: 0;
    }
    .detalle div {
      display: flex;
      justify-content: space-between;
      gap: 16px;
      padding-bottom: 8px;
      border-bottom: 1px solid rgb(36 59 51 / 65%);
    }
    .detalle dt {
      color: var(--texto-suave);
      font-size: 0.85rem;
    }
    .detalle dd {
      margin: 0;
      font-weight: 600;
      text-align: right;
    }
    .detalle .total {
      padding-top: 4px;
      border-bottom: none;
    }
    .detalle .total dt,
    .detalle .total dd {
      color: var(--texto);
      font-size: 1rem;
      font-weight: 800;
    }
    .reparto {
      margin-top: 14px;
      padding: 12px 14px;
      border: 1px solid var(--border-default);
      border-radius: 12px;
      background: rgb(8 21 18 / 32%);
    }
    .reparto p {
      margin: 4px 0 0;
      font-size: 0.85rem;
    }
    .aviso-mercado {
      margin-top: 14px;
      font-size: 0.82rem;
    }
    .confirmacion {
      display: flex;
      align-items: flex-start;
      gap: 10px;
      margin-top: 16px;
      font-size: 0.88rem;
      cursor: pointer;
    }
    .confirmacion input {
      margin-top: 3px;
      accent-color: var(--primario);
    }
    .nota {
      margin: 14px 0 18px;
      font-size: 0.8rem;
      line-height: 1.5;
    }
    .acciones-modal {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
    }
    .boton:disabled {
      opacity: 0.45;
      cursor: not-allowed;
      transform: none;
      box-shadow: none;
    }
    @media (max-width: 520px) {
      .modal {
        padding: 18px;
      }
      .acciones-modal {
        flex-direction: column-reverse;
      }
      .acciones-modal .boton {
        width: 100%;
      }
    }
  `,
})
export class ConfirmarOrden {
  readonly activo = input.required<string>();
  readonly empresa = input.required<string>();
  readonly sentido = input.required<Sentido>();
  readonly tipoOrden = input.required<TipoOrden>();
  readonly cantidad = input.required<number>();
  readonly precio = input.required<number>();
  readonly mercado = input('NASDAQ');

  readonly cerrar = output<void>();
  readonly confirmar = output<void>();

  protected readonly confirmado = signal(false);
  protected readonly operacion = computed(
    () =>
      `${this.sentido() === 'compra' ? 'Compra' : 'Venta'} - ${
        this.tipoOrden() === 'market' ? 'Market' : 'Limit'
      }`,
  );
  protected readonly subtotal = computed(() => this.cantidad() * this.precio());
  protected readonly comision = computed(() => this.subtotal() * 0.02);
  protected readonly total = computed(() => this.subtotal() + this.comision());
  protected readonly comisionUd = computed(() => this.comision() * 0.6);
  protected readonly comisionComisionista = computed(() => this.comision() * 0.4);
}
