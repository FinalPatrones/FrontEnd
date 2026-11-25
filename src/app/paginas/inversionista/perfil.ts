import { EditorAvatar } from '../../compartido/editor-avatar';
import { AvatarActual } from '../../core/avatar-actual';
import { OpcionesPipe, Selector } from '../../compartido/formulario';
import { TranslocoPipe } from '@jsverse/transloco';
import { Fecha } from '../../compartido/formato';
import { Component, OnInit, WritableSignal, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Revelar } from '../../compartido/efectos';
import { PestanasPerfil } from '../../compartido/pestanas-perfil';
import { NivelExperiencia, errorDeAutenticacion } from '../../core/autenticacion';
import { MERCADOS, NIVELES_EXPERIENCIA, SECTORES } from '../../core/catalogos-registro';
import {
  Cuenta,
  ESTADOS_USUARIO,
  TEXTO_FASE,
  UsuarioMe,
  faseCustodio,
  nombreDe,
} from '../../core/cuenta';

const MAX_SECTORES = 20;
const MAX_MERCADOS = 10;

/**
 * UI-INV-22 · Perfil: datos personales e intereses (HU-13, RF-57, CU-34) contra
 * GET · PATCH /api/usuarios/me y GET · PUT /api/usuarios/me/intereses (ms01).
 * Los datos personales y de contacto se muestran sin editar: el cambio de correo o
 * teléfono con código (HU-13 CA3) aún no existe en ms01. Los datos del bróker se
 * corrigen en /app/perfil/datos-broker si Alpaca rechazó la cuenta (HU-08 CA3).
 */
