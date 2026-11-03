import { DatePipe } from '@angular/common';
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
  imports: [CambioContrasena, DatePipe, PestanasPerfil, Revelar],
  template: `
    <span class="etiqueta">{{ conDatos() ? 'Mi cuenta' : 'UI-INV-25' }}</span>
    <h1>{{ conDatos() ? 'Mi cuenta' : 'Seguridad y sesión' }}</h1>
    @if (!conDatos()) {
      <aud-pestanas-perfil />
    }

    @if (conDatos()) {
      <section class="tarjeta" audRevelar>
        <h2>Datos</h2>
        @if (error()) {
          <div class="aviso aviso--error" role="alert">{{ error() }}</div>
        } @else if (usuario(); as u) {
          <dl class="datos">
            <dt>Nombre</dt>
            <dd>{{ u.nombre }} {{ u.apellido }}</dd>
            <dt>Correo</dt>
            <dd>{{ u.correo }}</dd>
            <dt>Teléfono</dt>
            <dd>{{ u.telefono }}</dd>
            <dt>Roles</dt>
            <dd>{{ roles() }}</dd>
            <dt>Estado</dt>
            <dd>{{ estado() }}</dd>
            <dt>Desde</dt>
            <dd>{{ u.creadoEn | date: 'longDate' }}</dd>
          </dl>
          <p class="texto-suave">Para corregir tus datos, comunícate con un administrador.</p>
        } @else {
          <p class="texto-suave" role="status">Cargando…</p>
        }
      </section>
    }

    <section class="tarjeta" audRevelar>
      <h2>Contraseña</h2>
      <aud-cambio-contrasena />
    </section>

    <section class="tarjeta" audRevelar>
      <h2>Segundo factor</h2>
      <p>
        Cada inicio de sesión pide un código que te enviamos por
        <strong>{{ canalMfa }}</strong
        >.
      </p>
      <p class="texto-suave">
        Elegir otro canal (SMS o WhatsApp) llegará cuando el proveedor de mensajes salga del modo de
        prueba.
      </p>
    </section>

    <section class="tarjeta" audRevelar>
      <h2>Sesión</h2>
      <p class="texto-suave">
        Cierra la sesión en este navegador. Si crees que alguien más entró a tu cuenta, cambia la
        contraseña: eso cierra todas las sesiones.
      </p>
      <button class="boton" type="button" (click)="salir()" [disabled]="saliendo()">
        {{ saliendo() ? 'Cerrando…' : 'Cerrar sesión' }}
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

  protected readonly roles = computed(() =>
    (this.usuario()?.roles ?? []).map((r) => NOMBRES_ROL[r] ?? r).join(', '),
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
