import { DatePipe } from '@angular/common';
import {
  Component,
  OnDestroy,
  OnInit,
  WritableSignal,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Observable } from 'rxjs';
import { FocoLuz, Revelar } from '../../compartido/efectos';
import {
  Administracion,
  ESTADOS_ASIGNABLES,
  EstadoAsignable,
  PaginaUsuarios,
  ROLES_INTERNOS,
  RolInterno,
  UsuarioAdmin,
} from '../../core/administracion';
import { errorDeAutenticacion } from '../../core/autenticacion';
import { ESTADOS_USUARIO, NOMBRES_ROL, nombreDe } from '../../core/cuenta';
import { Sesion } from '../../core/sesion';
import { NUMERO_CERTIFICACION, NuevoUsuario, fechaFutura } from './nuevo-usuario';

const TAMANO_PAGINA = 20;
const ESPERA_BUSQUEDA_MS = 300;

type Modo = 'roles' | 'estado';

/**
 * UI-ADM-02 · Usuarios internos y roles (HU-09, RF-40, CU-26) contra
 * /api/admin/usuarios de ms01: listado paginado con filtros (texto, rol, estado),
 * alta de usuarios internos, cambio de roles (con la certificación del comisionista)
 * y de estado con motivo. ms01 impide quitar el rol o desactivar al último
 * administrador habilitado y a uno mismo (409); el mensaje se muestra tal cual.
 */
