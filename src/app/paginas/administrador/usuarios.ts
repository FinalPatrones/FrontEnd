import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Observable } from 'rxjs';
import { Revelar } from '../../compartido/efectos';
import { Fecha, Lista } from '../../compartido/formato';
import { FORMULARIO, OpcionSelector } from '../../compartido/formulario';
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
import {
  CumplimientoApi,
  HORAS_RESTRICCION,
  Restriccion,
  errorDeCumplimiento,
} from '../../core/cumplimiento';
import { Sesion } from '../../core/sesion';
import { NUMERO_CERTIFICACION, NuevoUsuario, fechaFutura } from './nuevo-usuario';

const TAMANO_PAGINA = 20;
const ESPERA_BUSQUEDA_MS = 300;
/** ms01 aplica la restricción de ms09 por RabbitMQ: se vuelve a listar un momento después. */
export const ESPERA_ESTADO_MS = 2000;
export const MOTIVO_MINIMO = 5;
export const MOTIVO_MAXIMO = 300;

type Modo = 'roles' | 'estado' | 'restriccion';

/** Por qué no se puede restringir con lo escrito (null si se puede). */
export function errorHoras(valor: string | number): string | null {
  const texto = String(valor).trim();
  if (texto === '') {
    return 'usuarios.errores.horasVacias';
  }
  const horas = Number(texto);
  if (!Number.isInteger(horas)) {
    return 'usuarios.errores.horasEnteras';
  }
  if (horas < HORAS_RESTRICCION.minimo) {
    return 'usuarios.errores.horasMinimo';
  }
  if (horas > HORAS_RESTRICCION.maximo) {
    return 'usuarios.errores.horasMaximo';
  }
  return null;
}

/** Motivo obligatorio (u opcional) de 5 a 300 caracteres. */
export function errorMotivo(motivo: string, obligatorio = true): string | null {
  const largo = motivo.trim().length;
  if (largo === 0) {
    return obligatorio ? 'usuarios.errores.motivoVacio' : null;
  }
  if (largo < MOTIVO_MINIMO) {
    return 'usuarios.errores.motivoCorto';
  }
  return largo > MOTIVO_MAXIMO ? 'usuarios.errores.motivoLargo' : null;
}

/**
 * UI-ADM-02 · Usuarios internos y roles (HU-09, RF-40, CU-26) contra
 * /api/admin/usuarios de ms01: listado paginado con filtros (texto, rol, estado) en
 * columnas, alta de usuarios internos, cambio de roles (con la certificación del
 * comisionista) y de estado con motivo, en ventanas modales para que la lista use todo
 * el ancho. ms01 impide quitar el rol o desactivar al último administrador habilitado y
 * a uno mismo (409); el mensaje se muestra tal cual.
 *
 * La columna 2FA apaga o vuelve a exigir el código a un usuario de prueba (ms01
 * `PATCH /admin/usuarios/{id}/mfa`).
 *
 * Restricción de un inversionista o comisionista (S5-16) contra /api/cumplimiento de ms09:
 * de 2 a 24 horas (acta del 5-nov) con motivo, y levantarla. Si falta algo, el formulario
 * dice qué al intentar guardar. ms01 cambia el estado un momento después (por eso el
 * listado se vuelve a pedir) y ms08 le avisa al usuario por correo (AUD-226).
 */