@Component({
  selector: 'aud-perfil',
  imports: [
    EditorAvatar,
    Fecha,
    FormsModule,
    OpcionesPipe,
    PestanasPerfil,
    Revelar,
    RouterLink,
    Selector,
    TranslocoPipe,
  ],
  template: `
    <span class="etiqueta">UI-INV-22</span>
    <h1>{{ 'perfil.titulo' | transloco }}</h1>
    <aud-pestanas-perfil />

    @if (errorCarga()) {
      <div class="aviso aviso--error" role="alert">{{ errorCarga()! | transloco }}</div>
    } @else if (usuario(); as u) {
      <div class="rejilla">
        <section class="tarjeta" audRevelar>
          <h2>{{ 'perfil.datosPersonales' | transloco }}</h2>
          <aud-editor-avatar
            class="identidad"
            [usuarioId]="u.id"
            [nombre]="u.nombre + ' ' + u.apellido"
            [correo]="u.correo"
          />
          <dl class="datos">
            <dt>{{ 'perfil.nombre' | transloco }}</dt>
            <dd>{{ u.nombre }} {{ u.apellido }}</dd>
            <dt>{{ 'perfil.correo' | transloco }}</dt>
            <dd>{{ u.correo }}</dd>
            <dt>{{ 'perfil.telefono' | transloco }}</dt>
            <dd>{{ u.telefono }}</dd>
            <dt>{{ 'perfil.estado' | transloco }}</dt>
            <dd>{{ estado() | transloco }}</dd>
            <dt>{{ 'perfil.plan' | transloco }}</dt>
            <dd>
              @if (u.premium) {
                {{ 'perfil.premium' | transloco }}
                @if (u.perfil?.premiumHasta) {
                  {{ 'perfil.hasta' | transloco }} {{ u.perfil?.premiumHasta | fecha: 'longDate' }}
                }
                ·
                <a routerLink="/app/perfil/suscripcion">{{ 'premium.gestionar' | transloco }}</a>
              } @else {
                {{ 'perfil.basico' | transloco }} ·
                <a routerLink="/app/premium">{{ 'perfil.conocerPremium' | transloco }}</a>
              }
            </dd>
            <dt>{{ 'perfil.clienteDesde' | transloco }}</dt>
            <dd>{{ u.creadoEn | fecha: 'longDate' }}</dd>
          </dl>
          <p class="texto-suave">
            {{ 'perfil.proximaVersion' | transloco }}
          </p>
        </section>

        <section class="tarjeta" audRevelar>
          <h2>{{ 'perfil.cuentaBroker' | transloco }}</h2>
          <p>
            <strong>{{ fase().titulo | transloco }}</strong>
          </p>
          <p class="texto-suave">{{ fase().detalle | transloco }}</p>
          @if (u.perfil?.cuentaBrokerRechazo; as r) {
            <div
              class="aviso"
              [class.aviso--error]="!r.interno"
              [class.aviso--info]="r.interno"
              role="alert"
            >
              {{ (r.interno ? 'datosBroker.interno' : 'datosBroker.corrija') | transloco }}
            </div>
          }
          <a class="boton boton--texto" routerLink="/app/perfil/datos-broker">{{
            (u.perfil?.cuentaBrokerRechazo && !u.perfil?.cuentaBrokerRechazo?.interno
              ? 'perfil.corregirDatos'
              : 'perfil.verDatosBroker'
            ) | transloco
          }}</a>
          <a class="boton boton--texto" routerLink="/registro/estado">{{
            'perfil.verEstado' | transloco
          }}</a>
        </section>
      </div>

      <section class="tarjeta" audRevelar>
        <h2>{{ 'perfil.experiencia' | transloco }}</h2>
        @if (avisoNivel()) {
          <div class="aviso aviso--exito" role="status">{{ avisoNivel()! | transloco }}</div>
        }
        @if (errorNivel()) {
          <div class="aviso aviso--error" role="alert">{{ errorNivel()! | transloco }}</div>
        }
        <form class="campos en-linea" (ngSubmit)="guardarNivel()">
          <aud-selector
            name="nivel"
            class="selector-nivel"
            [opciones]="niveles | opciones"
            [valor]="nivel()"
            (valorChange)="nivel.set($event ?? nivel())"
            [etiquetaAccesible]="'perfil.nivelAria' | transloco"
          />
          <button
            class="boton boton--primario"
            type="submit"
            [disabled]="guardandoNivel() || nivel() === u.perfil?.nivelExperiencia"
          >
            {{ (guardandoNivel() ? 'perfil.guardando' : 'perfil.guardar') | transloco }}
          </button>
        </form>
      </section>

      <section class="tarjeta" audRevelar>
        <h2>{{ 'perfil.intereses' | transloco }}</h2>
        <p class="texto-suave">
          {{ 'perfil.interesesAyuda' | transloco }}
        </p>
        @if (avisoIntereses()) {
          <div class="aviso aviso--exito" role="status">{{ avisoIntereses()! | transloco }}</div>
        }
        @if (errorIntereses()) {
          <div class="aviso aviso--error" role="alert">{{ errorIntereses()! | transloco }}</div>
        }
        <form class="campos" (ngSubmit)="guardarIntereses()">
          <fieldset>
            <legend>{{ 'perfil.mercados' | transloco }}</legend>
            <div class="opciones opciones--rejilla">
              @for (m of mercados; track m.codigo) {
                <label class="casilla">
                  <input
                    type="checkbox"
                    [name]="'mercado-' + m.codigo"
                    [checked]="interesesMercado().includes(m.codigo)"
                    (change)="alternar(interesesMercado, m.codigo)"
                  />
                  {{ m.nombre | transloco }}
                </label>
              }
            </div>
          </fieldset>
          <fieldset>
            <legend>{{ 'perfil.sectores' | transloco }}</legend>
            <div class="opciones opciones--rejilla">
              @for (s of sectores; track s.codigo) {
                <label class="casilla">
                  <input
                    type="checkbox"
                    [name]="'sector-' + s.codigo"
                    [checked]="interesesSector().includes(s.codigo)"
                    (change)="alternar(interesesSector, s.codigo)"
                  />
                  {{ s.nombre | transloco }}
                </label>
              }
            </div>
            @if (interesesSector().length === 0) {
              <span class="error-campo">{{ 'registro.err.sector' | transloco }}</span>
            }
          </fieldset>
          <button
            class="boton boton--primario"
            type="submit"
            [disabled]="guardandoIntereses() || !interesesValidos()"
          >
            {{
              (guardandoIntereses() ? 'perfil.guardando' : 'perfil.guardarIntereses') | transloco
            }}
          </button>
        </form>
      </section>
    } @else {
      <p class="texto-suave" role="status">{{ 'perfil.cargando' | transloco }}</p>
    }
  `,
  styles: `
    section {
      margin-top: 20px;
    }
    h2 {
      margin-bottom: 12px;
    }
    .rejilla {
      display: grid;
      grid-template-columns: 2fr 1fr;
      gap: 20px;
    }
    .rejilla section {
      margin-top: 0;
    }
    .datos {
      display: grid;
      grid-template-columns: max-content 1fr;
      gap: 8px 20px;
      margin: 0 0 12px;
    }
    dt {
      color: var(--texto-suave);
    }
    dd {
      margin: 0;
      overflow-wrap: anywhere;
    }
    .en-linea {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
    }
    form {
      display: grid;
      gap: 14px;
    }
    .en-linea select {
      flex: 1;
      min-width: 220px;
    }
    @media (max-width: 860px) {
      .rejilla {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class Perfil implements OnInit {
  private readonly cuenta = inject(Cuenta);
  private readonly ruta = inject(ActivatedRoute);
  private readonly router = inject(Router);

  protected readonly niveles = NIVELES_EXPERIENCIA;
  protected readonly mercados = MERCADOS;
  protected readonly sectores = SECTORES;

  private readonly avatarActual = inject(AvatarActual);
  protected readonly usuario = signal<UsuarioMe | null>(null);
  protected readonly errorCarga = signal<string | null>(null);

  protected readonly nivel = signal<NivelExperiencia>('PRINCIPIANTE');
  protected readonly guardandoNivel = signal(false);
  protected readonly avisoNivel = signal<string | null>(null);
  protected readonly errorNivel = signal<string | null>(null);

  protected readonly interesesMercado = signal<string[]>([]);
  protected readonly interesesSector = signal<string[]>([]);
  protected readonly guardandoIntereses = signal(false);
  protected readonly avisoIntereses = signal<string | null>(null);
  protected readonly errorIntereses = signal<string | null>(null);

  protected readonly estado = computed(() => nombreDe(ESTADOS_USUARIO, this.usuario()?.estado));
  protected readonly fase = computed(
    () => TEXTO_FASE[faseCustodio(this.usuario()?.perfil?.cuentaBrokerEstado)],
  );
  protected readonly interesesValidos = computed(
    () =>
      this.interesesSector().length >= 1 &&
      this.interesesSector().length <= MAX_SECTORES &&
      this.interesesMercado().length <= MAX_MERCADOS,
  );

  ngOnInit(): void {
    // Regreso de Stripe con las URL por defecto de ms11 (?suscripcion=exito|cancelada).
    const regreso = this.ruta.snapshot.queryParamMap.get('suscripcion');
    if (regreso === 'exito' || regreso === 'cancelada') {
      void this.router.navigateByUrl(
        regreso === 'exito' ? '/app/premium/exito' : '/app/premium/cancelado',
        { replaceUrl: true },
      );
      return;
    }
    this.cuenta.yo().subscribe({
      next: (u) => this.aplicar(u),
      error: (e: unknown) => this.errorCarga.set(errorDeAutenticacion(e).mensaje),
    });
  }

  protected alternar(lista: WritableSignal<string[]>, codigo: string): void {
    lista.update((actual) =>
      actual.includes(codigo) ? actual.filter((c) => c !== codigo) : [...actual, codigo],
    );
  }

  protected guardarNivel(): void {
    this.guardandoNivel.set(true);
    this.avisoNivel.set(null);
    this.errorNivel.set(null);
    this.cuenta.cambiarNivel(this.nivel()).subscribe({
      next: (u) => {
        this.guardandoNivel.set(false);
        this.aplicar(u);
        this.avisoNivel.set('perfil.nivelGuardado');
      },
      error: (e: unknown) => {
        this.guardandoNivel.set(false);
        this.errorNivel.set(errorDeAutenticacion(e).mensaje);
      },
    });
  }

  protected guardarIntereses(): void {
    this.guardandoIntereses.set(true);
    this.avisoIntereses.set(null);
    this.errorIntereses.set(null);
    this.cuenta
      .guardarIntereses({
        interesesMercado: this.interesesMercado(),
        interesesSector: this.interesesSector(),
      })
      .subscribe({
        next: (i) => {
          this.guardandoIntereses.set(false);
          this.interesesMercado.set(i.interesesMercado);
          this.interesesSector.set(i.interesesSector);
          this.avisoIntereses.set('perfil.interesesGuardados');
        },
        error: (e: unknown) => {
          this.guardandoIntereses.set(false);
          this.errorIntereses.set(errorDeAutenticacion(e).mensaje);
        },
      });
  }

  private aplicar(u: UsuarioMe): void {
    this.usuario.set(u);
    this.avatarActual.fijar(u.avatar);
    if (u.perfil) {
      this.nivel.set(u.perfil.nivelExperiencia);
      this.interesesMercado.set([...u.perfil.interesesMercado]);
      this.interesesSector.set([...u.perfil.interesesSector]);
    }
  }
}