@Component({
  selector: 'aud-usuarios-administrador',
  imports: [DatePipe, FormsModule, RouterLink, FocoLuz, NuevoUsuario, Revelar],
  template: `
    <div class="cabecera" audRevelar>
      <div class="cabecera-izq">
        <h1>Usuarios internos y roles</h1>
      </div>
      <a class="boton boton--texto" routerLink="/admin/usuarios/nuevo">Abrir el alta en página</a>
    </div>

    <div class="filtros" audRevelar>
      <input
        class="filtro-input"
        type="search"
        name="texto"
        placeholder="Nombre o correo"
        aria-label="Buscar por nombre o correo"
        [ngModel]="texto()"
        (ngModelChange)="buscar($event)"
      />
      <select
        class="filtro-select"
        name="rol"
        aria-label="Filtrar por rol"
        [ngModel]="rol()"
        (ngModelChange)="filtrar(rol, $event)"
      >
        <option value="">Todos los roles</option>
        @for (r of rolesFiltro; track r.codigo) {
          <option [value]="r.codigo">{{ r.nombre }}</option>
        }
      </select>
      <select
        class="filtro-select"
        name="estado"
        aria-label="Filtrar por estado"
        [ngModel]="estado()"
        (ngModelChange)="filtrar(estado, $event)"
      >
        <option value="">Todos los estados</option>
        @for (e of estadosFiltro; track e.codigo) {
          <option [value]="e.codigo">{{ e.nombre }}</option>
        }
      </select>
    </div>

    <div class="contenido-grid" audRevelar>
      <section class="tabla-seccion">
        @if (errorLista()) {
          <div class="aviso aviso--error" role="alert">{{ errorLista() }}</div>
        }
        <div class="tabla-contenedor">
          <table class="tabla">
            <thead>
              <tr>
                <th>Usuario</th>
                <th>Rol</th>
                <th>Estado</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              @for (usuario of pagina()?.contenido ?? []; track usuario.id) {
                <tr [class.seleccionado]="seleccionado()?.id === usuario.id">
                  <td>
                    <div class="usuario-info">
                      <div class="usuario-nombre">
                        {{ usuario.nombre }} {{ usuario.apellido }}
                        @if (usuario.id === miId()) {
                          <span class="texto-suave">(tú)</span>
                        }
                      </div>
                      <div class="usuario-correo texto-suave">{{ usuario.correo }}</div>
                    </div>
                  </td>
                  <td>{{ nombresRoles(usuario.roles) }}</td>
                  <td>
                    <span
                      class="estado-badge"
                      [class.estado-badge--activo]="usuario.estado === 'ACTIVO'"
                      [class.estado-badge--inactivo]="usuario.estado !== 'ACTIVO'"
                    >
                      {{ nombreEstado(usuario.estado) }}
                    </span>
                  </td>
                  <td>
                    @if (usuario.estado === 'PENDIENTE_VERIFICACION') {
                      <span class="texto-suave">Sin verificar</span>
                    } @else {
                      <div class="acciones-grupo">
                        <button
                          class="boton boton--texto"
                          type="button"
                          (click)="abrir(usuario, 'roles')"
                        >
                          Cambiar rol
                        </button>
                        <button
                          class="boton boton--texto"
                          type="button"
                          (click)="abrir(usuario, 'estado')"
                        >
                          {{ usuario.estado === 'ACTIVO' ? 'Desactivar' : 'Cambiar estado' }}
                        </button>
                      </div>
                    }
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="4" class="texto-suave">
                    {{ cargando() ? 'Cargando…' : 'No hay usuarios con esos filtros.' }}
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        @if (pagina(); as p) {
          <div class="paginacion">
            <span class="texto-suave">
              {{ p.total === 0 ? 0 : p.pagina * p.tamano + 1 }}–{{
                p.pagina * p.tamano + p.contenido.length
              }}
              de {{ p.total }}
            </span>
            <div class="acciones-grupo">
              <button
                class="boton boton--texto"
                type="button"
                [disabled]="p.pagina === 0 || cargando()"
                (click)="irA(p.pagina - 1)"
              >
                Anterior
              </button>
              <button
                class="boton boton--texto"
                type="button"
                [disabled]="(p.pagina + 1) * p.tamano >= p.total || cargando()"
                (click)="irA(p.pagina + 1)"
              >
                Siguiente
              </button>
            </div>
          </div>
        }
        <div class="aviso-restriccion">No puedes desactivar al último administrador activo.</div>
      </section>

      <aside class="formulario-seccion">
        @if (seleccionado(); as u) {
          <div class="formulario-card" audFocoLuz>
            <h2>{{ modo() === 'roles' ? 'Roles de' : 'Estado de' }} {{ u.nombre }}</h2>
            <p class="texto-suave">
              {{ u.correo }} · desde {{ u.creadoEn | date: 'mediumDate' }}
              @if (u.estadoCambiadoEn) {
                · estado cambiado el {{ u.estadoCambiadoEn | date: 'mediumDate' }}
              }
            </p>
            @if (errorEdicion()) {
              <div class="aviso aviso--error" role="alert">{{ errorEdicion() }}</div>
            }
            @if (modo() === 'roles') {
              <form (ngSubmit)="guardarRoles()">
                @if (u.roles.includes('INVERSIONISTA')) {
                  <label class="casilla">
                    <input type="checkbox" checked disabled /> Inversionista (nace con el registro)
                  </label>
                }
                @for (r of rolesInternos; track r.codigo) {
                  <label class="casilla">
                    <input
                      type="checkbox"
                      [name]="'editar-' + r.codigo"
                      [checked]="rolesEdicion().includes(r.codigo)"
                      (change)="alternarRol(r.codigo)"
                    />
                    {{ r.nombre }}
                  </label>
                }
                @if (rolesEdicion().includes('COMISIONISTA')) {
                  <label class="campo">
                    <span class="campo-etiqueta">Número de certificación</span>
                    <input
                      name="certNumero"
                      class="campo-input"
                      [(ngModel)]="certNumero"
                      placeholder="AMV-2026-001234"
                    />
                  </label>
                  <label class="campo">
                    <span class="campo-etiqueta">Entidad</span>
                    <input name="certEntidad" class="campo-input" [(ngModel)]="certEntidad" />
                  </label>
                  <label class="campo">
                    <span class="campo-etiqueta">Vigente hasta</span>
                    <input
                      name="certVigencia"
                      type="date"
                      class="campo-input"
                      [(ngModel)]="certVigencia"
                    />
                  </label>
                  @if (!certificacionValida()) {
                    <span class="error-campo">
                      El comisionista necesita una certificación vigente (número de 4 a 40
                      caracteres, entidad y fecha futura).
                    </span>
                  }
                }
                <p class="texto-suave">
                  Sus sesiones abiertas tomarán los roles nuevos al renovarse.
                </p>
                <div class="acciones-grupo">
                  <button
                    class="boton boton--primario"
                    type="submit"
                    [disabled]="guardando() || !rolesValidos()"
                  >
                    {{ guardando() ? 'Guardando…' : 'Guardar roles' }}
                  </button>
                  <button class="boton boton--texto" type="button" (click)="cerrarEdicion()">
                    Cancelar
                  </button>
                </div>
              </form>
            } @else {
              <form (ngSubmit)="guardarEstado()">
                <label class="campo">
                  <span class="campo-etiqueta">Estado nuevo</span>
                  <select name="estadoNuevo" class="campo-select" [(ngModel)]="estadoNuevo">
                    @for (e of estadosAsignables; track e.codigo) {
                      <option [value]="e.codigo" [disabled]="e.codigo === u.estado">
                        {{ e.nombre }}
                      </option>
                    }
                  </select>
                </label>
                <label class="campo">
                  <span class="campo-etiqueta">Motivo (queda en la auditoría)</span>
                  <textarea
                    name="motivo"
                    class="campo-input"
                    rows="3"
                    maxlength="300"
                    [(ngModel)]="motivo"
                  ></textarea>
                  <span class="texto-suave">{{ motivo().trim().length }}/300 · mínimo 5</span>
                </label>
                @if (estadoNuevo() === 'INACTIVO') {
                  <p class="texto-suave">
                    Un usuario inactivo no puede iniciar sesión y se cierran todas sus sesiones.
                  </p>
                }
                <div class="acciones-grupo">
                  <button
                    class="boton boton--primario"
                    type="submit"
                    [disabled]="guardando() || !estadoValido()"
                  >
                    {{ guardando() ? 'Guardando…' : 'Cambiar estado' }}
                  </button>
                  <button class="boton boton--texto" type="button" (click)="cerrarEdicion()">
                    Cancelar
                  </button>
                </div>
              </form>
            }
          </div>
        } @else {
          @if (avisoEdicion()) {
            <div class="aviso aviso--exito" role="status">{{ avisoEdicion() }}</div>
          }
          <aud-nuevo-usuario (alCrear)="cargar()" />
        }
      </aside>
    </div>
  `,
  styles: [
    `
      .cabecera {
        margin-bottom: 24px;
      }
      .filtros {
        display: flex;
        gap: 12px;
        margin-bottom: 24px;
        flex-wrap: wrap;
        padding: 12px;
        background: rgb(17 37 31 / 48%);
        border: 1px solid var(--border-default);
        border-radius: 16px;
        -webkit-backdrop-filter: blur(14px) saturate(140%);
        backdrop-filter: blur(14px) saturate(140%);
      }
      .filtro-input {
        flex: 1;
        min-width: 250px;
        padding: 8px 12px;
        background: rgb(8 21 18 / 55%);
        border: 1px solid var(--border-default);
        border-radius: 10px;
        color: var(--texto);
        font: inherit;
      }
      .filtro-select {
        padding: 8px 12px;
        background: rgb(8 21 18 / 55%);
        border: 1px solid var(--border-default);
        border-radius: 10px;
        color: var(--texto);
        font: inherit;
      }
      .filtro-input:focus-visible,
      .filtro-select:focus-visible {
        outline: none;
        border-color: var(--border-active);
        box-shadow: 0 0 0 3px var(--glow-green);
      }
      .contenido-grid {
        display: grid;
        grid-template-columns: 2fr 1fr;
        gap: 24px;
        align-items: start;
      }
      .tabla-seccion {
        background: rgb(17 37 31 / 58%);
        border: 1px solid var(--border-default);
        border-radius: 16px;
        overflow: hidden;
        -webkit-backdrop-filter: blur(14px) saturate(140%);
        backdrop-filter: blur(14px) saturate(140%);
      }
      .tabla-contenedor {
        overflow-x: auto;
      }
      .tabla {
        width: 100%;
        border: none;
      }
      .tabla thead {
        background: rgb(23 55 45 / 55%);
      }
      .tabla th,
      .tabla td {
        padding: 12px 16px;
        border-bottom: 1px solid var(--border-default);
        text-align: left;
      }
      .tabla tbody tr:last-child td {
        border-bottom: none;
      }
      .usuario-info {
        display: flex;
        flex-direction: column;
        gap: 2px;
      }
      .usuario-nombre {
        font-weight: 600;
      }
      .usuario-correo {
        font-size: 0.875rem;
      }
      .estado-badge {
        display: inline-flex;
        padding: 4px 10px;
        border-radius: 999px;
        font-size: 0.75rem;
        font-weight: 600;
      }
      .estado-badge--activo {
        background: rgba(52, 211, 153, 0.12);
        color: var(--positivo);
      }
      .estado-badge--inactivo {
        background: rgb(169 201 190 / 10%);
        color: var(--texto-suave);
      }
      .acciones-grupo {
        display: flex;
        gap: 8px;
        flex-wrap: wrap;
      }
      .aviso-restriccion {
        padding: 12px 16px;
        background: rgba(248, 113, 113, 0.12);
        color: var(--negativo);
        border-top: 1px solid var(--border-default);
        font-size: 0.875rem;
      }
      .formulario-seccion {
        position: sticky;
        top: 24px;
      }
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
      .formulario-card form {
        display: flex;
        flex-direction: column;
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
      .campo-input,
      .campo-select {
        padding: 8px 12px;
        background: rgb(8 21 18 / 55%);
        border: 1px solid var(--border-default);
        border-radius: 10px;
        color: var(--texto);
        font: inherit;
      }
      .campo-input:focus-visible,
      .campo-select:focus-visible {
        outline: none;
        border-color: var(--border-active);
        box-shadow: 0 0 0 3px var(--glow-green);
      }
      .boton--completo {
        width: 100%;
        margin-top: 8px;
      }
      @media (max-width: 968px) {
        .contenido-grid {
          grid-template-columns: 1fr;
        }
        .formulario-seccion {
          position: static;
        }
      }
      .cabecera {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
      }
      .paginacion {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 10px 16px;
        border-top: 1px solid var(--border-default);
      }
      .tabla tbody tr.seleccionado {
        background: rgb(52 211 153 / 8%);
      }
      .formulario-card form {
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      textarea.campo-input {
        resize: vertical;
      }
      .usuario-info {
        max-width: 240px;
        overflow-wrap: anywhere;
      }
      .tabla td:last-child .acciones-grupo {
        flex-direction: column;
        align-items: flex-start;
        gap: 2px;
      }
      .tabla td:last-child .boton--texto {
        padding: 4px 0;
        white-space: nowrap;
      }
      .estado-badge {
        white-space: nowrap;
      }
      @media (max-width: 640px) {
        .tabla th:nth-child(2),
        .tabla td:nth-child(2) {
          display: none;
        }
        .tabla th,
        .tabla td {
          padding: 10px 8px;
        }
        .usuario-info {
          max-width: 150px;
        }
        .filtro-input {
          min-width: 0;
        }
      }
      @media (min-width: 969px) {
        .contenido-grid {
          grid-template-columns: minmax(0, 3fr) minmax(300px, 2fr);
        }
      }
    `,
  ],
})
export class UsuariosAdministrador implements OnInit, OnDestroy {
  private readonly administracion = inject(Administracion);
  private readonly sesion = inject(Sesion);

