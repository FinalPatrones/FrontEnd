import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Autenticacion, errorDeAutenticacion } from '../../core/autenticacion';

/** Las mismas reglas que valida ms01 (SolicitudRegistroDto). */
const TELEFONO_E164 = /^\+[1-9]\d{7,14}$/;
const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CONTRASENA = /^(?=.*[A-Za-z])(?=.*\d).{10,72}$/;

type Campo =
  'nombre' | 'apellido' | 'correo' | 'telefono' | 'contrasena' | 'confirmacion' | 'terminos';

/**
 * UI-PUB-02 · Registro (paso 1: datos personales y contraseña) contra
 * POST /api/auth/registro. Los pasos de intereses, notificaciones, comisionista y
 * Premium llegan cuando ms01, ms11 y ms12 los expongan.
 */
@Component({
  selector: 'aud-registro',
  imports: [FormsModule, RouterLink],
  template: `
    <section class="tarjeta formulario">
      <h1>Crear cuenta</h1>
      <p class="texto-suave">
        Datos personales y de acceso. Tu cuenta en el broker se abre al terminar.
      </p>
      @if (error()) {
        <div class="aviso aviso--error" role="alert">{{ error() }}</div>
      }
      <form (ngSubmit)="registrar()" novalidate>
        <div class="fila">
          <label>
            <span class="etiqueta">Nombre</span>
            <input
              name="nombre"
              [(ngModel)]="nombre"
              maxlength="80"
              autocomplete="given-name"
              [class.invalido]="mostrar('nombre')"
            />
            @if (mostrar('nombre')) {
              <span class="error-campo">{{ mensaje('nombre') }}</span>
            }
          </label>
          <label>
            <span class="etiqueta">Apellido</span>
            <input
              name="apellido"
              [(ngModel)]="apellido"
              maxlength="80"
              autocomplete="family-name"
              [class.invalido]="mostrar('apellido')"
            />
            @if (mostrar('apellido')) {
              <span class="error-campo">{{ mensaje('apellido') }}</span>
            }
          </label>
        </div>
        <label>
          <span class="etiqueta">Correo</span>
          <input
            name="correo"
            type="email"
            [(ngModel)]="correo"
            maxlength="254"
            autocomplete="email"
            [class.invalido]="mostrar('correo')"
          />
          @if (mostrar('correo')) {
            <span class="error-campo">{{ mensaje('correo') }}</span>
          }
        </label>
        <label>
          <span class="etiqueta">Celular (con indicativo)</span>
          <input
            name="telefono"
            type="tel"
            [(ngModel)]="telefono"
            placeholder="+573001234567"
            autocomplete="tel"
            [class.invalido]="mostrar('telefono')"
          />
          <span class="texto-suave"
            >Aquí recibirás el código de verificación al iniciar sesión.</span
          >
          @if (mostrar('telefono')) {
            <span class="error-campo">{{ mensaje('telefono') }}</span>
          }
        </label>
        <label>
          <span class="etiqueta">Contraseña</span>
          <input
            name="contrasena"
            type="password"
            [(ngModel)]="contrasena"
            autocomplete="new-password"
            [class.invalido]="mostrar('contrasena')"
          />
          <span class="texto-suave">Mínimo 10 caracteres, con letras y números.</span>
          @if (mostrar('contrasena')) {
            <span class="error-campo">{{ mensaje('contrasena') }}</span>
          }
        </label>
        <label>
          <span class="etiqueta">Confirmar contraseña</span>
          <input
            name="confirmacion"
            type="password"
            [(ngModel)]="confirmacion"
            autocomplete="new-password"
            [class.invalido]="mostrar('confirmacion')"
          />
          @if (mostrar('confirmacion')) {
            <span class="error-campo">{{ mensaje('confirmacion') }}</span>
          }
        </label>
        <label class="casilla">
          <input name="terminos" type="checkbox" [(ngModel)]="terminos" />
          Acepto los términos y el tratamiento de mis datos.
        </label>
        @if (mostrar('terminos')) {
          <span class="error-campo">{{ mensaje('terminos') }}</span>
        }
        <button class="boton boton--primario" type="submit" [disabled]="enviando()">
          {{ enviando() ? 'Creando cuenta…' : 'Crear cuenta' }}
        </button>
      </form>
      <p class="texto-suave">¿Ya tienes cuenta? <a routerLink="/login">Inicia sesión</a></p>
    </section>
  `,
})
export class Registro {
  private readonly autenticacion = inject(Autenticacion);
  private readonly router = inject(Router);

  protected readonly nombre = signal('');
  protected readonly apellido = signal('');
  protected readonly correo = signal('');
  protected readonly telefono = signal('');
  protected readonly contrasena = signal('');
  protected readonly confirmacion = signal('');
  protected readonly terminos = signal(false);

  protected readonly enviando = signal(false);
  protected readonly intentado = signal(false);
  protected readonly error = signal<string | null>(null);
  /** Errores por campo que devolvió ms01 (400). */
  private readonly errorServidor = signal<Partial<Record<Campo, string>>>({});

  /** Validación local, con los mismos criterios que ms01. */
  private readonly errores = computed<Partial<Record<Campo, string>>>(() => {
    const e: Partial<Record<Campo, string>> = {};
    if (!this.nombre().trim()) e.nombre = 'Escribe tu nombre.';
    if (!this.apellido().trim()) e.apellido = 'Escribe tu apellido.';
    if (!CORREO.test(this.correo().trim())) e.correo = 'Escribe un correo válido.';
    if (!TELEFONO_E164.test(this.telefono().trim()))
      e.telefono = 'Usa el formato internacional, por ejemplo +573001234567.';
    if (!CONTRASENA.test(this.contrasena()))
      e.contrasena = 'Debe tener entre 10 y 72 caracteres, con letras y números.';
    if (this.confirmacion() !== this.contrasena()) e.confirmacion = 'Las contraseñas no coinciden.';
    if (!this.terminos()) e.terminos = 'Debes aceptar los términos para continuar.';
    return e;
  });

  protected mostrar(campo: Campo): boolean {
    return (this.intentado() && !!this.errores()[campo]) || !!this.errorServidor()[campo];
  }

  protected mensaje(campo: Campo): string {
    return this.errores()[campo] ?? this.errorServidor()[campo] ?? '';
  }

  protected registrar(): void {
    this.intentado.set(true);
    this.error.set(null);
    this.errorServidor.set({});
    if (Object.keys(this.errores()).length > 0) {
      return;
    }
    this.enviando.set(true);
    this.autenticacion
      .registrar({
        nombre: this.nombre().trim(),
        apellido: this.apellido().trim(),
        correo: this.correo().trim().toLowerCase(),
        telefono: this.telefono().trim(),
        contrasena: this.contrasena(),
      })
      .subscribe({
        next: () => {
          this.enviando.set(false);
          this.router.navigate(['/login'], { queryParams: { registrado: '1' } });
        },
        error: (e: unknown) => {
          this.enviando.set(false);
          const problema = errorDeAutenticacion(e);
          this.errorServidor.set(problema.campos);
          this.error.set(
            problema.estado === 409
              ? 'Ya existe una cuenta con ese correo. ¿Quieres iniciar sesión?'
              : problema.estado === 400
                ? 'Revisa los datos marcados.'
                : problema.mensaje,
          );
        },
      });
  }
}
