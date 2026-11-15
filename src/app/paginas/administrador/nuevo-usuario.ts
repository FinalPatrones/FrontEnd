import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { Component, computed, inject, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CampoTelefono } from '../../compartido/campo-telefono';
import { Revelar } from '../../compartido/efectos';
import { FORMULARIO } from '../../compartido/formulario';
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
 * "¿Olvidó su contraseña?" (UI-PUB-07). Se usa en el panel de /admin/usuarios y
 * como página en /admin/usuarios/nuevo.
 */
@Component({
  selector: 'aud-nuevo-usuario',
  imports: [TranslocoPipe, CampoTelefono, Revelar, RouterLink, ...FORMULARIO],
  template: `
    @if (pagina()) {
      <h1>{{ 'nuevoUsuario.titulo' | transloco }}</h1>
      <p class="texto-suave">
        <a routerLink="/admin/usuarios">{{ 'nuevoUsuario.volver' | transloco }}</a>
      </p>
    }
    <div [class.formulario-card]="!enModal()" audRevelar>
      @if (!pagina() && !enModal()) {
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
      <form (submit)="$event.preventDefault(); crear()" novalidate>
        <div class="fila">
          <aud-campo
            para="nu-nombre"
            [etiqueta]="'nuevoUsuario.nombre' | transloco"
            [error]="mensaje('nombre')"
            [requerido]="true"
          >
            <aud-texto
              id="nu-nombre"
              nombre="nombre"
              [(valor)]="nombre"
              [maximo]="80"
              autocompletar="given-name"
              [invalido]="!!mensaje('nombre')"
            />
          </aud-campo>
          <aud-campo
            para="nu-apellido"
            [etiqueta]="'nuevoUsuario.apellido' | transloco"
            [error]="mensaje('apellido')"
            [requerido]="true"
          >
            <aud-texto
              id="nu-apellido"
              nombre="apellido"
              [(valor)]="apellido"
              [maximo]="80"
              autocompletar="family-name"
              [invalido]="!!mensaje('apellido')"
            />
          </aud-campo>
        </div>
        <aud-campo
          para="nu-correo"
          [etiqueta]="'nuevoUsuario.correo' | transloco"
          [error]="mensaje('correo')"
          [requerido]="true"
        >
          <aud-texto
            id="nu-correo"
            nombre="correo"
            tipo="email"
            [(valor)]="correo"
            autocompletar="email"
            [invalido]="!!mensaje('correo')"
          />
        </aud-campo>
        <aud-campo
          para="nu-telefono"
          [etiqueta]="'nuevoUsuario.telefono' | transloco"
          [error]="mensaje('telefono')"
          [requerido]="true"
        >
          <aud-campo-telefono
            idEntrada="nu-telefono"
            nombre="telefono"
            [(valor)]="telefono"
            [invalido]="!!mensaje('telefono')"
          />
        </aud-campo>
        <fieldset>
          <legend>{{ 'nuevoUsuario.roles' | transloco }}</legend>
          <div class="roles">
            @for (r of roles; track r.codigo) {
              <aud-casilla
                [id]="'rol-' + r.codigo"
                [marcado]="seleccion().includes(r.codigo)"
                (cambio)="alternar(r.codigo)"
              >
                {{ r.nombre | transloco }}
              </aud-casilla>
            }
          </div>
          @if (mensaje('roles'); as m) {
            <p class="error-campo" role="alert">{{ m }}</p>
          }
        </fieldset>
        @if (esComisionista()) {
          <fieldset>
            <legend>{{ 'nuevoUsuario.certificacion' | transloco }}</legend>
            <div class="fila">
              <aud-campo
                para="nu-cert-numero"
                [etiqueta]="'nuevoUsuario.numero' | transloco"
                [error]="mensaje('certNumero')"
                [requerido]="true"
              >
                <aud-texto
                  id="nu-cert-numero"
                  nombre="certNumero"
                  [(valor)]="certNumero"
                  placeholder="AMV-2026-001234"
                  [mayusculas]="true"
                  [invalido]="!!mensaje('certNumero')"
                />
              </aud-campo>
              <aud-campo
                para="nu-cert-entidad"
                [etiqueta]="'nuevoUsuario.entidad' | transloco"
                [error]="mensaje('certEntidad')"
                [requerido]="true"
              >
                <aud-texto
                  id="nu-cert-entidad"
                  nombre="certEntidad"
                  [(valor)]="certEntidad"
                  [placeholder]="'nuevoUsuario.entidadEjemplo' | transloco"
                  [invalido]="!!mensaje('certEntidad')"
                />
              </aud-campo>
            </div>
            <aud-campo
              para="nu-cert-vigencia"
              [etiqueta]="'nuevoUsuario.vigente' | transloco"
              [error]="mensaje('certVigencia')"
              [requerido]="true"
            >
              <aud-fecha
                id="nu-cert-vigencia"
                [(valor)]="certVigencia"
                [min]="manana"
                [invalido]="!!mensaje('certVigencia')"
              />
            </aud-campo>
          </fieldset>
        }
        <p class="texto-suave nota">{{ 'nuevoUsuario.notaContrasena' | transloco }}</p>
        <button class="boton boton--primario boton--completo" type="submit" [disabled]="enviando()">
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
  /** Dentro del modal de /admin/usuarios: sin tarjeta ni título propio. */
  readonly enModal = input(false);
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

  /** AAAA-MM-DD de mañana: la certificación debe estar vigente. */
  protected readonly manana = (() => {
    const d = new Date(Date.now() + 86_400_000);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  })();

  protected readonly enviando = signal(false);
  /** Se intentó crear: desde ahí se muestra lo que falta en cada campo. */
  protected readonly intentado = signal(false);
  private readonly transloco = inject(TranslocoService);
  protected readonly error = signal<string | null>(null);
  protected readonly errores = signal<Record<string, string>>({});
  protected readonly creado = signal<UsuarioAdmin | null>(null);

  protected readonly correoValido = computed(() => esCorreo(this.correo().trim()));
  protected readonly telefonoValido = computed(() => TELEFONO_E164.test(this.telefono().trim()));
  protected readonly esComisionista = computed(() => this.seleccion().includes('COMISIONISTA'));
  protected readonly numeroValido = computed(() => NUMERO_CERTIFICACION.test(this.certNumero()));
  protected readonly vigenciaValida = computed(() => fechaFutura(this.certVigencia()));
  /** Lo que falta en cada campo (claves i18n), antes de enviar. */
  protected readonly faltantes = computed<Record<string, string | null>>(() => ({
    nombre: this.nombre().trim() === '' ? 'nuevoUsuario.errNombre' : null,
    apellido: this.apellido().trim() === '' ? 'nuevoUsuario.errApellido' : null,
    correo: this.correoValido() ? null : 'nuevoUsuario.errCorreo',
    telefono: this.telefonoValido() ? null : 'nuevoUsuario.errTelefono',
    roles: this.seleccion().length > 0 ? null : 'nuevoUsuario.errRoles',
    certNumero: this.esComisionista() && !this.numeroValido() ? 'nuevoUsuario.errNumero' : null,
    certEntidad:
      this.esComisionista() && this.certEntidad().trim().length < 2
        ? 'nuevoUsuario.errEntidad'
        : null,
    certVigencia:
      this.esComisionista() && !this.vigenciaValida() ? 'nuevoUsuario.errVigencia' : null,
  }));
  protected readonly listo = computed(() =>
    Object.values(this.faltantes()).every((f) => f === null),
  );

  /** Error del campo: el de ms01 (400) o, tras intentar crear, lo que falta. */
  protected mensaje(nombre: string): string | null {
    const servidor = this.errores()[nombre];
    if (servidor) {
      return servidor;
    }
    const local = this.intentado() ? this.faltantes()[nombre] : null;
    return local ? this.transloco.translate(local) : null;
  }

  protected alternar(rol: RolInterno): void {
    this.seleccion.update((s) => (s.includes(rol) ? s.filter((r) => r !== rol) : [...s, rol]));
  }

  protected crear(): void {
    this.intentado.set(true);
    this.creado.set(null);
    if (!this.listo()) {
      return;
    }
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
          this.intentado.set(false);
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