  protected readonly rolesFiltro = Object.entries(NOMBRES_ROL).map(([codigo, nombre]) => ({
    codigo,
    nombre,
  }));
  protected readonly estadosFiltro = ESTADOS_USUARIO;
  protected readonly rolesInternos = ROLES_INTERNOS;
  protected readonly estadosAsignables = ESTADOS_ASIGNABLES;

  protected readonly texto = signal('');
  protected readonly rol = signal('');
  protected readonly estado = signal('');
  private readonly numeroPagina = signal(0);

  protected readonly pagina = signal<PaginaUsuarios | null>(null);
  protected readonly cargando = signal(false);
  protected readonly errorLista = signal<string | null>(null);
  protected readonly miId = computed(() => this.sesion.usuario()?.id);

  protected readonly seleccionado = signal<UsuarioAdmin | null>(null);
  protected readonly modo = signal<Modo>('roles');
  protected readonly guardando = signal(false);
  protected readonly errorEdicion = signal<string | null>(null);
  protected readonly avisoEdicion = signal<string | null>(null);

  protected readonly rolesEdicion = signal<RolInterno[]>([]);
  protected readonly certNumero = signal('');
  protected readonly certEntidad = signal('');
  protected readonly certVigencia = signal('');
  protected readonly estadoNuevo = signal<EstadoAsignable>('INACTIVO');
  protected readonly motivo = signal('');

