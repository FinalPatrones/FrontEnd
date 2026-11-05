import { TranslocoPipe } from '@jsverse/transloco';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Autenticacion, contrasenaValida, errorDeAutenticacion } from '../core/autenticacion';
import { Cuenta } from '../core/cuenta';

/**
 * Cambio de contraseña con sesión (HU-11 CA2) contra PUT /api/usuarios/me/contrasena.
 * ms01 revoca todas las sesiones, incluida esta, así que al terminar se cierra la
 * sesión local (y la de las demás pestañas) y se vuelve al login.
 */
@Component({
  selector: 'aud-cambio-contrasena',
  imports: [TranslocoPipe, FormsModule],
  template: `
    <form class="campos formulario-interno" (ngSubmit)="cambiar()">
      @if (error()) {
        <div class="aviso aviso--error" role="alert">{{ error()! | transloco }}</div>
      }
      <label>
        <span class="etiqueta">{{ 'cambioContrasena.actual' | transloco }}</span>
        <input
          name="contrasenaActual"
          type="password"
          [(ngModel)]="actual"
          required
          autocomplete="current-password"
          [class.invalido]="!!errores()['contrasenaActual']"
        />
        @if (errores()['contrasenaActual']; as m) {
          <span class="error-campo">{{ m | transloco }}</span>
        }
      </label>
      <label>
        <span class="etiqueta">{{ 'cambioContrasena.nueva' | transloco }}</span>
        <input
          name="contrasenaNueva"
          type="password"
          [(ngModel)]="nueva"
          required
          autocomplete="new-password"
          [class.invalido]="!!errorNueva()"
        />
        @if (errorNueva(); as m) {
          <span class="error-campo">{{ m | transloco }}</span>
        } @else {
          <span class="texto-suave">{{ 'recuperar.reglas' | transloco }}</span>
        }
      </label>
      <label>
        <span class="etiqueta">{{ 'cambioContrasena.repite' | transloco }}</span>
        <input
          name="confirmacion"
          type="password"
          [(ngModel)]="confirmacion"
          required
          autocomplete="new-password"
          [class.invalido]="confirmacion() !== '' && confirmacion() !== nueva()"
        />
        @if (confirmacion() !== '' && confirmacion() !== nueva()) {
          <span class="error-campo">{{ 'registro.err.confirmacion' | transloco }}</span>
        }
      </label>
      <p class="texto-suave">{{ 'cambioContrasena.cierre' | transloco }}</p>
      <button class="boton boton--primario" type="submit" [disabled]="enviando() || !listo()">
        {{ (enviando() ? 'recuperar.guardando' : 'cambioContrasena.cambiar') | transloco }}
      </button>
    </form>
  `,
  styles: `
    .formulario-interno {
      display: grid;
      gap: 14px;
      max-width: 420px;
    }
    label {
      display: grid;
      gap: 6px;
    }
  `,
})
export class CambioContrasena {
  private readonly cuenta = inject(Cuenta);
  private readonly autenticacion = inject(Autenticacion);
  private readonly router = inject(Router);

  protected readonly actual = signal('');
  protected readonly nueva = signal('');
  protected readonly confirmacion = signal('');
  protected readonly enviando = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly errores = signal<Record<string, string>>({});

  protected readonly errorNueva = computed(() => {
    const valor = this.nueva();
    if (valor !== '' && !contrasenaValida(valor)) {
      return 'registro.err.contrasena';
    }
    if (valor !== '' && valor === this.actual()) {
      return 'cambioContrasena.distinta';
    }
    return this.errores()['contrasenaNueva'] ?? null;
  });
  protected readonly listo = computed(
    () =>
      this.actual() !== '' &&
      contrasenaValida(this.nueva()) &&
      this.nueva() !== this.actual() &&
      this.confirmacion() === this.nueva(),
  );

  protected cambiar(): void {
    this.enviando.set(true);
    this.error.set(null);
    this.errores.set({});
    this.cuenta.cambiarContrasena(this.actual(), this.nueva()).subscribe({
      next: () => {
        this.enviando.set(false);
        this.autenticacion.avisarCierre();
        this.router.navigate(['/login'], { queryParams: { aviso: 'contrasena' } });
      },
      error: (e: unknown) => {
        this.enviando.set(false);
        const problema = errorDeAutenticacion(e);
        if (problema.estado === 400 && Object.keys(problema.campos).length > 0) {
          this.errores.set(problema.campos);
        } else {
          this.error.set(problema.mensaje);
        }
      },
    });
  }
}