@Component({
  selector: 'aud-usuarios-administrador',
  imports: [TranslocoPipe, Fecha, Lista, NuevoUsuario, Revelar, ...FORMULARIO],
  template: `
    <div class="cabecera" audRevelar>
      <div>
        <h1>{{ 'usuarios.titulo' | transloco }}</h1>
        <p class="texto-suave">{{ 'usuarios.subtitulo' | transloco }}</p>
      </div>
      <button class="boton boton--primario" type="button" (click)="altaAbierta.set(true)">
        + {{ 'usuarios.abrirAlta' | transloco }}
      </button>
    </div>

    <div class="filtros" audRevelar>
      <aud-texto
        class="filtro-texto"
        id="filtro-texto"
        tipo="search"
        [valor]="texto()"
        (valorChange)="buscar($event)"
        [placeholder]="'usuarios.buscarPh' | transloco"
        [etiquetaAccesible]="'usuarios.buscarAria' | transloco"
      />
      <aud-selector
        id="filtro-rol"
        [opciones]="opcionesRol()"
        [valor]="rol()"
        (valorChange)="filtrarRol($event)"
        [etiquetaAccesible]="'usuarios.filtrarRol' | transloco"
      />
      <aud-selector
        id="filtro-estado"
        [opciones]="opcionesEstado()"
        [valor]="estado()"
        (valorChange)="filtrarEstado($event)"
        [etiquetaAccesible]="'usuarios.filtrarEstado' | transloco"
      />
    </div>

    @if (avisoEdicion()) {
      <div class="aviso aviso--exito" role="status">{{ avisoEdicion()! }}</div>
    }
    @if (errorLista()) {
      <div class="aviso aviso--error" role="alert">{{ errorLista()! | transloco }}</div>
    }

    <section class="tabla-seccion" audRevelar>
      <div class="tabla-contenedor">
        <table class="tabla">
          <thead>
            <tr>
              <th scope="col">{{ 'usuarios.usuario' | transloco }}</th>
              <th scope="col">{{ 'usuarios.rol' | transloco }}</th>
              <th scope="col">{{ 'usuarios.estado' | transloco }}</th>
              <th scope="col" class="centro">
                <span [title]="'usuarios.mfaColumnaAyuda' | transloco">2FA</span>
              </th>
              <th scope="col">{{ 'usuarios.alta' | transloco }}</th>
              <th scope="col">{{ 'usuarios.acciones' | transloco }}</th>
            </tr>
          </thead>
          <tbody>
            @for (usuario of pagina()?.contenido ?? []; track usuario.id) {
              <tr [attr.data-usuario]="usuario.id">
                <td>
                  <div class="usuario-nombre">
                    {{ usuario.nombre }} {{ usuario.apellido }}
                    @if (usuario.id === miId()) {
                      <span class="texto-suave">{{ 'usuarios.tu' | transloco }}</span>
                    }
                  </div>
                  <div class="usuario-correo texto-suave">{{ usuario.correo }}</div>
                </td>
                <td>{{ nombresRoles(usuario.roles) | lista }}</td>
                <td>
                  <span
                    class="estado-badge"
                    [class.estado-badge--activo]="usuario.estado === 'ACTIVO'"
                    [class.estado-badge--restringido]="
                      usuario.estado === 'OPERACIONES_RESTRINGIDAS'
                    "
                    [class.estado-badge--inactivo]="
                      usuario.estado !== 'ACTIVO' && usuario.estado !== 'OPERACIONES_RESTRINGIDAS'
                    "
                  >
                    {{ nombreEstado(usuario.estado) | transloco }}
                  </span>
                </td>
                <td class="centro">
                  <aud-casilla
                    [id]="'mfa-' + usuario.id"
                    [marcado]="!usuario.mfaExento"
                    [deshabilitado]="usuario.id === miId() || mfaGuardando() === usuario.id"
                    [etiquetaAccesible]="
                      'usuarios.mfaCasilla'
                        | transloco: { nombre: usuario.nombre + ' ' + usuario.apellido }
                    "
                    (cambio)="cambiarMfa(usuario, $event)"
                  />
                </td>
                <td class="texto-suave fecha">{{ usuario.creadoEn | fecha: 'mediumDate' }}</td>
                <td>
                  @if (usuario.estado === 'PENDIENTE_VERIFICACION') {
                    <span class="texto-suave">{{ 'usuarios.sinVerificar' | transloco }}</span>
                  } @else {
                    <div class="acciones-grupo">
                      <button
                        class="boton boton--texto"
                        type="button"
                        (click)="abrir(usuario, 'roles')"
                      >
                        {{ 'usuarios.cambiarRol' | transloco }}
                      </button>
                      <button
                        class="boton boton--texto"
                        type="button"
                        (click)="abrir(usuario, 'estado')"
                      >
                        {{
                          (usuario.estado === 'ACTIVO'
                            ? 'usuarios.desactivar'
                            : 'usuarios.cambiarEstado'
                          ) | transloco
                        }}
                      </button>
                      @if (restringible(usuario)) {
                        <button
                          class="boton boton--texto"
                          type="button"
                          (click)="abrir(usuario, 'restriccion')"
                        >
                          {{
                            (usuario.estado === 'ACTIVO'
                              ? 'usuarios.restringir'
                              : 'usuarios.levantarRestriccion'
                            ) | transloco
                          }}
                        </button>
                      }
                    </div>
                  }
                </td>
              </tr>
            } @empty {
              <tr>
                <td colspan="6" class="texto-suave">
                  {{ (cargando() ? 'usuarios.cargando' : 'usuarios.sinUsuarios') | transloco }}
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
            {{ 'usuarios.de' | transloco }} {{ p.total }}
          </span>
          <div class="acciones-grupo">
            <button
              class="boton boton--texto"
              type="button"
              [disabled]="p.pagina === 0 || cargando()"
              (click)="irA(p.pagina - 1)"
            >
              {{ 'usuarios.anterior' | transloco }}
            </button>
            <button
              class="boton boton--texto"
              type="button"
              [disabled]="(p.pagina + 1) * p.tamano >= p.total || cargando()"
              (click)="irA(p.pagina + 1)"
            >
              {{ 'usuarios.siguiente' | transloco }}
            </button>
          </div>
        </div>
      }
      <p class="nota texto-suave">
        {{ 'usuarios.ultimoAdmin' | transloco }} {{ 'usuarios.mfaColumnaAyuda' | transloco }}
      </p>
    </section>

    <aud-modal [(abierto)]="altaAbierta" [titulo]="'nuevoUsuario.titulo' | transloco" ancho>
      @if (altaAbierta()) {
        <aud-nuevo-usuario [enModal]="true" (alCrear)="creado($event)" />
      }
    </aud-modal>

    <aud-modal
      [abierto]="edicionAbierta()"
      (abiertoChange)="!$event && cerrarEdicion()"
      [titulo]="
        seleccionado() ? (titulos[modo()] | transloco: { nombre: seleccionado()!.nombre }) : ''
      "
      [descripcion]="descripcionSeleccionado()"
    >
      @if (seleccionado(); as u) {
        @if (errorEdicion()) {
          <div class="aviso aviso--error" role="alert">{{ errorEdicion()! | transloco }}</div>
        }
        @if (modo() === 'roles') {
          <form
            id="form-roles"
            class="formulario-modal"
            (submit)="$event.preventDefault(); guardarRoles()"
          >
            <fieldset>
              <legend>{{ 'usuarios.roles' | transloco }}</legend>
              @if (u.roles.includes('INVERSIONISTA')) {
                <aud-casilla
                  id="editar-INVERSIONISTA"
                  [marcado]="conInversionista()"
                  (cambio)="conInversionista.set(!conInversionista())"
                >
                  {{ 'usuarios.inversionista' | transloco }}
                </aud-casilla>
                @if (!conInversionista()) {
                  <p class="texto-suave ayuda-rol">
                    {{ 'usuarios.quitarInversionista' | transloco }}
                  </p>
                }
              }
              @for (r of rolesInternos; track r.codigo) {
                <aud-casilla
                  [id]="'editar-' + r.codigo"
                  [marcado]="rolesEdicion().includes(r.codigo)"
                  (cambio)="alternarRol(r.codigo)"
                >
                  {{ r.nombre | transloco }}
                </aud-casilla>
              }
            </fieldset>
            @if (intentado() && erroresRoles().roles; as e) {
              <p class="error-campo" role="alert">{{ e | transloco }}</p>
            }
            @if (rolesEdicion().includes('COMISIONISTA')) {
              <div class="fila">
                <aud-campo
                  para="cert-numero"
                  [etiqueta]="'usuarios.numeroCert' | transloco"
                  [error]="
                    intentado() && erroresRoles().numero
                      ? (erroresRoles().numero! | transloco)
                      : null
                  "
                  [requerido]="true"
                >
                  <aud-texto
                    id="cert-numero"
                    [(valor)]="certNumero"
                    placeholder="AMV-2026-001234"
                    [mayusculas]="true"
                    [invalido]="intentado() && !!erroresRoles().numero"
                  />
                </aud-campo>
                <aud-campo
                  para="cert-entidad"
                  [etiqueta]="'usuarios.entidad' | transloco"
                  [error]="
                    intentado() && erroresRoles().entidad
                      ? (erroresRoles().entidad! | transloco)
                      : null
                  "
                  [requerido]="true"
                >
                  <aud-texto
                    id="cert-entidad"
                    [(valor)]="certEntidad"
                    [invalido]="intentado() && !!erroresRoles().entidad"
                  />
                </aud-campo>
              </div>
              <aud-campo
                para="cert-vigencia"
                [etiqueta]="'usuarios.vigente' | transloco"
                [error]="
                  intentado() && erroresRoles().vigencia
                    ? (erroresRoles().vigencia! | transloco)
                    : null
                "
                [requerido]="true"
              >
                <aud-fecha
                  id="cert-vigencia"
                  [(valor)]="certVigencia"
                  [min]="manana"
                  [invalido]="intentado() && !!erroresRoles().vigencia"
                />
              </aud-campo>
            }
            <p class="texto-suave">{{ 'usuarios.sesionesRoles' | transloco }}</p>
          </form>
        } @else if (modo() === 'estado') {
          <form
            id="form-estado"
            class="formulario-modal"
            (submit)="$event.preventDefault(); guardarEstado()"
          >
            <aud-campo para="estado-nuevo" [etiqueta]="'usuarios.estadoNuevo' | transloco">
              <aud-selector
                id="estado-nuevo"
                [opciones]="opcionesEstadoNuevo()"
                [(valor)]="estadoNuevo"
              />
            </aud-campo>
            <aud-campo
              para="motivo-estado"
              [etiqueta]="'usuarios.motivo' | transloco"
              [error]="
                intentado() && erroresEstado().motivo ? (erroresEstado().motivo! | transloco) : null
              "
              [requerido]="true"
            >
              <aud-area-texto
                id="motivo-estado"
                [(valor)]="motivo"
                [maximo]="300"
                [minimo]="5"
                [minimoTexto]="'usuarios.minimo' | transloco"
                [invalido]="intentado() && !!erroresEstado().motivo"
              />
            </aud-campo>
            @if (intentado() && erroresEstado().estado; as e) {
              <p class="error-campo" role="alert">{{ e | transloco }}</p>
            }
            @if (estadoNuevo() === 'INACTIVO') {
              <p class="texto-suave">{{ 'usuarios.inactivoAyuda' | transloco }}</p>
            }
          </form>
        } @else if (u.estado === 'ACTIVO') {
          <form
            id="form-restringir"
            class="formulario-modal"
            (submit)="$event.preventDefault(); restringir()"
          >
            <aud-campo
              para="horas"
              [etiqueta]="'usuarios.horas' | transloco"
              [ayuda]="'usuarios.horasAyuda' | transloco"
              [error]="
                intentado() && erroresRestriccion().horas
                  ? (erroresRestriccion().horas! | transloco: horasRestriccion)
                  : null
              "
              [requerido]="true"
            >
              <aud-texto
                id="horas"
                tipo="number"
                modoTeclado="numeric"
                [min]="horasRestriccion.minimo"
                [max]="horasRestriccion.maximo"
                paso="1"
                [sufijo]="'usuarios.horasSufijo' | transloco"
                [(valor)]="horas"
                [invalido]="intentado() && !!erroresRestriccion().horas"
                [descritoPor]="
                  intentado() && erroresRestriccion().horas ? 'horas-error' : 'horas-ayuda'
                "
              />
            </aud-campo>
            <aud-campo
              para="motivo-restriccion"
              [etiqueta]="'usuarios.motivoRestriccion' | transloco"
              [error]="
                intentado() && erroresRestriccion().motivo
                  ? (erroresRestriccion().motivo! | transloco)
                  : null
              "
              [requerido]="true"
            >
              <aud-area-texto
                id="motivo-restriccion"
                [(valor)]="motivo"
                [maximo]="300"
                [minimo]="5"
                [minimoTexto]="'usuarios.minimo' | transloco"
                [invalido]="intentado() && !!erroresRestriccion().motivo"
              />
            </aud-campo>
            <p class="texto-suave">{{ 'usuarios.restringirAyuda' | transloco }}</p>
          </form>
        } @else {
          @if (cargandoRestriccion()) {
            <p class="texto-suave">{{ 'usuarios.cargando' | transloco }}</p>
          } @else if (restriccion(); as r) {
            <dl class="restriccion-datos">
              <dt>{{ 'usuarios.restringidaDesde' | transloco }}</dt>
              <dd>{{ r.restringidaEn | fecha: 'medium' }}</dd>
              <dt>{{ 'usuarios.duracion' | transloco }}</dt>
              <dd>
                {{ 'usuarios.horasValor' | transloco: { n: r.horas } }} ·
                {{ (r.vencida ? 'usuarios.vencio' : 'usuarios.vence') | transloco }}
                {{ r.venceEn | fecha: 'medium' }}
              </dd>
              <dt>{{ 'usuarios.motivoRestriccion' | transloco }}</dt>
              <dd>{{ r.motivo }}</dd>
              <dt>{{ 'usuarios.origen' | transloco }}</dt>
              <dd>{{ 'usuarios.origenes.' + r.origen | transloco }}</dd>
            </dl>
            @if (r.vencida) {
              <div class="aviso" role="status">{{ 'usuarios.vencidaAyuda' | transloco }}</div>
            }
          } @else {
            <p class="texto-suave">{{ 'usuarios.sinRestriccionMs09' | transloco }}</p>
          }
          <form
            id="form-levantar"
            class="formulario-modal"
            (submit)="$event.preventDefault(); levantar()"
          >
            <aud-campo
              para="motivo-levantar"
              [etiqueta]="'usuarios.motivoLevantar' | transloco"
              [ayuda]="'usuarios.opcional' | transloco"
              [error]="intentado() && errorLevantar() ? (errorLevantar()! | transloco) : null"
            >
              <aud-area-texto
                id="motivo-levantar"
                [(valor)]="motivo"
                [maximo]="300"
                [invalido]="intentado() && !!errorLevantar()"
              />
            </aud-campo>
          </form>
        }
      }
      <div pie>
        <button class="boton boton--texto" type="button" (click)="cerrarEdicion()">
          {{ 'usuarios.cancelar' | transloco }}
        </button>
        <button
          class="boton boton--primario"
          type="submit"
          [attr.form]="formularioActivo()"
          [disabled]="guardando() || cargandoRestriccion()"
        >
          {{ (guardando() ? 'usuarios.guardando' : botonActivo()) | transloco }}
        </button>
      </div>
    </aud-modal>
  `,
  styles: [
    `
      .cabecera {
        display: flex;
        flex-wrap: wrap;
        justify-content: space-between;
        align-items: flex-end;
        gap: 12px;
        margin-bottom: 20px;
      }
      .cabecera h1 {
        margin: 0;
      }
      .cabecera p {
        margin: 4px 0 0;
      }
      .filtros {
        display: grid;
        grid-template-columns: minmax(240px, 2fr) minmax(180px, 1fr) minmax(180px, 1fr);
        gap: 12px;
        margin-bottom: 16px;
        padding: 12px;
        background: rgb(17 37 31 / 48%);
        border: 1px solid var(--border-default);
        border-radius: 16px;
        -webkit-backdrop-filter: blur(14px) saturate(140%);
        backdrop-filter: blur(14px) saturate(140%);
      }
      @media (max-width: 760px) {
        .filtros {
          grid-template-columns: 1fr;
        }
      }
      .aviso {
        margin-bottom: 12px;
      }
      .tabla-seccion {
        background: rgb(17 37 31 / 48%);
        border: 1px solid var(--border-default);
        border-radius: 16px;
        padding: 8px 12px 12px;
        -webkit-backdrop-filter: blur(14px) saturate(140%);
        backdrop-filter: blur(14px) saturate(140%);
      }
      .tabla-contenedor {
        overflow-x: auto;
      }
      .tabla {
        width: 100%;
        border-collapse: collapse;
      }
      .tabla th {
        padding: 12px 10px;
        color: var(--texto-suave);
        font-size: 0.75rem;
        font-weight: 600;
        letter-spacing: 0.04em;
        text-align: left;
        text-transform: uppercase;
        border-bottom: 1px solid var(--border-default);
      }
      .tabla td {
        padding: 12px 10px;
        border-bottom: 1px solid var(--borde);
        vertical-align: middle;
      }
      .tabla tbody tr:hover {
        background: rgb(255 255 255 / 2%);
      }
      .centro {
        text-align: center !important;
      }
      .usuario-nombre {
        font-weight: 600;
      }
      .usuario-correo {
        font-size: 0.85rem;
      }
      .fecha {
        white-space: nowrap;
      }
      .estado-badge {
        display: inline-block;
        padding: 3px 10px;
        border-radius: 999px;
        font-size: 0.75rem;
        font-weight: 600;
        white-space: nowrap;
      }
      .estado-badge--activo {
        background: var(--positivo-fondo);
        color: var(--positivo);
      }
      .estado-badge--inactivo {
        background: var(--negativo-fondo);
        color: var(--negativo);
      }
      .estado-badge--restringido {
        background: var(--aviso-fondo);
        color: var(--aviso);
      }
      .acciones-grupo {
        display: flex;
        flex-wrap: wrap;
        gap: 4px;
      }
      .paginacion {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-top: 10px;
      }
      .nota {
        margin: 10px 0 0;
        font-size: 0.8rem;
      }
      .formulario-modal {
        display: grid;
        gap: 14px;
      }
      fieldset {
        display: grid;
        gap: 10px;
        margin: 0;
        padding: 0;
        border: 0;
      }
      legend {
        margin-bottom: 8px;
        color: var(--texto-suave);
        font-size: 0.8125rem;
        font-weight: 600;
      }
      .fila {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 12px;
      }
      @media (max-width: 560px) {
        .fila {
          grid-template-columns: 1fr;
        }
      }
      .error-campo {
        margin: 0;
        color: var(--negativo);
        font-size: 0.8125rem;
        font-weight: 600;
      }
      .restriccion-datos {
        display: grid;
        grid-template-columns: max-content 1fr;
        gap: 6px 12px;
        margin: 0 0 12px;
      }
      .restriccion-datos dt {
        color: var(--texto-suave);
      }
      .restriccion-datos dd {
        margin: 0;
      }
    `,
  ],
})
export class UsuariosAdministrador implements OnInit, OnDestroy {
  private readonly administracion = inject(Administracion);
  private readonly cumplimiento = inject(CumplimientoApi);
  private readonly sesion = inject(Sesion);
  private readonly transloco = inject(TranslocoService);

