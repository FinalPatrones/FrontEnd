import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { Revelar } from '../../compartido/efectos';
import { FORMULARIO, OpcionSelector } from '../../compartido/formulario';
import { TarjetaComisionista } from '../../compartido/tarjeta-comisionista';
import { AsesoriaApi, Comisionista, EstiloInversion, errorAsesoria } from '../../core/asesoria';
import { AvatarActual } from '../../core/avatar-actual';
import { Sesion } from '../../core/sesion';

/** "Tecnología, Energía" → ["Tecnología", "Energía"] (sin vacíos, máx. 10). */
export function lista(texto: string): string[] {
  return texto
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, 10);
}

/** Perfil público del comisionista (lo ven los inversionistas al elegir), con vista previa. */
@Component({
  selector: 'aud-perfil-publico',
  imports: [Revelar, TarjetaComisionista, TranslocoPipe, ...FORMULARIO],
  template: `
    <div class="encabezado" audRevelar>
      <h1>{{ 'asesoria.miPerfilPublico' | transloco }}</h1>
      <p class="texto-suave">{{ 'asesoria.perfilPublicoAyuda' | transloco }}</p>
    </div>
    @if (aviso(); as a) {
      <div class="aviso aviso--exito" role="status">{{ a | transloco }}</div>
    }
    @if (error(); as e) {
      <div class="aviso aviso--error" role="alert">{{ e }}</div>
    }
    <div class="rejilla">
      <form
        novalidate
        class="tarjeta formulario-perfil"
        (submit)="$event.preventDefault(); guardar()"
        audRevelar
      >
        <aud-campo para="pp-titular" [etiqueta]="'asesoria.titular' | transloco">
          <aud-texto id="pp-titular" [(valor)]="titular" [maximo]="120" [contador]="true" />
        </aud-campo>
        <aud-campo para="pp-bio" [etiqueta]="'asesoria.biografia' | transloco">
          <aud-area-texto id="pp-bio" [(valor)]="biografia" [maximo]="2000" [filas]="5" />
        </aud-campo>
        <div class="dos">
          <aud-campo
            para="pp-exp"
            [etiqueta]="'asesoria.experiencia' | transloco"
            [error]="
              intento() && !experienciaValida() ? ('asesoria.errExperiencia' | transloco) : null
            "
          >
            <aud-texto
              id="pp-exp"
              tipo="number"
              min="0"
              max="60"
              [(valor)]="experiencia"
              [sufijo]="'asesoria.aniosSufijo' | transloco"
              [invalido]="intento() && !experienciaValida()"
            />
          </aud-campo>
          <aud-campo para="pp-estilo" [etiqueta]="'asesoria.estilo' | transloco">
            <aud-selector id="pp-estilo" [opciones]="estilos()" [(valor)]="estilo" />
          </aud-campo>
        </div>
        <aud-campo
          para="pp-esp"
          [etiqueta]="'asesoria.especialidades' | transloco"
          [ayuda]="'asesoria.separadas' | transloco"
        >
          <aud-texto id="pp-esp" [(valor)]="especialidades" placeholder="Tecnología, Energía" />
        </aud-campo>
        <aud-campo
          para="pp-mer"
          [etiqueta]="'asesoria.mercados' | transloco"
          [ayuda]="'asesoria.separadas' | transloco"
        >
          <aud-texto id="pp-mer" [(valor)]="mercados" placeholder="NYSE, NASDAQ" />
        </aud-campo>
        <aud-campo
          para="pp-idi"
          [etiqueta]="'asesoria.idiomas' | transloco"
          [ayuda]="'asesoria.separadas' | transloco"
        >
          <aud-texto id="pp-idi" [(valor)]="idiomas" placeholder="Español, Inglés" />
        </aud-campo>
        <aud-interruptor id="pp-acepta" [(encendido)]="acepta">{{
          'asesoria.aceptoClientes' | transloco
        }}</aud-interruptor>
        <button class="boton boton--primario" type="submit" [disabled]="guardando()">
          {{ 'asesoria.guardar' | transloco }}
        </button>
      </form>
      <div audRevelar>
        <p class="texto-suave">{{ 'asesoria.vistaPrevia' | transloco }}</p>
        <aud-tarjeta-comisionista [comisionista]="vistaPrevia()" [compacta]="true" />
      </div>
    </div>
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
    .rejilla {
      display: grid;
      grid-template-columns: minmax(0, 1.5fr) minmax(260px, 1fr);
      gap: 16px;
      align-items: start;
    }
    @media (max-width: 820px) {
      .rejilla {
        grid-template-columns: 1fr;
      }
    }
    .formulario-perfil {
      display: grid;
      gap: 14px;
    }
    .dos {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
    }
    .formulario-perfil > .boton {
      justify-self: end;
    }
  `,
})
export class PerfilPublico {
  private readonly api = inject(AsesoriaApi);
  private readonly sesion = inject(Sesion);
  private readonly miAvatar = inject(AvatarActual).avatar;
  private readonly transloco = inject(TranslocoService);
  private readonly traducciones = toSignal(this.transloco.selectTranslation());

