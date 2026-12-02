import { Component, computed, inject, signal } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { toSignal } from '@angular/core/rxjs-interop';
import { Revelar } from '../../compartido/efectos';
import { Fecha } from '../../compartido/formato';
import { FORMULARIO, OpcionSelector } from '../../compartido/formulario';
import { PestanasPerfil } from '../../compartido/pestanas-perfil';
import { Dinero } from '../../compartido/dinero';
import {
  AsesoriaApi,
  DatosPerfilInversion,
  Horizonte,
  NivelFactor,
  PerfilInversion,
  errorAsesoria,
} from '../../core/asesoria';
import {
  DEPENDIENTES_MAXIMO,
  PESO_DEPENDIENTES,
  PESO_INGRESOS,
  dependientesValidos,
  evaluarRiesgo,
  ingresoValido,
} from '../../core/perfil-riesgo';

export const HORIZONTES: Horizonte[] = ['CORTO', 'MEDIANO', 'LARGO'];
export const MAX_OBJETIVOS = 5;

/** Valida el formulario con las mismas reglas de ms12; devuelve los campos con error. */
export function erroresPerfil(p: {
  ingresoMensualUsd?: string;
  dependientes?: string;
  objetivos: string[];
  toleranciaPerdida: number | null;
  notas: string;
}): Record<string, string> {
  const errores: Record<string, string> = {};
  if (p.ingresoMensualUsd !== undefined && !ingresoValido(p.ingresoMensualUsd)) {
    errores['ingresoMensualUsd'] = 'perfilInversion.errIngreso';
  }
  if (p.dependientes !== undefined && !dependientesValidos(p.dependientes)) {
    errores['dependientes'] = 'perfilInversion.errDependientes';
  }
  const objetivos = p.objetivos.map((o) => o.trim()).filter((o) => o);
  if (objetivos.length === 0 || objetivos.length > MAX_OBJETIVOS) {
    errores['objetivos'] = 'perfilInversion.errObjetivos';
  } else if (objetivos.some((o) => o.length > 120)) {
    errores['objetivos'] = 'perfilInversion.errObjetivoLargo';
  }
  const t = p.toleranciaPerdida;
  if (t === null || !Number.isInteger(t) || t < 0 || t > 100) {
    errores['toleranciaPerdida'] = 'perfilInversion.errTolerancia';
  }
  if (p.notas.trim().length > 1000) {
    errores['notas'] = 'perfilInversion.errNotas';
  }
  return errores;
}

/**
 * UI-INV-24 · Perfil de inversión (HU-65, RF-53, CU-30): ingresos y dependientes
 * económicos (con los que ms12 calcula el nivel de riesgo: 60 % / 40 %), horizonte,
 * objetivos y pérdida tolerable. ms12 guarda cada cambio como una versión nueva (el
 * historial queda abajo) y avisa al comisionista vigente, que confirma los dependientes.
 */
