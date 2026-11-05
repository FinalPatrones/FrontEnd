import { TranslocoPipe } from '@jsverse/transloco';
import { Component, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { FocoLuz, Revelar } from '../../compartido/efectos';
import {
  Administracion,
  ROLES_INTERNOS,
  RolInterno,
  UsuarioAdmin,
} from '../../core/administracion';
import { errorDeAutenticacion } from '../../core/autenticacion';
import { esCorreo } from '../../core/validacion';

const TELEFONO_E164 = /^\+[1-9]\d{7,14}$/;
export const NUMERO_CERTIFICACION = /^[A-Za-z0-9-]{4,40}$/;

/** AAAA-MM-DD posterior a hoy (la certificación debe estar vigente). */
export function fechaFutura(valor: string, hoy = new Date()): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) {
    return false;
  }
  const local = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`;
  return valor > local;
}

/**
 * UI-ADM-02 · Alta de un usuario interno (HU-09, CU-26) con POST /api/admin/usuarios:
 * comisionista (con certificación), oficial de cumplimiento, junta directiva o
 * administrador. ms01 lo crea ACTIVO y sin contraseña: la persona la define desde
 * "¿Olvidaste tu contraseña?" (UI-PUB-07). Se usa en el panel de /admin/usuarios y
 * como página en /admin/usuarios/nuevo.
 */
@Component({
  selector: 'aud-nuevo-usuario',
  imports: [TranslocoPipe, FormsModule, FocoLuz, Revelar, RouterLink],
  template: `
    @if (pagina()) {
      <h1>{{ 'nuevoUsuario.titulo' | transloco }}</h1>
      <p class="texto-suave">
        <a routerLink="/admin/usuarios">{{ 'nuevoUsuario.volver' | transloco }}</a>
      </p>
    }
    <div class="formulario-card" audFocoLuz audRevelar>
      @if (!pagina()) {
        <h2>{{ 'nuevoUsuario.titulo' | transloco }}</h2>
      }
      @if (creado(); as c) {
        <div class="aviso aviso--exito" role="status">
          {{
            'nuevoUsuario.creado'
              | transloco: { nombre: c.nombre + ' ' + c.apellido, correo: c.correo }
          }}
        </div>
      }
      @if (error()) {
        <div class="aviso aviso--error" role="alert">{{ error()! | transloco }}</div>
      }
      <form (ngSubmit)="crear()">
        <div class="fila">
          <label class="campo">
            <span class="campo-etiqueta">{{ 'nuevoUsuario.nombre' | transloco }}</span>
            <input name="nombre" class="campo-input" [(ngModel)]="nombre" required maxlength="80" />
            @if (campo('nombre'); as m) {
              <span class="error-campo">{{ m | transloco }}</span>
            }
          </label>
          <label class="campo">
            <span class="campo-etiqueta">{{ 'nuevoUsuario.apellido' | transloco }}</span>
            <input
              name="apellido"
              class="campo-input"
              [(ngModel)]="apellido"
              required
              maxlength="80"
            />
            @if (campo('apellido'); as m) {
              <span class="error-campo">{{ m | transloco }}</span>
            }
          </label>
        </div>
        <label class="campo">
          <span class="campo-etiqueta">{{ 'nuevoUsuario.correo' | transloco }}</span>
          <input
            name="correo"
            type="email"
            class="campo-input"
            [(ngModel)]="correo"
            required
            [class.invalido]="correo() !== '' && !correoValido()"
          />
          @if (campo('correo'); as m) {
            <span class="error-campo">{{ m | transloco }}</span>
          }
        </label>
        <label class="campo">
          <span class="campo-etiqueta">{{ 'nuevoUsuario.telefono' | transloco }}</span>
          <input
            name="telefono"
            type="tel"
            class="campo-input"
            [(ngModel)]="telefono"
            placeholder="+573001234567"
            required
            [class.invalido]="telefono() !== '' && !telefonoValido()"
          />
          @if (telefono() !== '' && !telefonoValido()) {
            <span class="error-campo">{{ 'nuevoUsuario.errTelefono' | transloco }}</span>
          } @else if (campo('telefono'); as m) {
            <span class="error-campo">{{ m | transloco }}</span>
          }
        </label>
        <fieldset>
          <legend class="campo-etiqueta">{{ 'nuevoUsuario.roles' | transloco }}</legend>
          @for (r of roles; track r.codigo) {
            <label class="casilla">
              <input
                type="checkbox"
                [name]="'rol-' + r.codigo"
                [checked]="seleccion().includes(r.codigo)"
                (change)="alternar(r.codigo)"
              />
              {{ r.nombre | transloco }}
            </label>
          }
        </fieldset>
        @if (esComisionista()) {
          <fieldset>
            <legend class="campo-etiqueta">{{ 'nuevoUsuario.certificacion' | transloco }}</legend>
            <label class="campo">
              <span class="campo-etiqueta">{{ 'nuevoUsuario.numero' | transloco }}</span>
              <input
                name="certNumero"
                class="campo-input"
                [(ngModel)]="certNumero"
                placeholder="AMV-2026-001234"
                [class.invalido]="certNumero() !== '' && !numeroValido()"
              />
              @if (certNumero() !== '' && !numeroValido()) {
                <span class="error-campo">{{ 'nuevoUsuario.errNumero' | transloco }}</span>
              }
            </label>
            <label class="campo">
              <span class="campo-etiqueta">{{ 'nuevoUsuario.entidad' | transloco }}</span>
              <input
                name="certEntidad"
                class="campo-input"
                [(ngModel)]="certEntidad"
                [placeholder]="'nuevoUsuario.entidadEjemplo' | transloco"
              />
            </label>
            <label class="campo">
              <span class="campo-etiqueta">{{ 'nuevoUsuario.vigente' | transloco }}</span>
              <input
                name="certVigencia"
                type="date"
                class="campo-input"
                [(ngModel)]="certVigencia"
                [class.invalido]="certVigencia() !== '' && !vigenciaValida()"
              />
              @if (certVigencia() !== '' && !vigenciaValida()) {
                <span class="error-campo">{{ 'nuevoUsuario.errVigencia' | transloco }}</span>
              }
            </label>
          </fieldset>
        }
        <button
          class="boton boton--primario boton--completo"
          type="submit"
          [disabled]="enviando() || !listo()"
        >
          {{ (enviando() ? 'nuevoUsuario.creando' : 'nuevoUsuario.crear') | transloco }}
        </button>
      </form>
    </div>
  `,
  styles: `
    .formulario-card {
      background: rgb(17 37 31 / 58%);
      border: 1px solid var(--border-default);
      border-radius: 16px;
      padding: 20px;
      -webkit-backdrop-filter: blur(14px) saturate(140%);
      backdrop-filter: blur(14px) saturate(140%);
    }
    .formulario-card h2 {
      margin: 0 0 16px 0;
      font-size: 1.125rem;
    }
    form {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .fila {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
    }
    .campo {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .campo-etiqueta {
      color: var(--texto-suave);
      font-size: 0.875rem;
    }
    .campo-input {
      box-sizing: border-box;
      width: 100%;
      min-width: 0;
      padding: 8px 12px;
      background: rgb(8 21 18 / 55%);
      border: 1px solid var(--border-default);
      border-radius: 10px;
      color: var(--texto);
      font: inherit;
    }
    .campo-input:focus-visible {
      outline: none;
      border-color: var(--border-active);
      box-shadow: 0 0 0 3px var(--glow-green);
    }
    fieldset {
      display: grid;
      gap: 8px;
    }
    .boton--completo {
      width: 100%;
      margin-top: 8px;
    }
    @media (max-width: 480px) {
      .fila {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class NuevoUsuario {
  /** true en /admin/usuarios/nuevo (con título y enlace de vuelta). */
  readonly pagina = input(false);
  readonly alCrear = output<UsuarioAdmin>();

  private readonly administracion = inject(Administracion);
  protected readonly roles = ROLES_INTERNOS;

  protected readonly nombre = signal('');
  protected readonly apellido = signal('');
  protected readonly correo = signal('');
  protected readonly telefono = signal('');
  protected readonly seleccion = signal<RolInterno[]>(['COMISIONISTA']);
  protected readonly certNumero = signal('');
  protected readonly certEntidad = signal('');
  protected readonly certVigencia = signal('');

  protected readonly enviando = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly errores = signal<Record<string, string>>({});
  protected readonly creado = signal<UsuarioAdmin | null>(null);

  protected readonly correoValido = computed(() => esCorreo(this.correo().trim()));
  protected readonly telefonoValido = computed(() => TELEFONO_E164.test(this.telefono().trim()));
  protected readonly esComisionista = computed(() => this.seleccion().includes('COMISIONISTA'));
  protected readonly numeroValido = computed(() => NUMERO_CERTIFICACION.test(this.certNumero()));
  protected readonly vigenciaValida = computed(() => fechaFutura(this.certVigencia()));
  protected readonly listo = computed(
    () =>
      this.nombre().trim() !== '' &&
      this.apellido().trim() !== '' &&
      this.correoValido() &&
      this.telefonoValido() &&
      this.seleccion().length > 0 &&
      (!this.esComisionista() ||
        (this.numeroValido() && this.certEntidad().trim().length >= 2 && this.vigenciaValida())),
  );

  protected campo(nombre: string): string | null {
    return this.errores()[nombre] ?? null;
  }

  protected alternar(rol: RolInterno): void {
    this.seleccion.update((s) => (s.includes(rol) ? s.filter((r) => r !== rol) : [...s, rol]));
  }

  protected crear(): void {
    this.enviando.set(true);
    this.error.set(null);
    this.errores.set({});
    this.creado.set(null);
    this.administracion
      .crear({
        nombre: this.nombre().trim(),
        apellido: this.apellido().trim(),
        correo: this.correo().trim().toLowerCase(),
        telefono: this.telefono().trim(),
        roles: this.seleccion(),
        ...(this.esComisionista()
          ? {
              certificacion: {
                numero: this.certNumero().trim(),
                entidad: this.certEntidad().trim(),
                vigenteHasta: this.certVigencia(),
              },
            }
          : {}),
      })
      .subscribe({
        next: (usuario) => {
          this.enviando.set(false);
          this.creado.set(usuario);
          this.limpiar();
          this.alCrear.emit(usuario);
        },
        error: (e: unknown) => {
          this.enviando.set(false);
          const problema = errorDeAutenticacion(e);
          if (problema.estado === 400 && Object.keys(problema.campos).length > 0) {
            this.errores.set(problema.campos);
            const sueltos = Object.entries(problema.campos)
              .filter(([k]) => !['nombre', 'apellido', 'correo', 'telefono'].includes(k))
              .map(([k, v]) => `${k}: ${v}`);
            this.error.set(sueltos.length > 0 ? sueltos.join(' · ') : null);
          } else {
            this.error.set(problema.mensaje);
          }
        },
      });
  }

  private limpiar(): void {
    for (const s of [
      this.nombre,
      this.apellido,
      this.correo,
      this.telefono,
      this.certNumero,
      this.certEntidad,
      this.certVigencia,
    ]) {
      s.set('');
    }
    this.seleccion.set(['COMISIONISTA']);
  }
}
