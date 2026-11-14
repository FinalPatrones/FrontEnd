import { AvatarUsuarioComponent } from '../../compartido/avatar-usuario';
import { TranslocoPipe } from '@jsverse/transloco';
import { Fecha, Lista } from '../../compartido/formato';
import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import { CambioContrasena } from '../../compartido/cambio-contrasena';
import { Revelar } from '../../compartido/efectos';
import { PestanasPerfil } from '../../compartido/pestanas-perfil';
import { Autenticacion, errorDeAutenticacion } from '../../core/autenticacion';
import { CANAL_POR_DEFECTO, NOMBRE_CANAL } from '../../core/canales';
import { Cuenta, ESTADOS_USUARIO, NOMBRES_ROL, UsuarioMe, nombreDe } from '../../core/cuenta';

/**
 * UI-INV-25 · Seguridad y sesión (HU-11, RF-38, CU-24): cambiar la contraseña y
 * cerrar sesión (POST /api/auth/logout). Los roles internos no tienen las pantallas
 * de perfil del inversionista, así que la usan como "Mi cuenta" (`conDatos`), con
 * sus datos de GET /api/usuarios/me arriba.
 */
@Component({
  selector: 'aud-seguridad',
  imports: [
    AvatarUsuarioComponent,
    TranslocoPipe,
    CambioContrasena,
    Fecha,
    Lista,
    PestanasPerfil,
    Revelar,
  ],
  template: `
    <span class="etiqueta">{{
      conDatos() ? ('seguridad.miCuenta' | transloco) : 'UI-INV-25'
    }}</span>
    <h1>{{ (conDatos() ? 'seguridad.miCuenta' : 'seguridad.titulo') | transloco }}</h1>
    @if (!conDatos()) {
      <aud-pestanas-perfil />
    }

    @if (conDatos()) {
      <section class="tarjeta" audRevelar>
        <h2>{{ 'seguridad.datos' | transloco }}</h2>
        @if (error()) {
          <div class="aviso aviso--error" role="alert">{{ error()! | transloco }}</div>
        } @else if (usuario(); as u) {
          <div class="identidad">
            <aud-avatar
              [usuarioId]="u.id"
              [avatar]="u.avatar"
              [nombre]="u.nombre + ' ' + u.apellido"
              [tamano]="72"
            />
            <div>
              <strong>{{ u.nombre }} {{ u.apellido }}</strong>
              <span class="texto-suave">{{ u.correo }}</span>
            </div>
          </div>
          <dl class="datos">
            <dt>{{ 'seguridad.nombre' | transloco }}</dt>
            <dd>{{ u.nombre }} {{ u.apellido }}</dd>
            <dt>{{ 'seguridad.correo' | transloco }}</dt>
            <dd>{{ u.correo }}</dd>
            <dt>{{ 'seguridad.telefono' | transloco }}</dt>
            <dd>{{ u.telefono }}</dd>
            <dt>{{ 'seguridad.roles' | transloco }}</dt>
            <dd>{{ roles() | lista }}</dd>
            <dt>{{ 'seguridad.estado' | transloco }}</dt>
            <dd>{{ estado() | transloco }}</dd>
            <dt>{{ 'seguridad.desde' | transloco }}</dt>
            <dd>{{ u.creadoEn | fecha: 'longDate' }}</dd>
          </dl>
          <p class="texto-suave">{{ 'seguridad.corregir' | transloco }}</p>
        } @else {
          <p class="texto-suave" role="status">{{ 'seguridad.cargando' | transloco }}</p>
        }
      </section>
    }

    <section class="tarjeta" audRevelar>
      <h2>{{ 'seguridad.contrasena' | transloco }}</h2>
      <aud-cambio-contrasena />
    </section>

    <section class="tarjeta" audRevelar>
      <h2>{{ 'seguridad.segundoFactor' | transloco }}</h2>
      <p>
        {{ 'seguridad.cadaInicio' | transloco }}
        <strong>{{ canalMfa | transloco }}</strong
        >.
      </p>
      <p class="texto-suave">
        {{ 'seguridad.otroCanal' | transloco }}
      </p>
    </section>

    <section class="tarjeta" audRevelar>
      <h2>{{ 'seguridad.sesion' | transloco }}</h2>
      <p class="texto-suave">
        {{ 'seguridad.cierraSesion' | transloco }}
      </p>
      <button class="boton" type="button" (click)="salir()" [disabled]="saliendo()">
        {{ (saliendo() ? 'seguridad.cerrando' : 'seguridad.cerrar') | transloco }}
      </button>
    </section>
  `,
  styles: `
    section {
      margin-top: 20px;
    }
    h2 {
      margin-bottom: 12px;
    }
    .identidad {
      display: flex;
      align-items: center;
      gap: 16px;
      margin-bottom: 16px;
    }
    .identidad div {
      display: grid;
      gap: 2px;
      min-width: 0;
      overflow-wrap: anywhere;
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
  `,
})
export class Seguridad implements OnInit {
  /** Mostrar los datos del usuario (roles internos, ruta `perfil` de su división). */
  readonly conDatos = input(false);

  private readonly cuenta = inject(Cuenta);
  private readonly autenticacion = inject(Autenticacion);
  private readonly router = inject(Router);

  protected readonly usuario = signal<UsuarioMe | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly saliendo = signal(false);
  protected readonly canalMfa = NOMBRE_CANAL[CANAL_POR_DEFECTO];

  /** Claves de traducción de los roles. */
  protected readonly roles = computed(() =>
    (this.usuario()?.roles ?? []).map((r) => NOMBRES_ROL[r] ?? r),
  );
  protected readonly estado = computed(() => nombreDe(ESTADOS_USUARIO, this.usuario()?.estado));

  ngOnInit(): void {
    if (this.conDatos()) {
      this.cuenta.yo().subscribe({
        next: (u) => this.usuario.set(u),
        error: (e: unknown) => this.error.set(errorDeAutenticacion(e).mensaje),
      });
    }
  }

  protected salir(): void {
    this.saliendo.set(true);
    this.autenticacion
      .cerrarSesion()
      .subscribe(() => this.router.navigate(['/login'], { queryParams: { aviso: 'salida' } }));
  }
}