@Component({
  selector: 'aud-perfil-inversion',
  imports: [Dinero, Fecha, PestanasPerfil, Revelar, TranslocoPipe, ...FORMULARIO],
  template: `
    <h1>{{ 'perfilInversion.titulo' | transloco }}</h1>
    <aud-pestanas-perfil />
    <p class="texto-suave">{{ 'perfilInversion.ayuda' | transloco }}</p>

    @if (aviso(); as a) {
      <div class="aviso aviso--exito" role="status">{{ a | transloco }}</div>
    }
    @if (error(); as e) {
      <div class="aviso aviso--error" role="alert">{{ e }}</div>
    }

    @if (cargado()) {
      <form
        class="tarjeta formulario"
        novalidate
        (submit)="$event.preventDefault(); guardar()"
        audRevelar
      >
        <div class="factores">
          <aud-campo
            para="ingreso"
            [etiqueta]="'perfilInversion.ingreso' | transloco"
            [ayuda]="'perfilInversion.ingresoAyuda' | transloco: { s: (salarioMinimo() | dinero) }"
            [error]="
              errores()['ingresoMensualUsd'] ? (errores()['ingresoMensualUsd'] | transloco) : ''
            "
            [requerido]="true"
          >
            <aud-texto
              id="ingreso"
              tipo="number"
              prefijo="USD"
              [min]="0"
              [paso]="0.01"
              [valor]="ingresoTexto()"
              (valorChange)="ingresoTexto.set($event)"
              [invalido]="!!errores()['ingresoMensualUsd']"
            />
          </aud-campo>
          <aud-campo
            para="dependientes"
            [etiqueta]="'perfilInversion.dependientes' | transloco"
            [ayuda]="'perfilInversion.dependientesAyuda' | transloco"
            [error]="errores()['dependientes'] ? (errores()['dependientes'] | transloco) : ''"
            [requerido]="true"
          >
            <aud-texto
              id="dependientes"
              tipo="number"
              [min]="0"
              [max]="maxDependientes"
              [paso]="1"
              [valor]="dependientesTexto()"
              (valorChange)="dependientesTexto.set($event)"
              [invalido]="!!errores()['dependientes']"
            />
          </aud-campo>
        </div>

        <section class="resultado" aria-live="polite" data-resultado>
          <h2>{{ 'perfilInversion.nivelRiesgo' | transloco }}</h2>
          @if (vistaPrevia(); as v) {
            <p class="nivel-calculado">
              <span class="pastilla" [class]="'pastilla pastilla--' + tono(v.nivel)">{{
                'perfilInversion.factores.' + v.nivel | transloco
              }}</span>
              <span class="texto-suave">{{
                'perfilInversion.puntaje' | transloco: { p: v.puntaje.toFixed(1) }
              }}</span>
            </p>
            <ul class="desglose">
              <li>
                {{ 'perfilInversion.factorIngresos' | transloco: { peso: pesoIngresos } }}:
                <strong>{{ 'perfilInversion.factores.' + v.ingresos | transloco }}</strong>
                <span class="texto-suave">
                  ({{
                    'perfilInversion.salarios' | transloco: { n: v.salariosMinimos.toFixed(2) }
                  }})
                </span>
              </li>
              <li>
                {{ 'perfilInversion.factorDependientes' | transloco: { peso: pesoDependientes } }}:
                <strong>{{ 'perfilInversion.factores.' + v.dependientes | transloco }}</strong>
              </li>
            </ul>
            <p class="texto-suave pequeno">{{ 'perfilInversion.calculoAyuda' | transloco }}</p>
          } @else {
            <p class="texto-suave">{{ 'perfilInversion.sinCalculo' | transloco }}</p>
          }
          @if (actual(); as a) {
            @if (a.dependientes !== null) {
              @if (a.dependientesConfirmados; as c) {
                <p class="confirmado">
                  ✓ {{ 'perfilInversion.confirmados' | transloco: { f: (c.en | fecha: 'short') } }}
                </p>
              } @else {
                <p class="texto-suave">{{ 'perfilInversion.porConfirmar' | transloco }}</p>
              }
            }
          }
        </section>

        <aud-campo para="horizonte" [etiqueta]="'perfilInversion.horizonte' | transloco">
          <aud-selector
            id="horizonte"
            [opciones]="opcionesHorizonte()"
            [valor]="horizonte()"
            (valorChange)="horizonte.set($event ?? horizonte())"
          />
        </aud-campo>

        <aud-campo
          para="objetivo-0"
          [etiqueta]="'perfilInversion.objetivos' | transloco"
          [ayuda]="'perfilInversion.objetivosAyuda' | transloco: { max: maxObjetivos }"
          [error]="errores()['objetivos'] ? (errores()['objetivos'] | transloco) : ''"
        >
          <div class="objetivos">
            @for (o of objetivos(); track $index) {
              <div class="objetivo">
                <aud-texto
                  [id]="'objetivo-' + $index"
                  [valor]="o"
                  (valorChange)="cambiarObjetivo($index, $event)"
                  [maximo]="120"
                  [etiquetaAccesible]="'perfilInversion.objetivoN' | transloco: { n: $index + 1 }"
                />
                @if (objetivos().length > 1) {
                  <button
                    class="boton boton--texto"
                    type="button"
                    (click)="quitarObjetivo($index)"
                    [attr.aria-label]="'perfilInversion.quitar' | transloco"
                  >
                    ✕
                  </button>
                }
              </div>
            }
            @if (objetivos().length < maxObjetivos) {
              <button class="boton boton--texto agregar" type="button" (click)="agregarObjetivo()">
                + {{ 'perfilInversion.agregarObjetivo' | transloco }}
              </button>
            }
          </div>
        </aud-campo>

        <aud-campo
          para="tolerancia"
          [etiqueta]="'perfilInversion.tolerancia' | transloco"
          [ayuda]="'perfilInversion.toleranciaAyuda' | transloco"
          [error]="
            errores()['toleranciaPerdida'] ? (errores()['toleranciaPerdida'] | transloco) : ''
          "
        >
          <aud-texto
            id="tolerancia"
            tipo="number"
            [min]="0"
            [max]="100"
            [paso]="1"
            sufijo="%"
            [valor]="toleranciaTexto()"
            (valorChange)="toleranciaTexto.set($event)"
            [invalido]="!!errores()['toleranciaPerdida']"
          />
        </aud-campo>

        <aud-campo
          para="notas-perfil"
          [etiqueta]="'perfilInversion.notas' | transloco"
          [error]="errores()['notas'] ? (errores()['notas'] | transloco) : ''"
        >
          <aud-area-texto id="notas-perfil" [(valor)]="notas" [maximo]="1000" [filas]="3" />
        </aud-campo>

        <button class="boton boton--primario" type="submit" [disabled]="guardando()">
          {{ (guardando() ? 'perfilInversion.guardando' : 'perfilInversion.guardar') | transloco }}
        </button>
      </form>

      <section class="tarjeta" audRevelar>
        <h2>{{ 'perfilInversion.historial' | transloco }}</h2>
        @if (historial().length === 0) {
          <p class="texto-suave">{{ 'perfilInversion.sinHistorial' | transloco }}</p>
        } @else {
          <ol class="historial">
            @for (v of historial(); track v.version) {
              <li [attr.data-version]="v.version">
                <strong>v{{ v.version }}</strong> · {{ v.creadoEn | fecha: 'short' }} ·
                {{ 'perfilInversion.niveles.' + v.nivelRiesgo | transloco }} ·
                {{ 'perfilInversion.horizontes.' + v.horizonte | transloco }} ·
                {{ 'perfilInversion.toleranciaCorta' | transloco: { pct: v.toleranciaPerdida } }}
                @if (v.ingresoMensualUsd !== null && v.dependientes !== null) {
                  <div class="texto-suave">
                    {{ numero(v.ingresoMensualUsd) | dinero }} ·
                    {{ 'perfilInversion.dependientesN' | transloco: { n: v.dependientes } }}
                  </div>
                }
                <div class="texto-suave">{{ v.objetivos.join(' · ') }}</div>
              </li>
            }
          </ol>
        }
      </section>
    } @else if (!error()) {
      <p class="texto-suave" role="status">{{ 'asesoria.cargando' | transloco }}</p>
    }
  `,
  styles: `
    .formulario {
      display: grid;
      gap: 16px;
      max-width: 720px;
      margin-bottom: 16px;
    }
    .factores {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 12px;
    }
    .resultado {
      padding: 14px;
      border: 1px solid var(--border-default);
      border-radius: 12px;
    }
    .resultado h2 {
      margin: 0 0 8px;
      font-size: 0.95rem;
    }
    .nivel-calculado {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      align-items: center;
      margin: 0 0 8px;
    }
    .desglose {
      margin: 0 0 8px;
      padding-left: 18px;
      display: grid;
      gap: 4px;
    }
    .pequeno {
      font-size: 0.8rem;
      margin: 0;
    }
    .confirmado {
      color: var(--positivo, currentColor);
      margin: 8px 0 0;
    }
    .objetivos {
      display: grid;
      gap: 8px;
    }
    .objetivo {
      display: flex;
      gap: 8px;
      align-items: center;
    }
    .objetivo aud-texto {
      flex: 1;
    }
    .agregar {
      justify-self: start;
    }
    h2 {
      margin: 0 0 12px;
    }
    .historial {
      display: grid;
      gap: 10px;
      margin: 0;
      padding-left: 18px;
    }
  `,
})
export class PerfilInversionPagina {
  private readonly api = inject(AsesoriaApi);
  private readonly transloco = inject(TranslocoService);
  private readonly traducciones = toSignal(this.transloco.selectTranslation());