  protected readonly rolesInternos = ROLES_INTERNOS;
  /**
   * El rol inversionista se puede quitar (un usuario no tiene que ser inversionista, pero sí
   * tener al menos un rol). Solo se asigna con el registro, porque exige la cuenta en el
   * custodio: por eso la casilla aparece solo a quien ya lo tiene.
   */
  protected readonly conInversionista = signal(true);
  protected readonly horasRestriccion = HORAS_RESTRICCION;
  protected readonly titulos: Record<Modo, string> = {
    roles: 'usuarios.rolesDe',
    estado: 'usuarios.estadoDe',
    restriccion: 'usuarios.restriccionDe',
  };
  /** AAAA-MM-DD de mañana: la certificación debe estar vigente. */
  protected readonly manana = (() => {
    const d = new Date(Date.now() + 86_400_000);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  })();

  protected readonly texto = signal('');
  protected readonly rol = signal('');
  protected readonly estado = signal('');
  private readonly numeroPagina = signal(0);

  protected readonly pagina = signal<PaginaUsuarios | null>(null);
  protected readonly cargando = signal(false);
  protected readonly errorLista = signal<string | null>(null);
  protected readonly miId = computed(() => this.sesion.usuario()?.id);

  protected readonly altaAbierta = signal(false);
  protected readonly seleccionado = signal<UsuarioAdmin | null>(null);
  protected readonly edicionAbierta = computed(() => this.seleccionado() !== null);
  protected readonly modo = signal<Modo>('roles');
  protected readonly guardando = signal(false);
  /** Se intentó guardar: desde ahí se muestran los errores de cada campo. */
  protected readonly intentado = signal(false);
  protected readonly errorEdicion = signal<string | null>(null);
  protected readonly avisoEdicion = signal<string | null>(null);
  protected readonly mfaGuardando = signal<string | null>(null);

