import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, input, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { Observable } from 'rxjs';
import { AvatarUsuarioComponent } from '../../compartido/avatar-usuario';
import { ChatAsesoria } from '../../compartido/chat-asesoria';
import { Revelar } from '../../compartido/efectos';
import { Fecha } from '../../compartido/formato';
import { FORMULARIO } from '../../compartido/formulario';
import {
  BitacoraAsesoria,
  ListaPlanes,
  TablaOrdenesAsesoria,
} from '../../compartido/listas-asesoria';
import { TarjetaComisionista } from '../../compartido/tarjeta-comisionista';
import {
  AsesoriaApi,
  Asociacion,
  Comisionista,
  EntradaBitacora,
  OrdenFirmada,
  Plan,
  SolicitudRevision,
  errorAsesoria,
} from '../../core/asesoria';
import { Sesion } from '../../core/sesion';

type Pestana = 'planes' | 'revisiones' | 'ordenes' | 'chat' | 'bitacora';

/** "1000", "1.000,50" o "1000.5" → "1000.50"; null si no es un monto válido. */
export function leerMonto(texto: string): string | null {
  const limpio = texto.trim().replace(/\s/g, '');
  const normal = /,\d{1,2}$/.test(limpio)
    ? limpio.replace(/\./g, '').replace(',', '.')
    : limpio.replace(/,/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(normal)) {
    return null;
  }
  const valor = Number(normal);
  return valor >= 0 && valor <= 1_000_000 ? valor.toFixed(2) : null;
}

/**
 * UI-INV-26 y UI-INV-27 · Mi comisionista (escenario 6, AUD-213): el inversionista elige
 * un comisionista viendo su perfil completo y le autoriza un monto de libre manejo. Ya
 * asociado, ve cuánto ha usado, aprueba o rechaza los planes que exceden el monto, sigue
 * las órdenes firmadas, conversa por chat y revisa la bitácora de la relación.
 */
