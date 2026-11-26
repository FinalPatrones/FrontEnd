import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { Revelar } from '../../compartido/efectos';
import { OpcionesPipe, Selector } from '../../compartido/formulario';
import { Fecha } from '../../compartido/formato';
import {
  CasoFraude,
  CasosFraudeApi,
  ESTADOS_CASO,
  EstadoCaso,
  FiltrosCasos,
} from '../../core/casos-fraude';

const POR_PAGINA = 20;

type ErrorCarga = 'sinPermiso' | 'filtros' | 'general';

export const TONO_CASO: Record<EstadoCaso, string> = {
  ABIERTO: 'aviso',
  EN_INVESTIGACION: 'info',
  CONFIRMADO: 'negativo',
  DESCARTADO: 'neutro',
};

function tipoDeError(e: unknown): ErrorCarga {
  if (e instanceof HttpErrorResponse) {
    if (e.status === 403) return 'sinPermiso';
    if (e.status === 400) return 'filtros';
  }
  return 'general';
}

/**
 * UI-OFC-07 · Casos de fraude (S7-08, AUD-312): usuarios sospechosos de fraude con sus
 * anomalías agrupadas. Los abre ms09 solo (anomalía que restringe o reincidencia) o el
 * oficial/administrador. La misma pantalla sirve a cumplimiento, al administrador y a la
 * junta directiva (solo consulta); `data.zona` arma los enlaces al detalle.
 */
@Component({
  selector: 'aud-casos-fraude',
  imports: [Fecha, FormsModule, OpcionesPipe, Revelar, RouterLink, Selector, TranslocoPipe],
  template: `
    <div class="encabezado" audRevelar>
      <div>
        <span class="etiqueta">UI-OFC-07</span>
        <h1>{{ 'casosFraude.titulo' | transloco }}</h1>
        <p class="texto-suave">
          {{ (gestiona() ? 'casosFraude.subtitulo' : 'casosFraude.subtituloJunta') | transloco }}
        </p>
      </div>
    </div>

    @if (resumen(); as r) {
      <div class="resumen" audRevelar>
        @for (e of estados; track e) {
          <button
            type="button"
            class="tarjeta conteo"
            [class.activo]="filtros.estado === e"
            (click)="porEstado(e)"
          >
            <span class="pastilla" [class]="'pastilla pastilla--' + tono(e)">
              {{ 'casosFraude.estado.' + e | transloco }}
            </span>
            <strong>{{ r[e] }}</strong>
          </button>
        }
      </div>
    }

    <form class="tarjeta filtros" (ngSubmit)="aplicar()" audRevelar>
      <label>
        <span>{{ 'casosFraude.filtros.estado' | transloco }}</span>
        <aud-selector
          name="estado"
          [opciones]="estados | opciones: 'casosFraude.estado.' : 'casosFraude.filtros.todos'"
          [valor]="filtros.estado ?? ''"
          (valorChange)="filtros.estado = $event ?? ''"
        />
      </label>
      <label>
        <span>{{ 'casosFraude.filtros.cedula' | transloco }}</span>
        <input
          type="text"
          name="cedula"
          inputmode="numeric"
          [(ngModel)]="filtros.cedula"
          [attr.placeholder]="'casosFraude.filtros.cedulaPlaceholder' | transloco"
        />
      </label>
      <label>
        <span>{{ 'casosFraude.filtros.usuario' | transloco }}</span>
        <input type="text" name="usuario" [(ngModel)]="filtros.usuario" placeholder="UUID" />
      </label>
      <label class="casilla">
        <input type="checkbox" name="fraudulentos" [(ngModel)]="filtros.fraudulentos" />
        <span>{{ 'casosFraude.filtros.fraudulentos' | transloco }}</span>
      </label>
      <button class="boton boton--primario" type="submit">
        {{ 'casosFraude.filtros.buscar' | transloco }}
      </button>
    </form>

    @if (error(); as e) {
      <div class="aviso aviso--error" role="alert">{{ 'casosFraude.error.' + e | transloco }}</div>
    } @else if (!cargado()) {
      <p class="texto-suave" role="status">{{ 'casosFraude.cargando' | transloco }}</p>
    } @else if (casos().length === 0) {
      <section class="tarjeta" audRevelar>
        <p>{{ 'casosFraude.vacio' | transloco }}</p>
      </section>
    } @else {
      <ul class="lista">
        @for (c of casos(); track c.id) {
          <li class="tarjeta caso" audRevelar>
            <div class="cabecera">
              <span class="pastilla" [class]="'pastilla pastilla--' + tono(c.estado)">
                {{ 'casosFraude.estado.' + c.estado | transloco }}
              </span>
              <a [routerLink]="['/', zona, 'casos-fraude', c.id]">
                <strong>{{ 'casosFraude.caso' | transloco: { n: c.numero } }}</strong>
              </a>
              @if (c.fraudulento) {
                <span class="pastilla pastilla--negativo">
                  {{ 'casosFraude.fraudulento' | transloco }}
                </span>
              }
              <span class="texto-suave">
                {{ 'casosFraude.origen.' + c.origen | transloco }} ·
                {{ c.actualizadoEn | fecha: 'medium' }}
              </span>
            </div>
            <p class="resumen-caso">{{ c.resumen }}</p>
            <p class="texto-suave dato">
              @if (c.numeroDocumento) {
                {{ 'casosFraude.cedula' | transloco }} {{ c.numeroDocumento }} ·
              }
              <span class="hash" [title]="c.usuarioId">{{ corto(c.usuarioId) }}</span>
              · {{ 'casosFraude.anomalias' | transloco: { n: c.totalAnomalias ?? 0 } }}
            </p>
          </li>
        }
      </ul>
      @if (paginas() > 1) {
        <nav class="paginacion" [attr.aria-label]="'casosFraude.paginacion' | transloco">
          <button class="boton" type="button" [disabled]="pagina() <= 1" (click)="ir(pagina() - 1)">
            ←
          </button>
          <span>{{ 'casosFraude.pagina' | transloco: { n: pagina(), total: paginas() } }}</span>
          <button
            class="boton"
            type="button"
            [disabled]="pagina() >= paginas()"
            (click)="ir(pagina() + 1)"
          >
            →
          </button>
        </nav>
      }
    }
  `,
  styles: `
    .encabezado {
      margin-bottom: 16px;
    }
    .encabezado h1 {
      margin: 4px 0;
    }
    .encabezado p {
      margin: 0;
      max-width: 680px;
    }
    .resumen {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
      gap: 10px;
      margin-bottom: 16px;
    }
    .conteo {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
      cursor: pointer;
      font: inherit;
      color: inherit;
      text-align: left;
    }
    .conteo strong {
      font-size: 1.4rem;
    }
    .conteo.activo {
      outline: 2px solid var(--primario, currentColor);
    }
    .filtros {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
      gap: 10px 14px;
      align-items: end;
      margin-bottom: 16px;
    }
    label {
      display: flex;
      flex-direction: column;
      gap: 4px;
      font-size: 0.85rem;
    }
    .casilla {
      flex-direction: row;
      align-items: center;
      gap: 8px;
    }
    .lista {
      list-style: none;
      padding: 0;
      display: grid;
      gap: 12px;
    }
    .cabecera {
      display: flex;
      flex-wrap: wrap;
      gap: 6px 12px;
      align-items: baseline;
    }
    .resumen-caso {
      margin: 8px 0 4px;
    }
    .dato {
      margin: 0;
      font-size: 0.85rem;
      overflow-wrap: anywhere;
    }
    .hash {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    }
    .paginacion {
      display: flex;
      justify-content: center;
      align-items: center;
      gap: 12px;
      margin-top: 16px;
    }
  `,
})
export class CasosFraudePagina {
  private readonly api = inject(CasosFraudeApi);
  protected readonly zona: string =
    (inject(ActivatedRoute).snapshot.data['zona'] as string | undefined) ?? 'cumplimiento';

