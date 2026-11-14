import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { Fecha, Lista } from '../../compartido/formato';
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
const MOTIVO_MINIMO = 5;
const MOTIVO_MAXIMO = 300;

type Modo = 'roles' | 'estado' | 'restriccion' | 'mfa';

/**
 * UI-ADM-02 · Usuarios internos y roles (HU-09, RF-40, CU-26) contra
 * /api/admin/usuarios de ms01: listado paginado con filtros (texto, rol, estado),
 * alta de usuarios internos, cambio de roles (con la certificación del comisionista)
 * y de estado con motivo. ms01 impide quitar el rol o desactivar al último
 * administrador habilitado y a uno mismo (409); el mensaje se muestra tal cual.
 *
 * Restricción de un inversionista o comisionista (S5-16) contra /api/cumplimiento de ms09:
 * restringir de 2 a 24 horas con motivo y levantarla. ms09 publica el evento, ms01 cambia
 * el estado un momento después (por eso el listado se vuelve a pedir pasados unos
 * segundos) y ms08 le avisa al usuario por correo (AUD-226).
 */
@Component({
  selector: 'aud-usuarios-administrador',
  imports: [TranslocoPipe, Fecha, Lista, FormsModule, RouterLink, FocoLuz, NuevoUsuario, Revelar],
  template: `
    <div class="cabecera" audRevelar>
      <div class="cabecera-izq">
        <h1>{{ 'usuarios.titulo' | transloco }}</h1>
      </div>
      <a class="boton boton--texto" routerLink="/admin/usuarios/nuevo">{{
        'usuarios.abrirAlta' | transloco
      }}</a>
    </div>

    <div class="filtros" audRevelar>
      <input
        class="filtro-input"
        type="search"
        name="texto"
        [placeholder]="'usuarios.buscarPh' | transloco"
        [attr.aria-label]="'usuarios.buscarAria' | transloco"
        [ngModel]="texto()"
        (ngModelChange)="buscar($event)"
      />
      <select
        class="filtro-select"
        name="rol"
        [attr.aria-label]="'usuarios.filtrarRol' | transloco"
        [ngModel]="rol()"
        (ngModelChange)="filtrar(rol, $event)"
      >
        <option value="">{{ 'usuarios.todosRoles' | transloco }}</option>
        @for (r of rolesFiltro; track r.codigo) {
          <option [value]="r.codigo">{{ r.nombre | transloco }}</option>
        }
      </select>
      <select
        class="filtro-select"
        name="estado"
        [attr.aria-label]="'usuarios.filtrarEstado' | transloco"
        [ngModel]="estado()"
        (ngModelChange)="filtrar(estado, $event)"
      >
        <option value="">{{ 'usuarios.todosEstados' | transloco }}</option>
        @for (e of estadosFiltro; track e.codigo) {
          <option [value]="e.codigo">{{ e.nombre | transloco }}</option>
        }
      </select>
    </div>

    <div class="contenido-grid" audRevelar>
      <section class="tabla-seccion">
        @if (errorLista()) {
          <div class="aviso aviso--error" role="alert">{{ errorLista()! | transloco }}</div>
        }
        <div class="tabla-contenedor">
          <table class="tabla">
            <thead>
              <tr>
                <th>{{ 'usuarios.usuario' | transloco }}</th>
                <th>{{ 'usuarios.rol' | transloco }}</th>
                <th>{{ 'usuarios.estado' | transloco }}</th>
                <th>{{ 'usuarios.acciones' | transloco }}</th>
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
                          <span class="texto-suave">{{ 'usuarios.tu' | transloco }}</span>
                        }
                      </div>
                      <div class="usuario-correo texto-suave">{{ usuario.correo }}</div>
                    </div>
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
                    @if (usuario.mfaExento) {
                      <span
                        class="estado-badge estado-badge--restringido"
                        [title]="'usuarios.sinMfaAyuda' | transloco"
                        >{{ 'usuarios.sinMfa' | transloco }}</span
                      >
                    }
                  </td>
                  <td>
                    @if (usuario.estado === 'PENDIENTE_VERIFICACION') {
                      <div class="acciones-grupo">
                        <span class="texto-suave">{{ 'usuarios.sinVerificar' | transloco }}</span>
                        <button
                          class="boton boton--texto"
                          type="button"
                          (click)="abrir(usuario, 'mfa')"
                        >
                          {{ 'usuarios.apagarMfa' | transloco }}
                        </button>
                      </div>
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
                        @if (usuario.id !== miId()) {
                          <button
                            class="boton boton--texto"
                            type="button"
                            (click)="abrir(usuario, 'mfa')"
                          >
                            {{
                              (usuario.mfaExento ? 'usuarios.exigirMfa' : 'usuarios.apagarMfa')
                                | transloco
                            }}
                          </button>
                        }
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
                  <td colspan="4" class="texto-suave">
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
        <div class="aviso-restriccion">{{ 'usuarios.ultimoAdmin' | transloco }}</div>
      </section>

      <aside class="formulario-seccion">
        @if (seleccionado(); as u) {
          <div class="formulario-card" audFocoLuz>
            <h2>
              {{ titulos[modo()] | transloco: { nombre: u.nombre } }}
            </h2>
            <p class="texto-suave">
              {{ u.correo }} · {{ 'usuarios.desde' | transloco }}
              {{ u.creadoEn | fecha: 'mediumDate' }}
              @if (u.estadoCambiadoEn) {
                · {{ 'usuarios.estadoCambiado' | transloco }}
                {{ u.estadoCambiadoEn | fecha: 'mediumDate' }}
              }
            </p>
            @if (errorEdicion()) {
              <div class="aviso aviso--error" role="alert">{{ errorEdicion()! | transloco }}</div>
            }
            @if (modo() === 'roles') {
              <form (ngSubmit)="guardarRoles()">
                @if (u.roles.includes('INVERSIONISTA')) {
                  <label class="casilla">
                    <input type="checkbox" checked disabled />
                    {{ 'usuarios.inversionista' | transloco }}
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
                    {{ r.nombre | transloco }}
                  </label>
                }
                @if (rolesEdicion().includes('COMISIONISTA')) {
                  <label class="campo">
                    <span class="campo-etiqueta">{{ 'usuarios.numeroCert' | transloco }}</span>
                    <input
                      name="certNumero"
                      class="campo-input"
                      [(ngModel)]="certNumero"
                      placeholder="AMV-2026-001234"
                    />
                  </label>
                  <label class="campo">
                    <span class="campo-etiqueta">{{ 'usuarios.entidad' | transloco }}</span>
                    <input name="certEntidad" class="campo-input" [(ngModel)]="certEntidad" />
                  </label>
                  <label class="campo">
                    <span class="campo-etiqueta">{{ 'usuarios.vigente' | transloco }}</span>
                    <input
                      name="certVigencia"
                      type="date"
                      class="campo-input"
                      [(ngModel)]="certVigencia"
                    />
                  </label>
                  @if (!certificacionValida()) {
                    <span class="error-campo">
                      {{ 'usuarios.errCert' | transloco }}
                    </span>
                  }
                }
                <p class="texto-suave">
                  {{ 'usuarios.sesionesRoles' | transloco }}
                </p>
                <div class="acciones-grupo">
                  <button
                    class="boton boton--primario"
                    type="submit"
                    [disabled]="guardando() || !rolesValidos()"
                  >
                    {{ (guardando() ? 'usuarios.guardando' : 'usuarios.guardarRoles') | transloco }}
                  </button>
                  <button class="boton boton--texto" type="button" (click)="cerrarEdicion()">
                    {{ 'usuarios.cancelar' | transloco }}
                  </button>
                </div>
              </form>
            } @else if (modo() === 'estado') {
              <form (ngSubmit)="guardarEstado()">
                <label class="campo">
                  <span class="campo-etiqueta">{{ 'usuarios.estadoNuevo' | transloco }}</span>
                  <select name="estadoNuevo" class="campo-select" [(ngModel)]="estadoNuevo">
                    @for (e of estadosAsignables; track e.codigo) {
                      <option [value]="e.codigo" [disabled]="e.codigo === u.estado">
                        {{ e.nombre | transloco }}
                      </option>
                    }
                  </select>
                </label>
                <label class="campo">
                  <span class="campo-etiqueta">{{ 'usuarios.motivo' | transloco }}</span>
                  <textarea
                    name="motivo"
                    class="campo-input"
                    rows="3"
                    maxlength="300"
                    [(ngModel)]="motivo"
                  ></textarea>
                  <span class="texto-suave"
                    >{{ motivo().trim().length }}/300 · {{ 'usuarios.minimo' | transloco }}</span
                  >
                </label>
                @if (estadoNuevo() === 'INACTIVO') {
                  <p class="texto-suave">
                    {{ 'usuarios.inactivoAyuda' | transloco }}
                  </p>
                }
                <div class="acciones-grupo">
                  <button
                    class="boton boton--primario"
                    type="submit"
                    [disabled]="guardando() || !estadoValido()"
                  >
                    {{
                      (guardando() ? 'usuarios.guardando' : 'usuarios.cambiarEstado') | transloco
                    }}
                  </button>
                  <button class="boton boton--texto" type="button" (click)="cerrarEdicion()">
                    {{ 'usuarios.cancelar' | transloco }}
                  </button>
                </div>
              </form>
            } @else if (modo() === 'mfa') {
              <form (ngSubmit)="guardarMfa()">
                @if (u.mfaExento) {
                  <p>{{ 'usuarios.exigirMfaAyuda' | transloco }}</p>
                } @else {
                  <p>{{ 'usuarios.apagarMfaAyuda' | transloco }}</p>
                  @if (u.estado === 'PENDIENTE_VERIFICACION') {
                    <p class="texto-suave">{{ 'usuarios.apagarMfaPendiente' | transloco }}</p>
                  }
                  <div class="aviso" role="note">{{ 'usuarios.soloPruebas' | transloco }}</div>
                }
                <div class="acciones-grupo">
                  <button class="boton boton--primario" type="submit" [disabled]="guardando()">
                    {{
                      (guardando()
                        ? 'usuarios.guardando'
                        : u.mfaExento
                          ? 'usuarios.exigirMfa'
                          : 'usuarios.apagarMfa'
                      ) | transloco
                    }}
                  </button>
                  <button class="boton boton--texto" type="button" (click)="cerrarEdicion()">
                    {{ 'usuarios.cancelar' | transloco }}
                  </button>
                </div>
              </form>
            } @else if (u.estado === 'ACTIVO') {
              <form (ngSubmit)="restringir()">
                <label class="campo">
                  <span class="campo-etiqueta">{{ 'usuarios.horas' | transloco }}</span>
                  <input
                    name="horas"
                    type="number"
                    class="campo-input"
                    step="1"
                    [min]="horasRestriccion.minimo"
                    [max]="horasRestriccion.maximo"
                    [(ngModel)]="horas"
                  />
                  <span class="texto-suave">{{ 'usuarios.horasAyuda' | transloco }}</span>
                </label>
                <label class="campo">
                  <span class="campo-etiqueta">{{ 'usuarios.motivoRestriccion' | transloco }}</span>
                  <textarea
                    name="motivo"
                    class="campo-input"
                    rows="3"
                    maxlength="300"
                    [(ngModel)]="motivo"
                  ></textarea>
                  <span class="texto-suave"
                    >{{ motivo().trim().length }}/300 · {{ 'usuarios.minimo' | transloco }}</span
                  >
                </label>
                <p class="texto-suave">{{ 'usuarios.restringirAyuda' | transloco }}</p>
                <div class="acciones-grupo">
                  <button
                    class="boton boton--primario"
                    type="submit"
                    [disabled]="guardando() || !restriccionValida()"
                  >
                    {{ (guardando() ? 'usuarios.guardando' : 'usuarios.restringir') | transloco }}
                  </button>
                  <button class="boton boton--texto" type="button" (click)="cerrarEdicion()">
                    {{ 'usuarios.cancelar' | transloco }}
                  </button>
                </div>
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
              <form (ngSubmit)="levantar()">
                <label class="campo">
                  <span class="campo-etiqueta">{{ 'usuarios.motivoLevantar' | transloco }}</span>
                  <textarea
                    name="motivo"
                    class="campo-input"
                    rows="3"
                    maxlength="300"
                    [(ngModel)]="motivo"
                  ></textarea>
                  <span class="texto-suave"
                    >{{ motivo().trim().length }}/300 · {{ 'usuarios.opcional' | transloco }}</span
                  >
                </label>
                <div class="acciones-grupo">
                  <button
                    class="boton boton--primario"
                    type="submit"
                    [disabled]="guardando() || cargandoRestriccion() || !levantamientoValido()"
                  >
                    {{
                      (guardando() ? 'usuarios.guardando' : 'usuarios.levantarRestriccion')
                        | transloco
                    }}
                  </button>
                  <button class="boton boton--texto" type="button" (click)="cerrarEdicion()">
                    {{ 'usuarios.cancelar' | transloco }}
                  </button>
                </div>
              </form>
            }
          </div>
        } @else {
          @if (avisoEdicion()) {
            <div class="aviso aviso--exito" role="status">{{ avisoEdicion()! | transloco }}</div>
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
      .estado-badge--restringido {
        background: var(--aviso-fondo);
        color: var(--aviso);
      }
      .restriccion-datos {
        display: grid;
        grid-template-columns: max-content 1fr;
        gap: 6px 12px;
        margin: 0 0 12px 0;
        font-size: 0.875rem;
      }
      .restriccion-datos dt {
        color: var(--texto-suave);
      }
      .restriccion-datos dd {
        margin: 0;
        overflow-wrap: anywhere;
      }
      .aviso {
        margin-bottom: 12px;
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
  private readonly cumplimiento = inject(CumplimientoApi);
  private readonly transloco = inject(TranslocoService);
  private readonly sesion = inject(Sesion);

  protected readonly rolesFiltro = Object.entries(NOMBRES_ROL).map(([codigo, nombre]) => ({
    codigo,
    nombre,
  }));
  protected readonly estadosFiltro = ESTADOS_USUARIO;
  protected readonly rolesInternos = ROLES_INTERNOS;
  protected readonly estadosAsignables = ESTADOS_ASIGNABLES;
  protected readonly horasRestriccion = HORAS_RESTRICCION;
  protected readonly titulos: Record<Modo, string> = {
    roles: 'usuarios.rolesDe',
    estado: 'usuarios.estadoDe',
    restriccion: 'usuarios.restriccionDe',
    mfa: 'usuarios.mfaDe',
  };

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
  protected readonly horas = signal<number>(HORAS_RESTRICCION.minimo);
  /** Restricción vigente en ms09 del usuario seleccionado (null si ms09 no tiene una). */
  protected readonly restriccion = signal<Restriccion | null>(null);
  protected readonly cargandoRestriccion = signal(false);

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
  protected readonly restriccionValida = computed(() => {
    const horas = Number(this.horas());
    const largo = this.motivo().trim().length;
    return (
      Number.isInteger(horas) &&
      horas >= HORAS_RESTRICCION.minimo &&
      horas <= HORAS_RESTRICCION.maximo &&
      largo >= MOTIVO_MINIMO &&
      largo <= MOTIVO_MAXIMO
    );
  });
  /** El motivo para levantar es opcional; si se escribe, de 5 a 300 caracteres. */
  protected readonly levantamientoValido = computed(() => {
    const largo = this.motivo().trim().length;
    return largo === 0 || (largo >= MOTIVO_MINIMO && largo <= MOTIVO_MAXIMO);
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

  /** Claves de los roles (se muestran con `| lista`). */
  protected nombresRoles(roles: string[]): string[] {
    return roles.map((r) => NOMBRES_ROL[r] ?? r);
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
          this.errorLista.set(problema.estado === 403 ? 'usuarios.sinRolAdmin' : problema.mensaje);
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
    this.horas.set(HORAS_RESTRICCION.minimo);
    this.restriccion.set(null);
    this.cargandoRestriccion.set(false);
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
      this.transloco.translate('usuarios.rolesActualizados', { nombre: u.nombre }),
    );
  }

  protected guardarEstado(): void {
    const u = this.seleccionado();
    if (!u) {
      return;
    }
    this.ejecutar(
      this.administracion.cambiarEstado(u.id, this.estadoNuevo(), this.motivo().trim()),
      this.transloco.translate('usuarios.quedo', {
        nombre: u.nombre,
        estado: this.transloco
          .translate(nombreDe(ESTADOS_USUARIO, this.estadoNuevo()))
          .toLowerCase(),
      }),
    );
  }

  /** Usuarios de prueba: apaga o vuelve a exigir el código del login y de los fondos. */
  protected guardarMfa(): void {
    const u = this.seleccionado();
    if (!u) {
      return;
    }
    const exigido = !!u.mfaExento;
    this.ejecutar(
      this.administracion.cambiarMfa(u.id, exigido),
      this.transloco.translate(exigido ? 'usuarios.mfaExigido' : 'usuarios.mfaApagado', {
        nombre: u.nombre,
      }),
    );
  }

  /** ms09 guarda la restricción y su evento; ms01 cambia el estado un momento después. */
  protected restringir(): void {
    const u = this.seleccionado();
    if (!u) {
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
    if (!u) {
      return;
    }
    this.ejecutar(
      this.cumplimiento.levantar(u.id, this.motivo().trim()),
      this.transloco.translate('usuarios.levantamientoEnviado', { nombre: u.nombre }),
      true,
    );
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