  protected readonly rolesEdicion = signal<RolInterno[]>([]);
  protected readonly certNumero = signal('');
  protected readonly certEntidad = signal('');
  protected readonly certVigencia = signal('');
  protected readonly estadoNuevo = signal<EstadoAsignable | null>('INACTIVO');
  protected readonly motivo = signal('');
  protected readonly horas = signal(String(HORAS_RESTRICCION.minimo));
  /** Restricción vigente en ms09 del usuario seleccionado (null si ms09 no tiene una). */
  protected readonly restriccion = signal<Restriccion | null>(null);
  protected readonly cargandoRestriccion = signal(false);

  /** Las opciones de los selectores se traducen de nuevo al cargar o cambiar el idioma. */
  private readonly traducciones = toSignal(this.transloco.selectTranslation());

  protected readonly opcionesRol = computed<OpcionSelector<string>[]>(() =>
    this.conIdioma([
      { valor: '', etiqueta: this.transloco.translate('usuarios.todosRoles') },
      ...Object.entries(NOMBRES_ROL).map(([codigo, nombre]) => ({
        valor: codigo,
        etiqueta: this.transloco.translate(nombre),
      })),
    ]),
  );
  protected readonly opcionesEstado = computed<OpcionSelector<string>[]>(() =>
    this.conIdioma([
      { valor: '', etiqueta: this.transloco.translate('usuarios.todosEstados') },
      ...ESTADOS_USUARIO.map((e) => ({
        valor: e.codigo,
        etiqueta: this.transloco.translate(e.nombre),
      })),
    ]),
  );
  protected readonly opcionesEstadoNuevo = computed<OpcionSelector<EstadoAsignable>[]>(() =>
    this.conIdioma(ESTADOS_ASIGNABLES).map((e) => ({
      valor: e.codigo,
      etiqueta: this.transloco.translate(e.nombre),
      deshabilitada: e.codigo === this.seleccionado()?.estado,
    })),
  );
  protected readonly descripcionSeleccionado = computed(() => {
    const u = this.seleccionado();
    return u ? this.conIdioma(`${u.correo} · ${this.nombresRolesTexto(u.roles)}`) : null;
  });