@Component({
  selector: 'aud-mi-comisionista',
  imports: [
    AvatarUsuarioComponent,
    BitacoraAsesoria,
    ChatAsesoria,
    Fecha,
    ListaPlanes,
    Revelar,
    TablaOrdenesAsesoria,
    TarjetaComisionista,
    TranslocoPipe,
    ...FORMULARIO,
  ],
  template: `
    <div class="encabezado" audRevelar>
      <h1>{{ 'asesoria.miComisionista' | transloco }}</h1>
      <p class="texto-suave">
        {{ (asociacion() ? 'asesoria.subtituloAsociado' : 'asesoria.subtituloElegir') | transloco }}
      </p>
    </div>

    @if (aviso(); as a) {
      <div class="aviso aviso--exito" role="status">{{ a }}</div>
    }
    @if (error(); as e) {
      <div class="aviso aviso--error" role="alert">{{ e }}</div>
    }

    @if (cargando()) {
      <p class="texto-suave">{{ 'asesoria.cargando' | transloco }}</p>
    } @else if (asociacion(); as a) {
      <section class="resumen" audRevelar>
        @if (a.comisionista; as c) {
          <aud-tarjeta-comisionista [comisionista]="c" [compacta]="true" />
        }
        <div class="tarjeta monto">
          <h2>{{ 'asesoria.libreManejo' | transloco }}</h2>
          <div class="cifras">
            <div>
              <span class="texto-suave">{{ 'asesoria.autorizado' | transloco }}</span>
              <strong>USD {{ a.montoAutorizado }}</strong>
            </div>
            <div>
              <span class="texto-suave">{{ 'asesoria.usado' | transloco }}</span>
              <strong>USD {{ a.montoUsado }}</strong>
            </div>
            <div>
              <span class="texto-suave">{{ 'asesoria.disponible' | transloco }}</span>
              <strong class="positivo">USD {{ a.montoDisponible }}</strong>
            </div>
          </div>
          <div
            class="barra"
            role="progressbar"
            aria-valuemin="0"
            aria-valuemax="100"
            [attr.aria-valuenow]="porcentajeUsado()"
            [attr.aria-label]="'asesoria.usado' | transloco"
          >
            <span [style.width.%]="porcentajeUsado()"></span>
          </div>
          <p class="texto-suave nota">{{ 'asesoria.explicacionMonto' | transloco }}</p>
          <div class="acciones">
            <button class="boton" type="button" (click)="abrirMonto(a)">
              {{ 'asesoria.cambiarMonto' | transloco }}
            </button>
            <button class="boton boton--texto" type="button" (click)="terminarAbierto.set(true)">
              {{ 'asesoria.terminar' | transloco }}
            </button>
          </div>
        </div>
      </section>

      <div class="pestanas" role="tablist">
        @for (p of pestanas; track p) {
          <button
            type="button"
            role="tab"
            class="boton boton--texto"
            [class.activa]="pestana() === p"
            [attr.aria-selected]="pestana() === p"
            (click)="elegirPestana(p)"
          >
            {{ 'asesoria.pestanas.' + p | transloco }}
            @if (p === 'planes' && pendientes() > 0) {
              <span class="contador">{{ pendientes() }}</span>
            }
            @if (p === 'chat' && (a.mensajesNoLeidos ?? 0) > 0) {
              <span class="contador">{{ a.mensajesNoLeidos }}</span>
            }
          </button>
        }
      </div>

      @switch (pestana()) {
        @case ('planes') {
          <aud-lista-planes
            [planes]="planes()"
            modo="inversionista"
            (aprobar)="aprobar($event)"
            (rechazar)="planARechazar.set($event)"
          />
        }
        @case ('revisiones') {
          <p class="texto-suave">{{ 'revisionCliente.ayuda' | transloco }}</p>
          @if (revisiones().length === 0) {
            <p class="texto-suave">{{ 'revisionCliente.vacio' | transloco }}</p>
          }
          <ul class="revisiones">
            @for (s of revisiones(); track s.id) {
              <li class="tarjeta" [attr.data-solicitud]="s.id">
                <div>
                  <strong>
                    {{
                      (s.lado === 'COMPRA' ? 'revisionAsesor.compra' : 'revisionAsesor.venta')
                        | transloco
                    }}
                    {{ s.cantidad }} {{ s.ticker }}
                  </strong>
                  · {{ s.tipo }} · USD {{ s.totalEstimado }}
                  <div class="texto-suave">
                    {{ s.creadaEn | fecha: 'short' }}
                    @if (s.motivoRechazo) {
                      · {{ s.motivoRechazo }}
                    }
                  </div>
                </div>
                <span class="pastilla">{{ 'revisionAsesor.estados.' + s.estado | transloco }}</span>
                @if (s.estado === 'PENDIENTE') {
                  <button
                    class="boton boton--texto"
                    type="button"
                    [disabled]="guardando()"
                    (click)="cancelarRevision(s)"
                  >
                    {{ 'revisionCliente.cancelar' | transloco }}
                  </button>
                }
              </li>
            }
          </ul>
        }
        @case ('ordenes') {
          <aud-tabla-ordenes-asesoria [ordenes]="ordenes()" />
        }
        @case ('chat') {
          <aud-chat-asesoria [yo]="miId()" [otro]="a.comisionista?.avatar" />
        }
        @case ('bitacora') {
          <aud-bitacora-asesoria [entradas]="bitacora()" />
        }
      }
    } @else {
      <div class="catalogo" audRevelar>
        @for (c of comisionistas(); track c.id) {
          <aud-tarjeta-comisionista
            [comisionista]="c"
            (verPerfil)="perfil.set($event)"
            (elegir)="abrirEleccion($event)"
          />
        } @empty {
          <p class="texto-suave">{{ 'asesoria.sinComisionistas' | transloco }}</p>
        }
      </div>
    }

    <!-- Perfil completo -->
    <aud-modal
      [abierto]="!!perfil()"
      (abiertoChange)="!$event && perfil.set(null)"
      [titulo]="nombre(perfil())"
      [descripcion]="perfil()?.perfil?.titular || null"
      ancho
    >
      @if (perfil(); as c) {
        <div class="perfil-completo">
          <aud-avatar [usuarioId]="c.id" [avatar]="c.avatar" [nombre]="nombre(c)" [tamano]="72" />
          <dl>
            <dt>{{ 'asesoria.certificacion' | transloco }}</dt>
            <dd>
              {{ c.certificacion?.entidad }} · {{ c.certificacion?.numero }} ·
              {{ 'asesoria.vigenteHasta' | transloco }} {{ c.certificacion?.vigenteHasta }}
            </dd>
            <dt>{{ 'asesoria.estilo' | transloco }}</dt>
            <dd>{{ 'asesoria.estilos.' + c.perfil.estilo | transloco }}</dd>
            <dt>{{ 'asesoria.experiencia' | transloco }}</dt>
            <dd>{{ 'asesoria.anios' | transloco: { n: c.perfil.experienciaAnios } }}</dd>
            <dt>{{ 'asesoria.especialidades' | transloco }}</dt>
            <dd>{{ c.perfil.especialidades.join(', ') || '—' }}</dd>
            <dt>{{ 'asesoria.mercados' | transloco }}</dt>
            <dd>{{ c.perfil.mercados.join(', ') || '—' }}</dd>
            <dt>{{ 'asesoria.idiomas' | transloco }}</dt>
            <dd>{{ c.perfil.idiomas.join(', ') || '—' }}</dd>
            @if (c.desde) {
              <dt>{{ 'asesoria.enLaPlataforma' | transloco }}</dt>
              <dd>{{ c.desde | fecha: 'mediumDate' }}</dd>
            }
          </dl>
        </div>
        @if (c.perfil.biografia) {
          <p class="biografia">{{ c.perfil.biografia }}</p>
        }
        @if (c.estadisticas; as e) {
          <p class="texto-suave">
            {{
              'asesoria.estadisticasTexto'
                | transloco
                  : {
                      clientes: e.clientesVigentes,
                      ordenes: e.ordenesFirmadas,
                      aprobados: e.planesAprobados,
                      respondidos: e.planesRespondidos,
                    }
            }}
          </p>
        }
      }
      <div pie>
        <button class="boton boton--texto" type="button" (click)="perfil.set(null)">
          {{ 'asesoria.cerrar' | transloco }}
        </button>
        @if (perfil(); as c) {
          <button
            class="boton boton--primario"
            type="button"
            [disabled]="!c.perfil.aceptaClientes || !!asociacion()"
            (click)="abrirEleccion(c)"
          >
            {{ 'asesoria.elegir' | transloco }}
          </button>
        }
      </div>
    </aud-modal>

    <!-- Elegir con monto de libre manejo -->
    <aud-modal
      [abierto]="!!elegido()"
      (abiertoChange)="!$event && elegido.set(null)"
      [titulo]="'asesoria.elegirA' | transloco: { nombre: nombre(elegido()) }"
    >
      <form
        novalidate
        id="form-elegir"
        class="formulario-modal"
        (submit)="$event.preventDefault(); confirmarEleccion()"
      >
        <p>{{ 'asesoria.reglasMandato' | transloco }}</p>
        <aud-campo
          para="monto-libre"
          [etiqueta]="'asesoria.montoLibre' | transloco"
          [ayuda]="'asesoria.montoLibreAyuda' | transloco"
          [error]="intento() && !montoValido() ? ('asesoria.errMonto' | transloco) : null"
          [requerido]="true"
        >
          <aud-texto
            id="monto-libre"
            prefijo="USD"
            modoTeclado="decimal"
            [(valor)]="monto"
            [invalido]="intento() && !montoValido()"
          />
        </aud-campo>
        <aud-casilla id="acepta-terminos" [(marcado)]="acepta">
          {{ 'asesoria.aceptoTerminos' | transloco }}
        </aud-casilla>
        @if (intento() && !acepta()) {
          <p class="error-campo" role="alert">{{ 'asesoria.errTerminos' | transloco }}</p>
        }
      </form>
      <div pie>
        <button class="boton boton--texto" type="button" (click)="elegido.set(null)">
          {{ 'asesoria.cancelar' | transloco }}
        </button>
        <button
          class="boton boton--primario"
          type="submit"
          form="form-elegir"
          [disabled]="guardando()"
        >
          {{ 'asesoria.confirmarEleccion' | transloco }}
        </button>
      </div>
    </aud-modal>

    <!-- Cambiar el monto -->
    <aud-modal [(abierto)]="montoAbierto" [titulo]="'asesoria.cambiarMonto' | transloco">
      <form
        novalidate
        id="form-monto"
        class="formulario-modal"
        (submit)="$event.preventDefault(); guardarMonto()"
      >
        <aud-campo
          para="monto-nuevo"
          [etiqueta]="'asesoria.montoLibre' | transloco"
          [ayuda]="'asesoria.montoCambioAyuda' | transloco"
          [error]="intento() && !montoValido() ? ('asesoria.errMonto' | transloco) : null"
        >
          <aud-texto
            id="monto-nuevo"
            prefijo="USD"
            modoTeclado="decimal"
            [(valor)]="monto"
            [invalido]="intento() && !montoValido()"
          />
        </aud-campo>
      </form>
      <div pie>
        <button class="boton boton--texto" type="button" (click)="montoAbierto.set(false)">
          {{ 'asesoria.cancelar' | transloco }}
        </button>
        <button
          class="boton boton--primario"
          type="submit"
          form="form-monto"
          [disabled]="guardando()"
        >
          {{ 'asesoria.guardar' | transloco }}
        </button>
      </div>
    </aud-modal>

    <!-- Terminar -->
    <aud-modal
      [(abierto)]="terminarAbierto"
      [titulo]="'asesoria.terminar' | transloco"
      [descripcion]="'asesoria.terminarAyuda' | transloco"
    >
      <aud-campo
        para="motivo-fin"
        [etiqueta]="'asesoria.motivo' | transloco"
        [ayuda]="'asesoria.opcional' | transloco"
      >
        <aud-area-texto id="motivo-fin" [(valor)]="motivo" [maximo]="300" />
      </aud-campo>
      <div pie>
        <button class="boton boton--texto" type="button" (click)="terminarAbierto.set(false)">
          {{ 'asesoria.cancelar' | transloco }}
        </button>
        <button
          class="boton boton--vender"
          type="button"
          [disabled]="guardando()"
          (click)="terminar()"
        >
          {{ 'asesoria.terminar' | transloco }}
        </button>
      </div>
    </aud-modal>

    <!-- Rechazar un plan -->
    <aud-modal
      [abierto]="!!planARechazar()"
      (abiertoChange)="!$event && planARechazar.set(null)"
      [titulo]="'asesoria.rechazarPlan' | transloco"
      [descripcion]="planARechazar()?.titulo ?? null"
    >
      <aud-campo
        para="motivo-rechazo"
        [etiqueta]="'asesoria.motivo' | transloco"
        [ayuda]="'asesoria.motivoRechazoAyuda' | transloco"
      >
        <aud-area-texto id="motivo-rechazo" [(valor)]="motivo" [maximo]="300" />
      </aud-campo>
      <div pie>
        <button class="boton boton--texto" type="button" (click)="planARechazar.set(null)">
          {{ 'asesoria.cancelar' | transloco }}
        </button>
        <button
          class="boton boton--vender"
          type="button"
          [disabled]="guardando()"
          (click)="rechazar()"
        >
          {{ 'asesoria.rechazar' | transloco }}
        </button>
      </div>
    </aud-modal>
  `,
  styles: `
    .encabezado {
      margin-bottom: 16px;
    }
    .encabezado h1 {
      margin: 0;
    }
    .encabezado p {
      margin: 4px 0 0;
    }
    .aviso {
      margin-bottom: 12px;
    }
    .catalogo {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(290px, 1fr));
      gap: 16px;
    }
    .resumen {
      display: grid;
      grid-template-columns: minmax(260px, 1fr) minmax(300px, 1.4fr);
      gap: 16px;
      margin-bottom: 16px;
    }
    @media (max-width: 760px) {
      .resumen {
        grid-template-columns: 1fr;
      }
    }
    .monto {
      display: grid;
      gap: 12px;
    }
    .monto h2 {
      margin: 0;
      font-size: 1rem;
    }
    .cifras {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 8px;
    }
    .cifras div {
      display: grid;
      gap: 2px;
    }
    .cifras span {
      font-size: 0.75rem;
    }
    .barra {
      height: 8px;
      border-radius: 999px;
      background: var(--superficie-suave);
      overflow: hidden;
    }
    .barra span {
      display: block;
      height: 100%;
      background: linear-gradient(90deg, var(--primario), var(--aviso));
    }
    .nota {
      margin: 0;
      font-size: 0.85rem;
    }
    .acciones {
      display: flex;
      gap: 8px;
      justify-content: flex-end;
    }
    .revisiones {
      display: grid;
      gap: 10px;
      margin: 12px 0 0;
      padding: 0;
      list-style: none;
    }
    .revisiones li {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
    }
    .pestanas {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
      margin-bottom: 12px;
      border-bottom: 1px solid var(--borde);
    }
    .pestanas .activa {
      color: var(--primario);
      box-shadow: inset 0 -2px 0 var(--primario);
    }
    .contador {
      min-width: 18px;
      padding: 0 6px;
      border-radius: 999px;
      background: var(--primario);
      color: var(--primario-texto);
      font-size: 0.72rem;
    }
    .perfil-completo {
      display: flex;
      gap: 16px;
      align-items: flex-start;
    }
    dl {
      display: grid;
      grid-template-columns: max-content 1fr;
      gap: 6px 12px;
      margin: 0;
    }
    dt {
      color: var(--texto-suave);
    }
    dd {
      margin: 0;
    }
    .biografia {
      white-space: pre-wrap;
    }
    .formulario-modal {
      display: grid;
      gap: 14px;
    }
    .error-campo {
      margin: 0;
      color: var(--negativo);
      font-size: 0.8125rem;
      font-weight: 600;
    }
  `,
})
export class MiComisionista {
  /** `?inicio=` (p. ej. desde /app/comisionista/propuestas). */
  readonly inicio = input<Pestana | undefined>(undefined);