  protected readonly certificacionValida = computed(
    () =>
      NUMERO_CERTIFICACION.test(this.certNumero().trim()) &&
      this.certEntidad().trim().length >= 2 &&
      fechaFutura(this.certVigencia()),
  );
  protected readonly rolesValidos = computed(() => {
    const u = this.seleccionado();
    const conInversionista = !!u?.roles.includes('INVERSIONISTA');
    return (
      (this.rolesEdicion().length > 0 || conInversionista) &&
      (!this.rolesEdicion().includes('COMISIONISTA') || this.certificacionValida())
    );
  });
  protected readonly estadoValido = computed(() => {
    const largo = this.motivo().trim().length;
    return this.estadoNuevo() !== this.seleccionado()?.estado && largo >= 5 && largo <= 300;
  });

  private temporizador: ReturnType<typeof setTimeout> | undefined;

  ngOnInit(): void {
    this.cargar();
  }

  ngOnDestroy(): void {
    clearTimeout(this.temporizador);
  }

  protected nombresRoles(roles: string[]): string {
    return roles.map((r) => NOMBRES_ROL[r] ?? r).join(', ');
  }

  protected nombreEstado(estado: string): string {
    return nombreDe(ESTADOS_USUARIO, estado);
  }

  /** El texto espera a que se deje de escribir para no consultar por cada tecla. */
  protected buscar(valor: string): void {
    this.texto.set(valor);
    clearTimeout(this.temporizador);
    this.temporizador = setTimeout(() => this.irA(0), ESPERA_BUSQUEDA_MS);
  }