  protected readonly erroresRoles = computed(() => {
    const u = this.seleccionado();
    const conInversionista = !!u?.roles.includes('INVERSIONISTA') && this.conInversionista();
    const comisionista = this.rolesEdicion().includes('COMISIONISTA');
    return {
      roles:
        this.rolesEdicion().length === 0 && !conInversionista ? 'usuarios.errores.sinRoles' : null,
      numero:
        comisionista && !NUMERO_CERTIFICACION.test(this.certNumero().trim())
          ? 'usuarios.errores.certNumero'
          : null,
      entidad:
        comisionista && this.certEntidad().trim().length < 2
          ? 'usuarios.errores.certEntidad'
          : null,
      vigencia:
        comisionista && !fechaFutura(this.certVigencia()) ? 'usuarios.errores.certVigencia' : null,
    };
  });
  protected readonly erroresEstado = computed(() => ({
    estado:
      !this.estadoNuevo() || this.estadoNuevo() === this.seleccionado()?.estado
        ? 'usuarios.errores.mismoEstado'
        : null,
    motivo: errorMotivo(this.motivo()),
  }));
  protected readonly erroresRestriccion = computed(() => ({
    horas: errorHoras(this.horas()),
    motivo: errorMotivo(this.motivo()),
  }));
  /** El motivo para levantar es opcional; si se escribe, de 5 a 300 caracteres. */
  protected readonly errorLevantar = computed(() => errorMotivo(this.motivo(), false));

