import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { Revelar } from '../../compartido/efectos';
import { OpcionesPipe, Selector } from '../../compartido/formulario';
import { Fecha } from '../../compartido/formato';
import { AccionNueva, CasoFraude, CasosFraudeApi, EstadoCaso } from '../../core/casos-fraude';
import { TONO_CASO } from './casos-fraude';

type ErrorCaso = 'sinPermiso' | 'noExiste' | 'general';

/** Mensaje (clave i18n) para un error al registrar una acción. */
function errorAccion(e: unknown): string {
  if (e instanceof HttpErrorResponse) {
    if (e.status === 403) return 'casosFraude.error.soloConsulta';
    if (e.status === 409) return 'casosFraude.error.conflicto';
    if (e.status === 400) return 'casosFraude.error.datos';
  }
  return 'casosFraude.error.general';
}

/**
 * UI-OFC-08 · Detalle de un caso de fraude (S7-08, AUD-312): resumen, la cédula del
 * usuario (único dato personal, S7-06), sus anomalías, la restricción y el historial
 * completo de quién hizo qué. El oficial y el administrador anotan y deciden (confirmar
 * lo marca como fraudulento y lo restringe sin vencimiento); la junta solo consulta.
 */
@Component({
  selector: 'aud-caso-fraude',
  imports: [Fecha, FormsModule, OpcionesPipe, Revelar, RouterLink, Selector, TranslocoPipe],
  template: `
    <a class="volver" [routerLink]="['/', zona, 'casos-fraude']">
      ← {{ 'casosFraude.volver' | transloco }}
    </a>
    @if (error(); as e) {
      <div class="aviso aviso--error" role="alert">{{ 'casosFraude.error.' + e | transloco }}</div>
    } @else if (caso(); as c) {
      <div class="encabezado" audRevelar>
        <span class="etiqueta">UI-OFC-08</span>
        <h1>{{ 'casosFraude.caso' | transloco: { n: c.numero } }}</h1>
        <div class="pastillas">
          <span class="pastilla" [class]="'pastilla pastilla--' + tono(c.estado)">
            {{ 'casosFraude.estado.' + c.estado | transloco }}
          </span>
          @if (c.fraudulento) {
            <span class="pastilla pastilla--negativo">
              {{ 'casosFraude.fraudulento' | transloco }}
            </span>
          }
          <span class="pastilla pastilla--neutro">
            {{ 'casosFraude.origen.' + c.origen | transloco }}
          </span>
        </div>
      </div>

      <section class="tarjeta" audRevelar>
        <p>{{ c.resumen }}</p>
        <dl>
          <dt>{{ 'casosFraude.cedula' | transloco }}</dt>
          <dd>{{ c.numeroDocumento ?? ('casosFraude.sinCedula' | transloco) }}</dd>
          <dt>{{ 'casosFraude.nombre' | transloco }}</dt>
          <dd>{{ c.nombre || ('casosFraude.sinNombre' | transloco) }}</dd>
          <dt>{{ 'casosFraude.usuario' | transloco }}</dt>
          <dd class="hash">{{ c.usuarioId }}</dd>
          <dt>{{ 'casosFraude.abierto' | transloco }}</dt>
          <dd>{{ c.abiertoEn | fecha: 'medium' }}</dd>
          @if (c.cerradoEn) {
            <dt>{{ 'casosFraude.cerrado' | transloco }}</dt>
            <dd>{{ c.cerradoEn | fecha: 'medium' }}</dd>
          }
        </dl>
        @if (c.restriccion; as r) {
          <p class="aviso" [class.aviso--error]="r.vigente" [class.aviso--info]="!r.vigente">
            @if (!r.vigente) {
              {{ 'casosFraude.restriccionLevantada' | transloco }}
            } @else if (r.origen === 'FRAUDE') {
              {{ 'casosFraude.restriccionFraude' | transloco }}
            } @else {
              {{ 'casosFraude.restriccionTemporal' | transloco: { horas: r.horas ?? '—' } }}
            }
          </p>
        }
        @if (zona === 'cumplimiento') {
          <a [routerLink]="['/cumplimiento/usuarios', c.usuarioId]">
            {{ 'ficha.verFicha' | transloco }}
          </a>
          ·
          <a [routerLink]="['/cumplimiento/busqueda']" [queryParams]="{ usuario: c.usuarioId }">
            {{ 'anomalias.verEventos' | transloco }}
          </a>
        }
      </section>

      @if (c.puedeGestionar) {
        <section class="tarjeta acciones" audRevelar>
          <h2>{{ 'casosFraude.decidir' | transloco }}</h2>
          <form (ngSubmit)="enviar()">
            <label>
              <span>{{ 'casosFraude.accion' | transloco }}</span>
              <aud-selector
                name="destino"
                [opciones]="opcionesAccion(c) | opciones: 'casosFraude.opcion.'"
                [valor]="destino"
                (valorChange)="destino = $event ?? 'NOTA'"
              />
            </label>
            @if (destino === 'CONFIRMADO') {
              <p class="aviso aviso--error">{{ 'casosFraude.advertenciaConfirmar' | transloco }}</p>
            }
            <label>
              <span>{{ 'casosFraude.nota' | transloco }}</span>
              <textarea name="nota" rows="3" maxlength="2000" [(ngModel)]="nota"></textarea>
            </label>
            @if (errorEnvio(); as er) {
              <p class="aviso aviso--error" role="alert">{{ er | transloco }}</p>
            }
            <button class="boton boton--primario" type="submit" [disabled]="enviando()">
              {{ 'casosFraude.registrar' | transloco }}
            </button>
          </form>
        </section>
      }

      <section class="tarjeta" audRevelar>
        <h2>{{ 'casosFraude.anomalias' | transloco: { n: c.anomalias?.length ?? 0 } }}</h2>
        <ul class="lista">
          @for (a of c.anomalias ?? []; track a.id) {
            <li>
              <strong>{{ a.nombreRegla }}</strong>
              <span class="texto-suave">
                · {{ a.detectadaEn | fecha: 'medium' }} ·
                {{ 'anomalias.estado.' + a.estado | transloco }}
              </span>
              <p>{{ a.explicacion }}</p>
            </li>
          } @empty {
            <li class="texto-suave">{{ 'casosFraude.sinAnomalias' | transloco }}</li>
          }
        </ul>
      </section>

      <section class="tarjeta" audRevelar>
        <h2>{{ 'casosFraude.historial' | transloco }}</h2>
        <ol class="historial">
          @for (h of c.historial ?? []; track h.id) {
            <li>
              <time [attr.datetime]="h.creadaEn">{{ h.creadaEn | fecha: 'medium' }}</time>
              <strong>{{ 'casosFraude.tipoAccion.' + h.tipo | transloco }}</strong>
              @if (h.estadoNuevo && h.tipo === 'CAMBIO_ESTADO') {
                <span>
                  {{ 'casosFraude.estado.' + h.estadoAnterior | transloco }} →
                  {{ 'casosFraude.estado.' + h.estadoNuevo | transloco }}
                </span>
              }
              <span class="texto-suave">
                ·
                @if (h.sistema) {
                  {{ 'casosFraude.sistema' | transloco }}
                } @else {
                  <span class="hash" [title]="h.actorId">{{ corto(h.actorId ?? '') }}</span>
                  @if (h.actorRoles.length) {
                    ({{ h.actorRoles.join(', ') }})
                  }
                }
              </span>
              @if (h.detalle) {
                <p>{{ h.detalle }}</p>
              }
            </li>
          }
        </ol>
      </section>
    } @else {
      <p class="texto-suave" role="status">{{ 'casosFraude.cargando' | transloco }}</p>
    }
  `,
  styles: `
    .volver {
      display: inline-block;
      margin-bottom: 12px;
    }
    .encabezado {
      margin-bottom: 12px;
    }
    .encabezado h1 {
      margin: 4px 0 8px;
    }
    .pastillas {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    section {
      margin-bottom: 14px;
    }
    h2 {
      margin-top: 0;
      font-size: 1.05rem;
    }
    dl {
      display: grid;
      grid-template-columns: max-content 1fr;
      gap: 4px 12px;
      margin: 8px 0;
    }
    dt {
      color: var(--texto-suave);
    }
    dd {
      margin: 0;
      overflow-wrap: anywhere;
    }
    .hash {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 0.85rem;
    }
    form {
      display: grid;
      gap: 10px;
      max-width: 560px;
    }
    label {
      display: flex;
      flex-direction: column;
      gap: 4px;
      font-size: 0.85rem;
    }
    .lista,
    .historial {
      padding-left: 18px;
      display: grid;
      gap: 10px;
      margin: 0;
    }
    .lista p,
    .historial p {
      margin: 4px 0 0;
    }
    .historial li {
      overflow-wrap: anywhere;
    }
  `,
})
export class CasoFraudePagina {
  private readonly api = inject(CasosFraudeApi);
  private readonly ruta = inject(ActivatedRoute);
  protected readonly zona: string =
    (this.ruta.snapshot.data['zona'] as string | undefined) ?? 'cumplimiento';