  protected filtrar(filtro: WritableSignal<string>, valor: string): void {
    filtro.set(valor);
    this.irA(0);
  }

  protected irA(numero: number): void {
    this.numeroPagina.set(numero);
    this.cargar();
  }

  cargar(): void {
    this.cargando.set(true);
    this.errorLista.set(null);
    this.administracion
      .listar({
        texto: this.texto().trim(),
        rol: this.rol(),
        estado: this.estado(),
        pagina: this.numeroPagina(),
        tamano: TAMANO_PAGINA,
      })
      .subscribe({
        next: (p) => {
          this.cargando.set(false);
          this.pagina.set(p);
        },
        error: (e: unknown) => {
          this.cargando.set(false);
          const problema = errorDeAutenticacion(e);
          this.errorLista.set(
            problema.estado === 403
              ? 'Tu cuenta ya no tiene el rol de administrador.'
              : problema.mensaje,
          );
        },
      });
  }

  protected abrir(usuario: UsuarioAdmin, modo: Modo): void {
    this.seleccionado.set(usuario);
    this.modo.set(modo);
    this.errorEdicion.set(null);
    this.avisoEdicion.set(null);
    this.rolesEdicion.set(usuario.roles.filter((r): r is RolInterno => r !== 'INVERSIONISTA'));
    this.certNumero.set('');
    this.certEntidad.set('');
    this.certVigencia.set('');
    this.estadoNuevo.set(usuario.estado === 'ACTIVO' ? 'INACTIVO' : 'ACTIVO');
    this.motivo.set('');
    // El listado no trae la certificación; el detalle sí.
    if (modo === 'roles' && usuario.roles.includes('COMISIONISTA')) {
      this.administracion.detalle(usuario.id).subscribe({
        next: (detalle) => {
          if (this.seleccionado()?.id === detalle.id && detalle.certificacion) {
            this.certNumero.set(detalle.certificacion.numero);
            this.certEntidad.set(detalle.certificacion.entidad);
            this.certVigencia.set(detalle.certificacion.vigenteHasta);
          }
        },
        error: () => undefined,
      });
    }
  }

  protected cerrarEdicion(): void {
    this.seleccionado.set(null);
  }

  protected alternarRol(rol: RolInterno): void {
    this.rolesEdicion.update((s) => (s.includes(rol) ? s.filter((r) => r !== rol) : [...s, rol]));
  }

  protected guardarRoles(): void {
    const u = this.seleccionado();
    if (!u) {
      return;
    }
    const roles: string[] = [
      ...(u.roles.includes('INVERSIONISTA') ? ['INVERSIONISTA'] : []),
      ...this.rolesEdicion(),
    ];
    const certificacion = this.rolesEdicion().includes('COMISIONISTA')
      ? {
          numero: this.certNumero().trim(),
          entidad: this.certEntidad().trim(),
          vigenteHasta: this.certVigencia(),
        }
      : undefined;
    this.ejecutar(
      this.administracion.cambiarRoles(u.id, roles, certificacion),
      `Actualizamos los roles de ${u.nombre}.`,
    );
  }

  protected guardarEstado(): void {
    const u = this.seleccionado();
    if (!u) {
      return;
    }
    this.ejecutar(
      this.administracion.cambiarEstado(u.id, this.estadoNuevo(), this.motivo().trim()),
      `${u.nombre} quedó ${nombreDe(ESTADOS_USUARIO, this.estadoNuevo()).toLowerCase()}.`,
    );
  }

  private ejecutar(peticion: Observable<UsuarioAdmin>, mensaje: string): void {
    this.guardando.set(true);
    this.errorEdicion.set(null);
    peticion.subscribe({
      next: () => {
        this.guardando.set(false);
        this.seleccionado.set(null);
        this.avisoEdicion.set(mensaje);
        this.cargar();
      },
      error: (e: unknown) => {
        this.guardando.set(false);
        const problema = errorDeAutenticacion(e);
        const campos = Object.entries(problema.campos).map(([k, v]) => `${k}: ${v}`);
        this.errorEdicion.set(campos.length > 0 ? campos.join(' · ') : problema.mensaje);
      },
    });
  }
}