  protected readonly titular = signal('');
  protected readonly biografia = signal('');
  protected readonly experiencia = signal('0');
  protected readonly estilo = signal<EstiloInversion | null>('MODERADO');
  protected readonly especialidades = signal('');
  protected readonly mercados = signal('');
  protected readonly idiomas = signal('');
  protected readonly acepta = signal(true);
  protected readonly intento = signal(false);
  protected readonly guardando = signal(false);
  protected readonly aviso = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);

  protected readonly experienciaValida = computed(
    () => /^\d{1,2}$/.test(this.experiencia().trim()) && Number(this.experiencia()) <= 60,
  );
  protected readonly estilos = computed<OpcionSelector<EstiloInversion>[]>(() => {
    this.traducciones();
    return (['CONSERVADOR', 'MODERADO', 'AGRESIVO'] as const).map((e) => ({
      valor: e,
      etiqueta: this.transloco.translate(`asesoria.estilos.${e}`),
    }));
  });
  protected readonly vistaPrevia = computed<Comisionista>(() => {
    const u = this.sesion.usuario();
    return {
      id: u?.id ?? '',
      nombre: u?.nombre ?? '',
      apellido: null,
      avatar: this.miAvatar(),
      perfil: {
        titular: this.titular(),
        biografia: this.biografia(),
        experienciaAnios: Number(this.experiencia()) || 0,
        estilo: this.estilo() ?? 'MODERADO',
        especialidades: lista(this.especialidades()),
        mercados: lista(this.mercados()),
        idiomas: lista(this.idiomas()),
        aceptaClientes: this.acepta(),
      },
    };
  });

  constructor() {
    this.api.miPerfil().subscribe({
      next: (p) => {
        this.titular.set(p.titular);
        this.biografia.set(p.biografia);
        this.experiencia.set(String(p.experienciaAnios));
        this.estilo.set(p.estilo);
        this.especialidades.set(p.especialidades.join(', '));
        this.mercados.set(p.mercados.join(', '));
        this.idiomas.set(p.idiomas.join(', '));
        this.acepta.set(p.aceptaClientes);
      },
      error: (e: unknown) => this.error.set(errorAsesoria(e).mensaje),
    });
  }

  protected guardar(): void {
    this.intento.set(true);
    this.aviso.set(null);
    if (!this.experienciaValida()) {
      return;
    }
    this.guardando.set(true);
    this.error.set(null);
    this.api.guardarPerfil(this.vistaPrevia().perfil).subscribe({
      next: () => {
        this.guardando.set(false);
        this.aviso.set('asesoria.perfilGuardado');
      },
      error: (e: unknown) => {
        this.guardando.set(false);
        const p = errorAsesoria(e);
        this.error.set(
          [p.mensaje, ...Object.entries(p.errores).map(([k, v]) => `${k}: ${v}`)].join(' · '),
        );
      },
    });
  }
}