  protected readonly estados = ESTADOS_CASO;
  protected readonly casos = signal<CasoFraude[]>([]);
  protected readonly resumen = signal<Record<EstadoCaso, number> | null>(null);
  protected readonly gestiona = signal(true);
  protected readonly cargado = signal(false);
  protected readonly error = signal<ErrorCarga | null>(null);
  protected readonly pagina = signal(1);
  protected readonly paginas = signal(0);

  protected filtros: FiltrosCasos = { estado: '', usuario: '', cedula: '', fraudulentos: false };
  private aplicados: FiltrosCasos = {};

  constructor() {
    this.cargar();
  }

  protected aplicar(): void {
    this.aplicados = { ...this.filtros };
    this.pagina.set(1);
    this.cargar();
  }

  protected porEstado(estado: EstadoCaso): void {
    this.filtros.estado = this.filtros.estado === estado ? '' : estado;
    this.aplicar();
  }

  protected ir(pagina: number): void {
    this.pagina.set(pagina);
    this.cargar();
  }

  private cargar(): void {
    this.cargado.set(false);
    this.error.set(null);
    this.api.listar(this.aplicados, this.pagina(), POR_PAGINA).subscribe({
      next: (p) => {
        this.casos.set(p.casos);
        this.paginas.set(p.paginas);
        this.resumen.set(p.porEstado);
        this.gestiona.set(p.puedeGestionar);
        this.cargado.set(true);
      },
      error: (e: unknown) => this.error.set(tipoDeError(e)),
    });
  }

  protected tono(estado: EstadoCaso): string {
    return TONO_CASO[estado];
  }

  protected corto(valor: string): string {
    return valor.length > 12 ? `${valor.slice(0, 8)}…` : valor;
  }
}
