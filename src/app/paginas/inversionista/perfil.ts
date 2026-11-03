import { DatePipe } from '@angular/common';
import { Component, OnInit, WritableSignal, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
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
 * teléfono con código (HU-13 CA3) y la corrección de datos del bróker aún no existen
 * en ms01. El nivel bursátil y los intereses sí se guardan.
 */
@Component({
  selector: 'aud-perfil',
  imports: [DatePipe, FormsModule, PestanasPerfil, Revelar, RouterLink],
  template: `
    <span class="etiqueta">UI-INV-22</span>
    <h1>Perfil</h1>
    <aud-pestanas-perfil />

    @if (errorCarga()) {
      <div class="aviso aviso--error" role="alert">{{ errorCarga() }}</div>
    } @else if (usuario(); as u) {
      <div class="rejilla">
        <section class="tarjeta" audRevelar>
          <h2>Datos personales</h2>
          <dl class="datos">
            <dt>Nombre</dt>
            <dd>{{ u.nombre }} {{ u.apellido }}</dd>
            <dt>Correo</dt>
            <dd>{{ u.correo }}</dd>
            <dt>Teléfono</dt>
            <dd>{{ u.telefono }}</dd>
            <dt>Estado</dt>
            <dd>{{ estado() }}</dd>
            <dt>Plan</dt>
            <dd>
              @if (u.premium) {
                Premium
                @if (u.perfil?.premiumHasta) {
                  hasta {{ u.perfil?.premiumHasta | date: 'longDate' }}
                }
              } @else {
                Básico · <a routerLink="/app/premium">Conocer Premium</a>
              }
            </dd>
            <dt>Cliente desde</dt>
            <dd>{{ u.creadoEn | date: 'longDate' }}</dd>
          </dl>
          <p class="texto-suave">
            El cambio de correo o teléfono (con un código en el contacto nuevo) y la corrección de
            los datos enviados al bróker llegarán en una próxima versión.
          </p>
        </section>

        <section class="tarjeta" audRevelar>
          <h2>Cuenta en el bróker</h2>
          <p>
            <strong>{{ fase().titulo }}</strong>
          </p>
          <p class="texto-suave">{{ fase().detalle }}</p>
          <a class="boton boton--texto" routerLink="/registro/estado">Ver el estado</a>
        </section>
      </div>

      <section class="tarjeta" audRevelar>
        <h2>Experiencia en bolsa</h2>
        @if (avisoNivel()) {
          <div class="aviso aviso--exito" role="status">{{ avisoNivel() }}</div>
        }
        @if (errorNivel()) {
          <div class="aviso aviso--error" role="alert">{{ errorNivel() }}</div>
        }
        <form class="campos en-linea" (ngSubmit)="guardarNivel()">
          <select name="nivel" [(ngModel)]="nivel" aria-label="Nivel de experiencia">
            @for (n of niveles; track n.codigo) {
              <option [value]="n.codigo">{{ n.nombre }}</option>
            }
          </select>
          <button
            class="boton boton--primario"
            type="submit"
            [disabled]="guardandoNivel() || nivel() === u.perfil?.nivelExperiencia"
          >
            {{ guardandoNivel() ? 'Guardando…' : 'Guardar' }}
          </button>
        </form>
      </section>

      <section class="tarjeta" audRevelar>
        <h2>Intereses</h2>
        <p class="texto-suave">
          Con ellos armamos tu inicio y elegimos qué noticias y alertas mostrarte.
        </p>
        @if (avisoIntereses()) {
          <div class="aviso aviso--exito" role="status">{{ avisoIntereses() }}</div>
        }
        @if (errorIntereses()) {
          <div class="aviso aviso--error" role="alert">{{ errorIntereses() }}</div>
        }
        <form class="campos" (ngSubmit)="guardarIntereses()">
          <fieldset>
            <legend>Mercados</legend>
            <div class="opciones opciones--rejilla">
              @for (m of mercados; track m.codigo) {
                <label class="casilla">
                  <input
                    type="checkbox"
                    [name]="'mercado-' + m.codigo"
                    [checked]="interesesMercado().includes(m.codigo)"
                    (change)="alternar(interesesMercado, m.codigo)"
                  />
                  {{ m.nombre }}
                </label>
              }
            </div>
          </fieldset>
          <fieldset>
            <legend>Sectores (al menos uno)</legend>
            <div class="opciones opciones--rejilla">
              @for (s of sectores; track s.codigo) {
                <label class="casilla">
                  <input
                    type="checkbox"
                    [name]="'sector-' + s.codigo"
                    [checked]="interesesSector().includes(s.codigo)"
                    (change)="alternar(interesesSector, s.codigo)"
                  />
                  {{ s.nombre }}
                </label>
              }
            </div>
            @if (interesesSector().length === 0) {
              <span class="error-campo">Elige al menos un sector.</span>
            }
          </fieldset>
          <button
            class="boton boton--primario"
            type="submit"
            [disabled]="guardandoIntereses() || !interesesValidos()"
          >
            {{ guardandoIntereses() ? 'Guardando…' : 'Guardar intereses' }}
          </button>
        </form>
      </section>
    } @else {
      <p class="texto-suave" role="status">Cargando tu perfil…</p>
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

  protected readonly niveles = NIVELES_EXPERIENCIA;
  protected readonly mercados = MERCADOS;
  protected readonly sectores = SECTORES;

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
        this.avisoNivel.set('Guardamos tu nivel de experiencia.');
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
          this.avisoIntereses.set('Guardamos tus intereses.');
        },
        error: (e: unknown) => {
          this.guardandoIntereses.set(false);
          this.errorIntereses.set(errorDeAutenticacion(e).mensaje);
        },
      });
  }

  private aplicar(u: UsuarioMe): void {
    this.usuario.set(u);
    if (u.perfil) {
      this.nivel.set(u.perfil.nivelExperiencia);
      this.interesesMercado.set([...u.perfil.interesesMercado]);
      this.interesesSector.set([...u.perfil.interesesSector]);
    }
  }
}