  protected readonly formularioActivo = computed(() => {
    const u = this.seleccionado();
    if (this.modo() === 'roles') {
      return 'form-roles';
    }
    if (this.modo() === 'estado') {
      return 'form-estado';
    }
    return u?.estado === 'ACTIVO' ? 'form-restringir' : 'form-levantar';
  });
  protected readonly botonActivo = computed(() => {
    switch (this.formularioActivo()) {
      case 'form-roles':
        return 'usuarios.guardarRoles';
      case 'form-estado':
        return 'usuarios.cambiarEstado';
      case 'form-restringir':
        return 'usuarios.restringir';
      default:
        return 'usuarios.levantarRestriccion';
    }
  });

  private temporizador: ReturnType<typeof setTimeout> | undefined;
  private recarga: ReturnType<typeof setTimeout> | undefined;

  ngOnInit(): void {
    this.cargar();
  }

  ngOnDestroy(): void {
    clearTimeout(this.temporizador);
    clearTimeout(this.recarga);
  }

  /**
   * Solo quien opera (inversionista o comisionista) activo o restringido se restringe o
   * se levanta (ms09 → ms01). ms08 le avisa por correo en ambos casos (AUD-226).
   */
  protected restringible(usuario: UsuarioAdmin): boolean {
    return (
      (usuario.roles.includes('INVERSIONISTA') || usuario.roles.includes('COMISIONISTA')) &&
      (usuario.estado === 'ACTIVO' || usuario.estado === 'OPERACIONES_RESTRINGIDAS')
    );
  }