  protected readonly maxObjetivos = MAX_OBJETIVOS;
  protected readonly maxDependientes = DEPENDIENTES_MAXIMO;
  protected readonly pesoIngresos = PESO_INGRESOS;
  protected readonly pesoDependientes = PESO_DEPENDIENTES;
  protected readonly cargado = signal(false);
  protected readonly guardando = signal(false);
  protected readonly intento = signal(false);
  protected readonly aviso = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);

  protected readonly ingresoTexto = signal('');
  protected readonly dependientesTexto = signal('');
  protected readonly salarioMinimo = signal<number | null>(null);
  protected readonly actual = signal<PerfilInversion | null>(null);
  protected readonly horizonte = signal<Horizonte>('MEDIANO');
  protected readonly objetivos = signal<string[]>(['']);
  protected readonly toleranciaTexto = signal('10');
  protected readonly notas = signal('');
  protected readonly historial = signal<PerfilInversion[]>([]);

  protected readonly opcionesHorizonte = computed<OpcionSelector<Horizonte>[]>(() => {
    this.traducciones();
    return HORIZONTES.map((h) => ({
      valor: h,
      etiqueta: this.transloco.translate(`perfilInversion.horizontes.${h}`),
    }));
  });

  /** Nivel que calculará ms12 con lo escrito (60 % ingresos, 40 % dependientes). */
  protected readonly vistaPrevia = computed(() => {
    const salario = this.salarioMinimo();
    if (
      !salario ||
      !ingresoValido(this.ingresoTexto()) ||
      !dependientesValidos(this.dependientesTexto())
    ) {
      return null;
    }
    return evaluarRiesgo(Number(this.ingresoTexto()), Number(this.dependientesTexto()), salario);
  });

  private readonly tolerancia = computed(() => {
    const texto = this.toleranciaTexto().trim();
    return texto === '' ? null : Number(texto);
  });

  protected readonly errores = computed(() =>
    this.intento()
      ? erroresPerfil({
          ingresoMensualUsd: this.ingresoTexto(),
          dependientes: this.dependientesTexto(),
          objetivos: this.objetivos(),
          toleranciaPerdida: this.tolerancia(),
          notas: this.notas(),
        })
      : {},
  );

  constructor() {
    this.api.perfilInversion().subscribe({
      next: (r) => {
        this.salarioMinimo.set(Number(r.salarioMinimoUsd) || null);
        this.aplicar(r.actual);
        this.historial.set(r.historial);
        this.cargado.set(true);
      },
      error: (e: unknown) => this.error.set(errorAsesoria(e).mensaje),
    });
  }

  private aplicar(p: PerfilInversion | null): void {
    this.actual.set(p);
    if (!p) {
      return;
    }
    // Ingresos y dependientes se piden una vez: quedan precargados en las versiones nuevas.
    this.ingresoTexto.set(p.ingresoMensualUsd !== null ? String(Number(p.ingresoMensualUsd)) : '');
    this.dependientesTexto.set(p.dependientes !== null ? String(p.dependientes) : '');
    this.horizonte.set(p.horizonte);
    this.objetivos.set(p.objetivos.length ? [...p.objetivos] : ['']);
    this.toleranciaTexto.set(String(p.toleranciaPerdida));
    this.notas.set(p.notas ?? '');
  }

  protected tono(nivel: NivelFactor): string {
    return nivel === 'BAJO' ? 'info' : nivel === 'MEDIO' ? 'aviso' : 'negativo';
  }

  protected numero(valor: string): number {
    return Number(valor);
  }

  protected cambiarObjetivo(i: number, valor: string): void {
    this.objetivos.update((l) => l.map((o, j) => (j === i ? valor : o)));
  }

  protected agregarObjetivo(): void {
    this.objetivos.update((l) => (l.length < MAX_OBJETIVOS ? [...l, ''] : l));
  }

  protected quitarObjetivo(i: number): void {
    this.objetivos.update((l) => l.filter((_, j) => j !== i));
  }

  protected guardar(): void {
    this.intento.set(true);
    this.aviso.set(null);
    this.error.set(null);
    if (Object.keys(this.errores()).length > 0) {
      return;
    }
    const datos: DatosPerfilInversion = {
      ingresoMensualUsd: this.ingresoTexto().trim(),
      dependientes: Number(this.dependientesTexto()),
      horizonte: this.horizonte(),
      objetivos: this.objetivos()
        .map((o) => o.trim())
        .filter((o) => o),
      toleranciaPerdida: this.tolerancia()!,
      notas: this.notas().trim() || null,
    };
    this.guardando.set(true);
    this.api.guardarPerfilInversion(datos).subscribe({
      next: (r) => {
        this.guardando.set(false);
        this.intento.set(false);
        this.aplicar(r.actual);
        this.historial.set(r.historial);
        this.aviso.set('perfilInversion.ok');
      },
      error: (e: unknown) => {
        this.guardando.set(false);
        const problema = errorAsesoria(e);
        const campos = Object.values(problema.errores);
        this.error.set(campos.length ? campos.join(' · ') : problema.mensaje);
      },
    });
  }
}