  protected readonly caso = signal<CasoFraude | null>(null);
  protected readonly error = signal<ErrorCaso | null>(null);
  protected readonly enviando = signal(false);
  protected readonly errorEnvio = signal<string | null>(null);
  protected destino = 'NOTA';
  protected nota = '';

  constructor() {
    const id = this.ruta.snapshot.paramMap.get('id') ?? '';
    this.api.obtener(id).subscribe({
      next: (c) => this.mostrar(c),
      error: (e: unknown) =>
        this.error.set(
          e instanceof HttpErrorResponse && e.status === 404
            ? 'noExiste'
            : e instanceof HttpErrorResponse && e.status === 403
              ? 'sinPermiso'
              : 'general',
        ),
    });
  }

  private mostrar(c: CasoFraude): void {
    this.caso.set(c);
    this.destino = 'NOTA';
    this.nota = '';
  }

  /** Anotar siempre; además, los estados a los que el caso puede pasar. */
  protected opcionesAccion(c: CasoFraude): string[] {
    return ['NOTA', ...c.transiciones];
  }

  protected enviar(): void {
    const c = this.caso();
    if (!c) return;
    const accion: AccionNueva =
      this.destino === 'NOTA'
        ? { tipo: 'NOTA', nota: this.nota }
        : { tipo: 'CAMBIO_ESTADO', estado: this.destino as EstadoCaso, nota: this.nota };
    this.enviando.set(true);
    this.errorEnvio.set(null);
    this.api.actuar(c.id, accion).subscribe({
      next: (actualizado) => {
        this.enviando.set(false);
        this.mostrar(actualizado);
      },
      error: (e: unknown) => {
        this.enviando.set(false);
        this.errorEnvio.set(errorAccion(e));
      },
    });
  }

  protected tono(estado: EstadoCaso): string {
    return TONO_CASO[estado];
  }

  protected corto(valor: string): string {
    return valor.length > 12 ? `${valor.slice(0, 8)}…` : valor;
  }
}