  private readonly api = inject(AsesoriaApi);
  private readonly sesion = inject(Sesion);
  protected readonly miId = computed(() => this.sesion.usuario()?.id);

  protected readonly pestanas: readonly Pestana[] = [
    'planes',
    'revisiones',
    'ordenes',
    'chat',
    'bitacora',
  ];
  protected readonly cargando = signal(true);
  /** Órdenes enviadas a revisión del comisionista (HU-62); se piden al abrir la pestaña. */
  protected readonly revisiones = signal<SolicitudRevision[]>([]);
  protected readonly asociacion = signal<Asociacion | null>(null);
  protected readonly comisionistas = signal<Comisionista[]>([]);
  protected readonly planes = signal<Plan[]>([]);
  protected readonly ordenes = signal<OrdenFirmada[]>([]);
  protected readonly bitacora = signal<EntradaBitacora[]>([]);
  protected readonly pestana = signal<Pestana>('planes');

  protected readonly perfil = signal<Comisionista | null>(null);
  protected readonly elegido = signal<Comisionista | null>(null);
  protected readonly montoAbierto = signal(false);
  protected readonly terminarAbierto = signal(false);
  protected readonly planARechazar = signal<Plan | null>(null);
  protected readonly monto = signal('');
  protected readonly acepta = signal(false);
  protected readonly motivo = signal('');
  protected readonly intento = signal(false);
  protected readonly guardando = signal(false);
  protected readonly aviso = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);

  protected readonly montoValido = computed(() => leerMonto(this.monto()) !== null);
  protected readonly pendientes = computed(
    () => this.planes().filter((p) => p.estado === 'PENDIENTE').length,
  );
  protected readonly porcentajeUsado = computed(() => {
    const a = this.asociacion();
    const total = Number(a?.montoAutorizado ?? 0);
    return total > 0 ? Math.min(100, Math.round((Number(a?.montoUsado ?? 0) / total) * 100)) : 0;
  });

  constructor() {
    this.cargar();
  }

  protected nombre(c: Comisionista | null | undefined): string {
    return c ? [c.nombre, c.apellido].filter(Boolean).join(' ') : '';
  }

  private cargar(): void {
    this.cargando.set(true);
    this.api.miAsociacion().subscribe({
      next: (a) => {
        this.asociacion.set(a);
        this.cargando.set(false);
        const inicial = this.inicio();
        if (inicial) {
          this.pestana.set(inicial);
        }
        this.cargarDetalle();
        if (this.pestana() === 'revisiones') {
          this.cargarRevisiones();
        }
      },
      error: (e: unknown) => {
        this.asociacion.set(null);
        if (e instanceof HttpErrorResponse && e.status !== 404) {
          this.error.set(errorAsesoria(e).mensaje);
        }
        this.api.comisionistas().subscribe({
          next: (r) => {
            this.comisionistas.set(r.comisionistas);
            this.cargando.set(false);
          },
          error: (e2: unknown) => {
            this.cargando.set(false);
            this.error.set(errorAsesoria(e2).mensaje);
          },
        });
      },
    });
  }

  private cargarDetalle(): void {
    this.api.planes().subscribe({ next: (r) => this.planes.set(r.planes), error: () => undefined });
    this.api
      .ordenes()
      .subscribe({ next: (r) => this.ordenes.set(r.ordenes), error: () => undefined });
    this.api
      .bitacora()
      .subscribe({ next: (r) => this.bitacora.set(r.bitacora), error: () => undefined });
  }

  protected elegirPestana(p: Pestana): void {
    this.pestana.set(p);
    if (p === 'revisiones') {
      this.cargarRevisiones();
    }
  }

  private cargarRevisiones(): void {
    this.api.solicitudes().subscribe({
      next: (r) => this.revisiones.set(r.solicitudes),
      error: (e: unknown) => this.error.set(errorAsesoria(e).mensaje),
    });
  }

  protected cancelarRevision(s: SolicitudRevision): void {
    this.ejecutar(this.api.cancelarSolicitud(s.id), () => this.cargarRevisiones());
  }

  protected abrirEleccion(c: Comisionista): void {
    this.perfil.set(null);
    this.intento.set(false);
    this.monto.set('');
    this.acepta.set(false);
    this.elegido.set(c);
  }

  protected confirmarEleccion(): void {
    const c = this.elegido();
    const monto = leerMonto(this.monto());
    this.intento.set(true);
    if (!c || monto === null || !this.acepta()) {
      return;
    }
    this.ejecutar(this.api.elegir(c.id, monto), () => {
      this.elegido.set(null);
      this.aviso.set(`✓ ${this.nombre(c)}`);
    });
  }

  protected abrirMonto(a: Asociacion): void {
    this.intento.set(false);
    this.monto.set(a.montoAutorizado);
    this.montoAbierto.set(true);
  }

  protected guardarMonto(): void {
    const monto = leerMonto(this.monto());
    this.intento.set(true);
    if (monto === null) {
      return;
    }
    this.ejecutar(this.api.cambiarMonto(monto), () => this.montoAbierto.set(false));
  }

  protected terminar(): void {
    this.ejecutar(this.api.terminar(this.motivo().trim()), () => {
      this.terminarAbierto.set(false);
      this.motivo.set('');
    });
  }

  protected aprobar(p: Plan): void {
    this.ejecutar(this.api.aprobar(p.id), () => this.pestana.set('ordenes'));
  }

  protected rechazar(): void {
    const p = this.planARechazar();
    if (!p) {
      return;
    }
    this.ejecutar(this.api.rechazar(p.id, this.motivo().trim()), () => {
      this.planARechazar.set(null);
      this.motivo.set('');
    });
  }

  private ejecutar(peticion: Observable<unknown>, alTerminar: () => void): void {
    this.guardando.set(true);
    this.error.set(null);
    peticion.subscribe({
      next: () => {
        this.guardando.set(false);
        alTerminar();
        this.cargar();
      },
      error: (e: unknown) => {
        this.guardando.set(false);
        this.error.set(errorAsesoria(e).mensaje);
      },
    });
  }
}