  /** Devuelve el valor tal cual; leer `traducciones` hace que el computed se recalcule con el idioma. */
  private conIdioma<T>(valor: T): T {
    this.traducciones();
    return valor;
  }

  /** Claves de los roles (se muestran con `| lista`). */
  protected nombresRoles(roles: string[]): string[] {
    return roles.map((r) => NOMBRES_ROL[r] ?? r);
  }

  private nombresRolesTexto(roles: string[]): string {
    return this.nombresRoles(roles)
      .map((r) => this.transloco.translate(r))
      .join(', ');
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

  protected filtrarRol(valor: string | null): void {
    this.rol.set(valor ?? '');
    this.irA(0);
  }

  protected filtrarEstado(valor: string | null): void {
    this.estado.set(valor ?? '');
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
          this.errorLista.set(problema.estado === 403 ? 'usuarios.sinRolAdmin' : problema.mensaje);
        },
      });
  }

  /** Alta desde el modal: se cierra, se avisa y se vuelve a listar. */
  protected creado(usuario: UsuarioAdmin): void {
    this.altaAbierta.set(false);
    this.avisoEdicion.set(
      this.transloco.translate('nuevoUsuario.creado', {
        nombre: `${usuario.nombre} ${usuario.apellido}`,
        correo: usuario.correo,
      }),
    );
    this.cargar();
  }

  protected abrir(usuario: UsuarioAdmin, modo: Modo): void {
    this.modo.set(modo);
    this.intentado.set(false);
    this.errorEdicion.set(null);
    this.avisoEdicion.set(null);
    this.rolesEdicion.set(usuario.roles.filter((r): r is RolInterno => r !== 'INVERSIONISTA'));
    this.conInversionista.set(usuario.roles.includes('INVERSIONISTA'));
    this.certNumero.set('');
    this.certEntidad.set('');
    this.certVigencia.set('');
    this.estadoNuevo.set(usuario.estado === 'ACTIVO' ? 'INACTIVO' : 'ACTIVO');
    this.motivo.set('');
    this.horas.set(String(HORAS_RESTRICCION.minimo));
    this.restriccion.set(null);
    this.cargandoRestriccion.set(false);
    this.seleccionado.set(usuario);
    if (modo === 'restriccion' && usuario.estado === 'OPERACIONES_RESTRINGIDAS') {
      this.cargarRestriccion(usuario.id);
    }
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

  private cargarRestriccion(id: string): void {
    this.cargandoRestriccion.set(true);
    this.cumplimiento.restriccion(id).subscribe({
      next: (r) => {
        if (this.seleccionado()?.id === id) {
          this.cargandoRestriccion.set(false);
          this.restriccion.set(r);
        }
      },
      error: (e: unknown) => {
        if (this.seleccionado()?.id === id) {
          this.cargandoRestriccion.set(false);
          this.errorEdicion.set(errorDeCumplimiento(e) ?? errorDeAutenticacion(e).mensaje);
        }
      },
    });
  }

  protected cerrarEdicion(): void {
    this.seleccionado.set(null);
  }

  protected alternarRol(rol: RolInterno): void {
    this.rolesEdicion.update((s) => (s.includes(rol) ? s.filter((r) => r !== rol) : [...s, rol]));
  }

  /** Marca el intento y dice si el formulario tiene errores (se pintan bajo cada campo). */
  private conErrores(errores: Record<string, string | null>): boolean {
    this.intentado.set(true);
    return Object.values(errores).some((e) => e !== null);
  }

  protected guardarRoles(): void {
    const u = this.seleccionado();
    if (!u || this.conErrores(this.erroresRoles())) {
      return;
    }
    const roles: string[] = [
      ...(u.roles.includes('INVERSIONISTA') && this.conInversionista() ? ['INVERSIONISTA'] : []),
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
      this.transloco.translate('usuarios.rolesActualizados', { nombre: u.nombre }),
    );
  }

  protected guardarEstado(): void {
    const u = this.seleccionado();
    const nuevo = this.estadoNuevo();
    if (!u || !nuevo || this.conErrores(this.erroresEstado())) {
      return;
    }
    this.ejecutar(
      this.administracion.cambiarEstado(u.id, nuevo, this.motivo().trim()),
      this.transloco.translate('usuarios.quedo', {
        nombre: u.nombre,
        estado: this.transloco.translate(nombreDe(ESTADOS_USUARIO, nuevo)).toLowerCase(),
      }),
    );
  }

  /** ms09 guarda la restricción y su evento; ms01 cambia el estado un momento después. */
  protected restringir(): void {
    const u = this.seleccionado();
    if (!u || this.conErrores(this.erroresRestriccion())) {
      return;
    }
    this.ejecutar(
      this.cumplimiento.restringir(u.id, this.motivo().trim(), Number(this.horas())),
      this.transloco.translate('usuarios.restriccionEnviada', { nombre: u.nombre }),
      true,
    );
  }

  protected levantar(): void {
    const u = this.seleccionado();
    if (!u || this.conErrores({ motivo: this.errorLevantar() })) {
      return;
    }
    this.ejecutar(
      this.cumplimiento.levantar(u.id, this.motivo().trim()),
      this.transloco.translate('usuarios.levantamientoEnviado', { nombre: u.nombre }),
      true,
    );
  }

  /**
   * Casilla 2FA: desmarcarla apaga el código (usuario de prueba; si no había confirmado el
   * registro, su cuenta queda activa) y marcarla lo vuelve a exigir y cierra sus sesiones.
   */
  protected cambiarMfa(u: UsuarioAdmin, exigido: boolean): void {
    this.mfaGuardando.set(u.id);
    this.avisoEdicion.set(null);
    this.errorLista.set(null);
    this.administracion.cambiarMfa(u.id, exigido).subscribe({
      next: () => {
        this.mfaGuardando.set(null);
        this.avisoEdicion.set(
          this.transloco.translate(exigido ? 'usuarios.mfaExigido' : 'usuarios.mfaApagado', {
            nombre: u.nombre,
          }),
        );
        this.cargar();
      },
      error: (e: unknown) => {
        this.mfaGuardando.set(null);
        // La casilla vuelve a su estado real (cargar limpia el error: se pone después).
        this.cargar();
        this.errorLista.set(errorDeAutenticacion(e).mensaje);
      },
    });
  }

  /** `asincrono`: el cambio lo aplica ms01 por un evento; se vuelve a listar después. */
  private ejecutar(peticion: Observable<unknown>, mensaje: string, asincrono = false): void {
    this.guardando.set(true);
    this.errorEdicion.set(null);
    peticion.subscribe({
      next: () => {
        this.guardando.set(false);
        this.seleccionado.set(null);
        this.avisoEdicion.set(mensaje);
        this.cargar();
        if (asincrono) {
          clearTimeout(this.recarga);
          this.recarga = setTimeout(() => this.cargar(), ESPERA_ESTADO_MS);
        }
      },
      error: (e: unknown) => {
        this.guardando.set(false);
        const propio = errorDeCumplimiento(e);
        if (propio) {
          this.errorEdicion.set(propio);
          return;
        }
        const problema = errorDeAutenticacion(e);
        const campos = Object.entries(problema.campos).map(([k, v]) => `${k}: ${v}`);
        this.errorEdicion.set(campos.length > 0 ? campos.join(' · ') : problema.mensaje);
      },
    });
  }
}
